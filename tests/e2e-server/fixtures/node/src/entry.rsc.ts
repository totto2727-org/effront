import { toHttpEffect } from "@effront/core/http";
import { ByteSize, Effect } from "effect";
import { HttpIncomingMessage } from "effect/http";
import application from "./entry.effront";

export const handler = toHttpEffect(application).pipe(
  // oxlint-disable-next-line rules/no-effect-provide -- This Node HTTP entry supplies the acceptance application's request-body budget.
  Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.kibibytes(16)),
);
if (import.meta.hot) import.meta.hot.accept();
