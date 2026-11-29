import { Context, Effect, Option, Schema, Stream } from "effect";
import { useActionState } from "react";
import { expectTypeOf } from "vitest";

import { Application } from "../../src/application/effront";
import { query, stream, streamAtom, type ServerFnError } from "../../src/query";

const EFFRONT = Application.effront();
const State = Schema.Struct({ count: Schema.Finite });
const Form = Schema.fromFormData(Schema.Struct({ name: Schema.NonEmptyString }));
const action = EFFRONT.ServerFn.make({
  formInput: 1,
  output: State,
  input: [State, Form],
  handler: (previousState, form) => {
    const stateIsNotAny: 0 extends 1 & typeof previousState ? false : true = true;
    const formIsNotAny: 0 extends 1 & typeof form ? false : true = true;
    void stateIsNotAny;
    void formIsNotAny;
    const name: string = form.name;
    void name;
    return Effect.succeed({ count: previousState.count + 1 });
  },
});
const result: Promise<{ readonly count: number }> = action({ count: 0 }, new FormData());
void result;
void action({ count: 0 }, { name: "Nikhil" });
// @ts-expect-error Argument order is fixed by input.
void action(new FormData(), { count: 0 });
// @ts-expect-error Both arguments are required.
void action({ count: 0 });
// @ts-expect-error The declaration has exactly two arguments.
void action({ count: 0 }, new FormData(), "extra");

function ActionForm() {
  const [state, formAction] = useActionState(action, { count: 0 });
  return <form action={formAction}>{state.count}</form>;
}
void ActionForm;

const transformed = EFFRONT.ServerFn.make({
  output: Schema.String,
  input: [Schema.FiniteFromString, Schema.String] as const,
  handler: Effect.fn(function* (count, text) {
    const value: number = count;
    return yield* Effect.succeed(`${value}:${text}`);
  }),
});
const bound: (text: string) => Promise<string> = transformed.bind(null, 2);
void bound;
// @ts-expect-error Caller uses the decoded number.
void transformed("2", "text");

const tuple = EFFRONT.ServerFn.make({
  output: Schema.Tuple([Schema.String, Schema.Finite]),
  input: Schema.Tuple([Schema.String, Schema.Finite]),
  handler: Effect.succeed,
});
void tuple(["text", 2]);
// @ts-expect-error A Tuple Schema still describes one argument.
void tuple("text", 2);
const noArgs = EFFRONT.ServerFn.make({
  output: Schema.Void,
  input: [],
  handler: () => Effect.void,
});
void noArgs();
// @ts-expect-error An empty schema list declares no arguments.
void noArgs("extra");

// @ts-expect-error Input must be explicit even for functions with no arguments.
EFFRONT.ServerFn.make({ output: Schema.String, handler: () => Effect.succeed("done") });
// @ts-expect-error Output must be explicit even for functions returning void.
EFFRONT.ServerFn.make({ input: [], handler: () => Effect.void });
declare const optionalSchema: typeof Schema.String | undefined;
EFFRONT.ServerFn.make({
  output: Schema.Void,
  // @ts-expect-error Narrow uncertain schema presence before declaring a Server Function.
  input: optionalSchema,
  handler: () => Effect.void,
});
const failingWithoutInput = EFFRONT.ServerFn.make({
  input: [],
  output: Schema.Never,
  handler: () => Effect.fail("failure"),
});
expectTypeOf<Parameters<typeof failingWithoutInput>>().toEqualTypeOf<[]>();
void failingWithoutInput();

class DecoderService extends Context.Service<DecoderService, object>()(
  "effront/tests/types/server-fn/DecoderService",
) {}
const ServiceSchema = Schema.String.pipe(
  Schema.catchDecodingWithContext(() => Effect.map(DecoderService, () => Option.some("fallback"))),
);
EFFRONT.ServerFn.make({
  output: Schema.Void,
  // @ts-expect-error Every positional decoder must fit the service universe.
  input: [Schema.String, ServiceSchema],
  handler: () => Effect.void,
});
const ProvideDecoder = EFFRONT.Middleware.make<{ provides: DecoderService }>((operation) =>
  operation.pipe(Effect.provideService(DecoderService, {})),
);
EFFRONT.withMiddleware(ProvideDecoder).ServerFn.make({
  output: Schema.String,
  input: [Schema.String, ServiceSchema],
  handler: (first, second) => Effect.succeed(first + second),
});

const streaming = EFFRONT.ServerFn.make({
  input: [],
  output: Schema.String,
  handler: () => Effect.succeed(Stream.make("one", "two")),
});
const streamedPromise: Promise<ReadableStream<string>> = streaming();
void streamedPromise;
const readStreaming = stream(streaming);
const streamValue: Stream.Stream<string, ServerFnError> = readStreaming();
void streamValue;
void streamAtom(streaming);
// @ts-expect-error Streaming functions must use stream, not query.
void query(streaming);
// @ts-expect-error Value functions must use query, not stream.
void stream(noArgs);
// @ts-expect-error A Stream must handle its own error channel.
EFFRONT.ServerFn.make({
  input: [],
  output: Schema.String,
  handler: () => Effect.succeed(Stream.fail("unhandled")),
});
// @ts-expect-error A Server Function cannot return either a Stream or a plain value.
EFFRONT.ServerFn.make({
  input: [],
  output: Schema.Never,
  handler: (): Effect.Effect<Stream.Stream<number> | number> => Effect.succeed(1),
});

EFFRONT.ServerFn.make({
  input: Schema.FormData,
  output: Schema.Void,
  // @ts-expect-error A decoded FormData cannot also occupy an encoded form position.
  formInput: 0,
  handler: () => Effect.void,
});
EFFRONT.ServerFn.make({
  input: [Schema.String, Form],
  output: Schema.Void,
  // @ts-expect-error The first argument is encoded as a string.
  formInput: 0,
  handler: () => Effect.void,
});

declare const uncertainForm: typeof Form | typeof Schema.FormData;
EFFRONT.ServerFn.make({
  input: uncertainForm,
  output: Schema.Void,
  // @ts-expect-error Every possible declaration at the marked position must be unambiguous.
  formInput: 0,
  handler: () => Effect.void,
});
