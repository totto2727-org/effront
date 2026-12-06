import { expect, it } from "vitest";

import { extractServerFnCodecs } from "./server-fn-codecs";

it("emits only the chosen browser codec dependencies", async () => {
  const source = `
    "use server";
    import { Schema } from "effect";
    import { Message } from "./message.codec";
    import { requireUser, secretDecoder } from "./private";
    export const run = app.ServerFn.make({
      input: secretDecoder, clientInput: Schema.Struct({ message: Message }),
      output: Schema.String, handler: requireUser
    });
  `;
  const generated = await extractServerFnCodecs(source, "actions.ts");
  expect(generated).toContain("./message.codec");
  expect(generated).toContain("Schema.Struct");
  expect(generated).not.toMatch(/private|secretDecoder|requireUser/);
});

it("rejects a server dependency used as a browser codec", async () => {
  const source = `
    import { schema } from "./private";
    export const run = app.ServerFn.make({ input: schema, output: schema, handler: action });
  `;
  await expect(extractServerFnCodecs(source, "actions.ts")).rejects.toThrow("browser-safe");
});
