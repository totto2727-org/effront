import { beforeEach, describe, expect, it } from "@effect/vitest";
import { ByteSize, Effect } from "effect";
import { HttpIncomingMessage } from "effect/http";
import { vi } from "vite-plus/test";

import { makeEFFRONTIdentity } from "../application/effront-identity";
import { decodeServerFnCall } from "./server-fn-request";

const protocol = vi.hoisted(() => ({
  createTemporaryReferenceSet: vi.fn(() => new Map()),
  decodeReply: vi.fn(async (_body: string | FormData, _options: unknown): Promise<unknown> => []),
  loadServerAction: vi.fn(
    async () =>
      (...args: ReadonlyArray<unknown>) =>
        args.length,
  ),
}));

vi.mock("@vitejs/plugin-rsc/rsc/server", () => ({
  ...protocol,
  decodeAction: vi.fn(),
  decodeFormState: vi.fn(),
}));

const decode = (request: Request) =>
  decodeServerFnCall(request, "action", makeEFFRONTIdentity<never>());

beforeEach(() => vi.clearAllMocks());

describe("Server Function request body transport", () => {
  it.effect("forwards text beyond the former body limit without imposing decoder limits", () =>
    Effect.gen(function* () {
      const body = "x".repeat(10 * 1024 * 1024 + 1);
      const args = Array.from({ length: 10_001 }, (_, position) => position);
      protocol.decodeReply.mockResolvedValueOnce(args);
      const request = new Request("https://example.test/action", { method: "POST", body });
      const prepared = yield* decode(request);
      expect(request.bodyUsed).toBe(true);
      expect(protocol.decodeReply).toHaveBeenCalledWith(body, {
        temporaryReferences: protocol.createTemporaryReferenceSet.mock.results[0]!.value,
      });
      expect(yield* prepared.operation.effect).toBe(args.length);
    }),
  );

  it.effect("forwards native multipart fields and file bytes within the application budget", () =>
    Effect.gen(function* () {
      const body = new FormData();
      body.set("message", "hello");
      body.set("upload", new Blob(["file contents"]), "example.txt");
      const request = new Request("https://example.test/action", { method: "POST", body });
      yield* decode(request).pipe(
        // oxlint-disable-next-line rules/no-effect-provide -- Give this multipart test its own application byte budget.
        Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.kibibytes(1)),
      );
      const forwarded = protocol.decodeReply.mock.calls[0]![0];
      expect(forwarded).toBeInstanceOf(FormData);
      if (!(forwarded instanceof FormData)) throw new Error("Expected native FormData.");
      expect(forwarded.get("message")).toBe("hello");
      const upload = forwarded.get("upload");
      if (!(upload instanceof File)) throw new Error("Expected uploaded File.");
      expect(yield* Effect.promise(() => upload.text())).toBe("file contents");
      expect(request.bodyUsed).toBe(true);
    }),
  );

  it.effect("accepts text whose encoded byte length matches the application budget", () =>
    Effect.gen(function* () {
      const body = "é";
      const request = new Request("https://example.test/action", { method: "POST", body });
      const byteLength = new TextEncoder().encode(body).byteLength;
      yield* decode(request).pipe(
        // oxlint-disable-next-line rules/no-effect-provide -- Set the exact UTF-8 byte limit for this decoder test.
        Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(byteLength)),
      );
      expect(protocol.decodeReply).toHaveBeenCalledWith(body, expect.anything());
    }),
  );

  it.effect("retains typed body read failures and does not invoke the decoder", () =>
    Effect.gen(function* () {
      const request = new Request("https://example.test/action", { method: "POST", body: "used" });
      yield* Effect.promise(() => request.text());
      const failure = yield* decode(request).pipe(
        // oxlint-disable-next-line rules/no-effect-provide -- Exercise the typed unreadable-body failure with a configured budget in this test.
        Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.kibibytes(1)),
        Effect.flip,
      );
      expect(failure).toMatchObject({
        _tag: "ServerFnRequestError",
        status: 400,
        message: "Failed to read the Server Function request body.",
      });
      expect(protocol.decodeReply).not.toHaveBeenCalled();
    }),
  );
});
