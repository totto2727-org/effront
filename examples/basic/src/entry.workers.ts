import { makeApplicationHttpEffect } from "@effront/alchemy/cloudflare/application";
import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect } from "effect";
import type application from "./entry.effront";
import { CacheClient } from "./features/greeting/services";
export const Cache = Cloudflare.KV.Namespace("Cache");

export default class App extends Cloudflare.Worker<App>()(
  "App",
  {
    main: import.meta.url,
    compatibility: { date: "2026-09-01", flags: ["nodejs_compat"] },
    vite: { viteEnvironments: { entry: "rsc", children: ["ssr"] } },
  },
  Effect.gen(function* () {
    const cache = yield* Cloudflare.KV.ReadWriteNamespace(Cache);
    const fetch = yield* makeApplicationHttpEffect<typeof application>().pipe(
      Effect.provideService(CacheClient, cache),
    );
    return { fetch: fetch.pipe(Effect.orDie) };
  }).pipe(Effect.provide(Cloudflare.KV.ReadWriteNamespaceBinding)),
) {}
