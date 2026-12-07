import { localState, Stack } from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Effect } from "effect";
import local, { Worker, workerLayer } from "./src/entry.workers";

const preview = Cloudflare.Worker.ref("effront-alchemy-cloudflare-app", {
  stage: "production",
}).pipe(Effect.map((parent) => workerLayer({ preview: { of: parent } })));

const stack = Stack(
  "effront-alchemy-cloudflare",
  { providers: Cloudflare.providers(), state: localState() },
  Effect.gen(function* () {
    const { stage } = yield* Stack;
    const layer = stage.startsWith("preview-") ? yield* preview : local;
    // oxlint-disable-next-line rules/no-effect-provide -- This runtime boundary provides service layers at the composition root.
    const site = yield* Worker.pipe(Effect.provide(layer));
    return { url: site.url };
  }),
);

export default stack;
