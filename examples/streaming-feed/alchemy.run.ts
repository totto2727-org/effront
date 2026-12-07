import { localState, Stack } from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Effect } from "effect";
import Worker from "./src/entry.workers";

const stack = Stack(
  "effront-streaming-feed-example",
  { providers: Cloudflare.providers(), state: localState() },
  Effect.gen(function* () {
    const site = yield* Worker;
    return { url: site.url };
  }),
);

export default stack;
