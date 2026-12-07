import { makeApplicationHttpEffect } from "@effront/alchemy/cloudflare/application";
import * as Cloudflare from "alchemy/Cloudflare";
import { Effect } from "effect";

import type application from "./entry.effront.tsx";

export class Docs extends Cloudflare.Worker<Docs, Cloudflare.WorkerShape>()("Docs") {}

const runWorker = Effect.gen(function* () {
  const fetch = yield* makeApplicationHttpEffect<typeof application>();
  return { fetch: fetch.pipe(Effect.orDie) };
});

type NativeRequirements = Effect.Services<typeof runWorker>;

export const docsWorker = (
  // oxlint-disable-next-line rules/no-empty-object -- The runtime or protocol API requires an empty object literal.
  deployment: Pick<Cloudflare.WorkerProps, "domain" | "preview"> = {},
): ReturnType<typeof Docs.make<never, NativeRequirements>> =>
  Docs.make(
    {
      cache: { enabled: true },
      compatibility: { date: "2026-09-01", flags: ["nodejs_compat"] },
      dev: { port: 1339 },
      main: import.meta.url,
      vite: { viteEnvironments: { children: ["ssr"], entry: "rsc" } },
      ...deployment,
    },
    runWorker,
  );

// oxlint-disable-next-line import/no-default-export -- Alchemy uses the local worker entrypoint's default resource.
export default docsWorker();
