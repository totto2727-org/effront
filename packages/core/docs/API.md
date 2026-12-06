# Core API and integration entry points

The maintained [English API index](https://effront.totto2727.dev/en/api-reference) and [Japanese API index](https://effront.totto2727.dev/ja/api-reference) cover the public application and host contracts:

- `@effront/core` application identity and definitions: [Application](https://effront.totto2727.dev/en/api-reference/application) ([日本語](https://effront.totto2727.dev/ja/api-reference/application)).
- `Component`, `Page`, `Layout`, `Loading`, and `PageViewTransition`: [Components](https://effront.totto2727.dev/en/api-reference/components) ([日本語](https://effront.totto2727.dev/ja/api-reference/components)).
- `Routes` and `Middleware`: [Routing](https://effront.totto2727.dev/en/api-reference/routing) ([日本語](https://effront.totto2727.dev/ja/api-reference/routing)).
- `ServerFn`: [Server Functions](https://effront.totto2727.dev/en/api-reference/server-functions) ([日本語](https://effront.totto2727.dev/ja/api-reference/server-functions)).
- `@effront/core/http`: [Native HTTP](https://effront.totto2727.dev/en/api-reference/http) ([日本語](https://effront.totto2727.dev/ja/api-reference/http)).
- `@effront/core/workers`: [Fetch and request context](https://effront.totto2727.dev/en/api-reference/workers) ([日本語](https://effront.totto2727.dev/ja/api-reference/workers)).

For a runnable first page, use [Getting started](https://effront.totto2727.dev/en/guide/getting-started) ([日本語](https://effront.totto2727.dev/ja/guide/getting-started)).

## Integration-only entry points and support

The `@effront/core`, `@effront/core/http`, and `@effront/core/workers` runtime entries require the host's configured RSC graph with the `react-server` condition.
SSR and browser code use their separate entry points.
`@effront/core/internal/client-entry` and `@effront/core/internal/ssr-entry` are reserved for matching integration packages, not application authoring.
Alternative bundlers need integration with the Vite RSC runtime protocol used by the current implementation.
See [host support](../../../docs/WORKERS.md) for tested boundaries and [the roadmap](../../../docs/ROADMAP.md) for deferred adapters.

## Request size ownership

The native host or proxy owns its transport limits. Effront does not set a default body limit or raise a host limit.
Set Effect HTTP's `HttpIncomingMessage.MaxBodySize` at the application HTTP entry or in global HTTP middleware to budget Server Function bodies.
Effront returns `413` before React decodes an oversized body, including multipart framing and requests without `Content-Length`.
This budget covers progressive forms, hydrated calls, and Queries. Scoped Server Function middleware and input schemas run after body decoding.
For other HTTP routes, use the limits of the endpoint's body reader and the native host.
