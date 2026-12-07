import { BrowserHttpClient } from "@effect/platform-browser";
import { Function, Layer } from "effect";

import { BrowserEffectRunner } from "./browser-effect-runner.ts";
import { BrowserRenderer } from "./browser-renderer.ts";
import { BrowserRenderStatus } from "./browser-render-status.ts";
import { FlightClient } from "./flight-client.ts";
import { InitialFlightStream } from "./initial-flight-stream.ts";
import { NavigationApi } from "./navigation-api.ts";

const BrowserServicesLayer = Layer.mergeAll(
  BrowserEffectRunner.layer,
  BrowserRenderer.layer,
  BrowserRenderStatus.layer,
  FlightClient.layer,
  NavigationApi.layer,
  // oxlint-disable-next-line rules/no-effect-provide -- This runtime boundary provides service layers at the composition root.
).pipe(Layer.provide(InitialFlightStream.layer));

export const withBrowserServices = Function.flow(
  // oxlint-disable-next-line rules/no-effect-provide -- This runtime boundary provides service layers at the composition root.
  Layer.provideMerge(BrowserServicesLayer),
  // oxlint-disable-next-line rules/no-effect-provide -- This runtime boundary provides service layers at the composition root.
  Layer.provide(BrowserHttpClient.layerFetch),
);
