`EFFRONT.ServerFn.make` creates a React Server Function with Schema-decoded arguments and an Effect handler.

## ServerFn.make {#make}

`EFFRONT.ServerFn.make({ input, output, handler })` returns a function with the caller signature `(...decodedArgs) => Promise<Output>`.
Export it from a `"use server"` module:

```typescript
"use server";

import { Effect, Schema } from "effect";
import { EFFRONT } from "./effront";

export const describe = EFFRONT.ServerFn.make({
  output: Schema.Struct({ count: Schema.Finite, label: Schema.String }),
  input: [Schema.FiniteFromString, Schema.String],
  handler: (count, label) => Effect.succeed({ count, label }),
});
```

`./effront` exports the application's shared factory.
A client call with `2` and `"items"` resolves to `{ count: 2, label: "items" }`.

| Option    | Contract                                                                                         |
| --------- | ------------------------------------------------------------------------------------------------ |
| `input`   | Required. One codec or a readonly array of positional codecs. Pass each Schema's decoded `Type`. |
| `output`  | Required result codec. For a stream, declare the element codec.                                  |
| `handler` | Receives decoded `Type` arguments and returns `Effect.Effect<Output, E, AvailableServices>`.     |

`AvailableServices` includes application services and services from the factory's middleware scope.
Effront encodes arguments before sending Flight and validates them on the server.
The server encodes successful results with `output` and the browser decodes them.
The same operation applies to each stream element.
When migrating callers, remove manual encoding and pass decoded values directly.
Inputs and outputs must satisfy [React's serialization contract](https://react.dev/reference/rsc/use-server#serializable-arguments-and-return-values).

Effront generates browser codecs from directly exported `const action = EFFRONT.ServerFn.make({...})` declarations.
Use inline Effect Schema expressions or import custom transformations by name from a browser-safe `*.codec.ts` module.
If a schema imports server-only services or dependencies, supply a matching `clientInput` or `clientOutput` with the same decoded and encoded representations.
The server still validates input with its declared schema and request services.

Set `formInput` to the zero-based argument position that accepts React's `FormData`.
At that position the browser validates incoming `FormData` with the identity codec and encodes a directly supplied record with the declared input codec.
A transformation whose decoded type includes `FormData` cannot also mark that position as a form input.
Before hydration, React submits the native form and the server validates its input.
Use React-serializable values for bound arguments and initial state that React embeds into HTML.

> [!WARNING]
> Do not return host bindings or secrets.

For React components that call the function, refer to [Mutation Server Functions](/en/guide/mutation-server-functions).

## Argument shapes {#arguments}

| `input`                                        | Caller arguments | Handler arguments            |
| ---------------------------------------------- | ---------------- | ---------------------------- |
| `Schema.String`                                | One string       | One string                   |
| `[Schema.FiniteFromString, Schema.String]`     | Number, string   | Number, string               |
| `Schema.Tuple([Schema.String, Schema.Finite])` | One tuple        | One `[string, number]` tuple |
| `Schema.Array(Schema.String)`                  | One string array | One string array             |
| `[]`                                           | None             | None                         |

An array of Schemas describes positional arguments.
An array or tuple Schema describes one argument.
A single decoder ignores extra native arguments and decodes `undefined` when its argument is omitted.
A zero-argument function instead rejects extra native arguments, including an explicit `undefined`, before running its handler.

`useActionState` supplies previous state followed by `FormData`:

```typescript
"use server";

import { Effect, Schema } from "effect";
import { EFFRONT } from "./effront";

export const update = EFFRONT.ServerFn.make({
  output: Schema.Struct({ count: Schema.Finite, name: Schema.String }),
  formInput: 1,
  input: [
    Schema.Struct({ count: Schema.Finite }),
    Schema.fromFormData(Schema.Struct({ name: Schema.NonEmptyString })),
  ],
  handler: (previousState, form) =>
    Effect.succeed({ count: previousState.count + 1, name: form.name }),
});
```

Effront decodes all positional arguments before the handler runs.
Input decoding failures and uncaught handler failures reject the invocation.
They do not become `Output` or the next action state.
Return a serializable result for expected domain failures that should appear as form state.

Schema decoding does not establish identity or permissions.
Record IDs, hidden fields, and `previousState` remain client-supplied values.

## Execution constraints {#execution}

A function created from `EFFRONT.withMiddleware(...)` retains that application's identity and middleware chain.
The function's middleware wraps execution and the refreshed response.
Refer to [Authentication and authorization](/en/best-practices/authentication-and-authorization) for independent page and function access checks.

Direct invocation with `await` in RSC or other server code rejects with `TypeError`.
Extract work needed by other server code into a regular Effect.
Call it from both places.

## Request protocol {#request-protocol}

See the [HTTP request-size policy](/en/api-reference/http#handler) for transport limits.
React's default argument-decoder limits apply.

| Condition                                                                                                                                | Status |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `Origin` is absent or cannot be parsed as a URL, `Host` is absent, or the origin URL's `host` differs from the lowercased `Host` header. | `403`  |
| The body exceeds the application's configured request-size limit.                                                                        | `413`  |
| The body cannot be read or cannot be parsed as multipart data.                                                                           | `400`  |
| React cannot decode browser-call arguments, the decoded value is not an argument array, or the requested function cannot be loaded.      | `400`  |
| A native form body is not multipart, its action cannot be decoded, or it contains no Server Function action.                             | `400`  |
| A native form's Server Function execution fails, or React form-state decoding fails after execution.                                     | `500`  |

The `Origin` check compares URL `host`, with any port.
It does not compare the full origin or scheme.

Application input Schema failures are distinct from React protocol decoding failures.
For browser calls, Effront includes input Schema and handler failures in the function result.
The Flight response has status `200` if the refreshed page renders successfully.
The failed result rejects the invocation before Effront applies the [refreshed page](/en/advanced/server-function-execution-and-refresh#result-and-refresh).
