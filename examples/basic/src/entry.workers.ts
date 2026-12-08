import { makeApplicationHttpEffect } from "@effront/alchemy/cloudflare/application";
import * as Cloudflare from "alchemy/Cloudflare";
import { Effect } from "effect";
import type application from "./entry.effront";
import { CacheClient } from "./features/greeting/services.ts";

export const Cache = Cloudflare.KV.Namespace("Cache");

class App extends Cloudflare.Worker<App>()(
  "App",
  {
    compatibility: { date: "2026-09-01", flags: ["nodejs_compat"] },
    main: import.meta.url,
    vite: { viteEnvironments: { children: ["ssr"], entry: "rsc" } },
  },
  Effect.gen(function* () {
    const cache = yield* Cloudflare.KV.ReadWriteNamespace(Cache);
    const fetch = yield* makeApplicationHttpEffect<typeof application>().pipe(
      // oxlint-disable-next-line rules/no-effect-provide -- This runtime boundary provides service layers at the composition root.
      Effect.provideService(CacheClient, cache),
    );
    return { fetch: fetch.pipe(Effect.orDie) };
    // oxlint-disable-next-line rules/no-effect-provide -- This runtime boundary provides service layers at the composition root.
  }).pipe(Effect.provide(Cloudflare.KV.ReadWriteNamespaceBinding)),
) {}

// oxlint-disable-next-line import/no-default-export -- The Alchemy worker loader uses this entry’s default export.
export default App;
