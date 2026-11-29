import "effect/schema/SchemaJITCompiler/enable";
import * as BrowserRuntime from "@effect/platform-browser/BrowserRuntime";

import { Effect } from "effect";
import { ServerFnCodecs, type LookupServerFnCodec } from "./server-fn-codec";
import { browserMain } from "./application";

export const startBrowser = (lookup: LookupServerFnCodec) =>
  BrowserRuntime.runMain(Effect.provideService(browserMain, ServerFnCodecs, lookup));
