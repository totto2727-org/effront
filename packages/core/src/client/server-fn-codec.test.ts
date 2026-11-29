import { describe, expect, it } from "@effect/vitest";
import { Effect, Option, Schema } from "effect";

import { makeBrowserServerFnCodec } from "./server-fn-codec";

describe("browser Server Function codec", () => {
  const optional = Schema.Struct({ count: Schema.OptionFromNullOr(Schema.FiniteFromString) });
  const codec = makeBrowserServerFnCodec({ input: [optional, Schema.String], output: optional });
  it.effect("encodes and restores nested Some and None", () =>
    Effect.gen(function* () {
      for (const [count, wire] of [
        [Option.some(2), "2"],
        [Option.none(), null],
      ] as const) {
        expect(yield* codec.encodeArguments([{ count }, "plain"])).toEqual([
          { count: wire },
          "plain",
        ]);
        expect(yield* codec.decodeResult({ count: wire })).toEqual({ count });
      }
    }),
  );
  it.effect("rejects invalid arguments and results", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(codec.encodeArguments([{ count: null }, "plain"]));
      expect(error._tag).toBe("ServerFnInputError");
      expect((yield* Effect.flip(codec.decodeResult({ count: "invalid" })))._tag).toBe(
        "SchemaError",
      );
    }),
  );
});
