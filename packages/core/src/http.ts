import { Context, Effect, Layer, Predicate, Scope } from "effect";
import type { PlatformError } from "effect";
import type { HttpServerError } from "effect/http";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import type { ApplicationDefinition } from "./application/definition.tsx";
import { ServerApplication } from "./server/application.ts";
import type { HtmlRenderError } from "./server/html-render-error.ts";
import type { ServerFnRequestFailure } from "./server/server-fn-request.ts";

type HttpRequirements<Requirements> =
  | Scope.Scope
  | HttpServerRequest.HttpServerRequest
  | Exclude<HttpRouter.Request.Without<Requirements>, HttpRouter.HttpRouter>
  | HttpRouter.Request.Only<"Requires", Requirements>
  | HttpRouter.Request.Only<"GlobalRequires", Requirements>;

type HttpError<ApplicationError, Requirements> =
  | HttpRouter.Request.Without<ApplicationError | PlatformError.PlatformError>
  | HtmlRenderError
  | ServerFnRequestFailure
  | HttpServerError.HttpServerError
  | HttpRouter.Request.Only<"Error", Requirements>
  | HttpRouter.Request.Only<"GlobalError", Requirements>;

export type HttpApplicationEffect<ApplicationError = never, Requirements = never> = Effect.Effect<
  HttpServerResponse.HttpServerResponse,
  HttpError<ApplicationError, Requirements>,
  HttpRequirements<Requirements>
>;

const minRequestBodySize = 0;
// Request bodies are limited to 10 MiB.
const maxRequestBodySize = 10_485_760;

/**
 * Handles the current HTTP request in its host-owned scope.
 *
 * Application layers are built once per evaluation, using the current services.
 * The host must retain the request scope until the body ends, fails, or is cancelled.
 * Effect HTTP's Web handler performs this transfer automatically. Scoping
 * response production alone would close the scope before the body is consumed.
 * @param {ApplicationDefinition<Services, ApplicationError, Requirements>} application The application that owns the request layer.
 * @returns {HttpApplicationEffect<ApplicationError, Requirements>} The handler effect for the current request.
 */
export const toHttpEffect = <Services, ApplicationError, Requirements>(
  application: ApplicationDefinition<Services, ApplicationError, Requirements>,
): HttpApplicationEffect<ApplicationError, Requirements> =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const length = request.headers["content-length"];
    if (Predicate.isNotNullish(length)) {
      const size = Number(length);
      if (!Number.isSafeInteger(size) || size < minRequestBodySize || size > maxRequestBodySize) {
        return HttpServerResponse.text("Request body exceeds the 10 MiB limit.", { status: 413 });
      }
    }
    // Request layers must not reuse instances from a host's construction memo map.
    const memoMap = yield* Layer.makeMemoMap;
    const handler = yield* HttpRouter.toHttpEffect(ServerApplication.httpLayer(application)).pipe(
      // oxlint-disable-next-line rules/no-effect-provide -- This runtime boundary provides service layers at the composition root.
      Effect.provideService(Layer.CurrentMemoMap, memoMap),
    );
    const response = yield* handler;
    return response;
  });

type RequestServices = HttpRouter.Provided | HttpRouter.HttpRouter | Layer.CurrentMemoMap;
// Omit ambient HTTP keys while preserving every external service in the input contract.
function captureExternalContext<R>(
  context: Context.Context<Exclude<R, RequestServices>>,
): Context.Context<Exclude<R, RequestServices>>;
function captureExternalContext(context: Context.Context<never>): Context.Context<never> {
  return Context.omit(
    Scope.Scope,
    HttpServerRequest.HttpServerRequest,
    HttpServerRequest.ParsedSearchParams,
    HttpRouter.RouteContext,
    HttpRouter.HttpRouter,
    Layer.CurrentMemoMap,
  )(context);
}
type CapturedRequirements<Requirements> = Exclude<HttpRequirements<Requirements>, RequestServices>;
type RemainingRequirements<Requirements> = Exclude<
  HttpRequirements<Requirements>,
  CapturedRequirements<Requirements>
>;

/**
 * Captures external service references while constructing a reusable HTTP effect.
 *
 * Capturing references does not acquire services or extend their lifetime. Their
 * owner must keep them alive through all response bodies. Application layers are
 * still built per request. Live request services take precedence over captured
 * services, and construction-time HTTP services and scopes are never restored.
 * @param {ApplicationDefinition<Services, ApplicationError, Requirements>} application The application that owns the request layer.
 * @returns {Effect.Effect} The reusable HTTP effect with the current external services captured.
 */
export const makeHttpEffect = <Services, ApplicationError, Requirements>(
  application: ApplicationDefinition<Services, ApplicationError, Requirements>,
): Effect.Effect<
  Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    HttpError<ApplicationError, Requirements>,
    RemainingRequirements<Requirements>
  >,
  never,
  CapturedRequirements<Requirements>
> => {
  const handler = toHttpEffect(application);
  return Effect.map(Effect.context<CapturedRequirements<Requirements>>(), (context) => {
    const captured: Context.Context<CapturedRequirements<Requirements>> =
      captureExternalContext<HttpRequirements<Requirements>>(context);
    return Effect.contextWith(
      (requestContext: Context.Context<RemainingRequirements<Requirements>>) => {
        const provided: Context.Context<CapturedRequirements<Requirements>> = Context.merge(
          captured,
          requestContext,
        );
        // oxlint-disable-next-line rules/no-effect-provide -- This runtime boundary provides service layers at the composition root.
        return Effect.provideContext(handler, provided);
      },
    );
  });
};
