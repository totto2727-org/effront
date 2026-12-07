import { localState, Stack } from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Effect } from "effect";
import Loading from "./src/entry.workers";

const stack = Stack(
  "effront-loading-example",
  { providers: Cloudflare.providers(), state: localState() },
  Effect.gen(function* () {
    const site = yield* Loading;
    return { url: site.url };
  }),
);

export default stack;
