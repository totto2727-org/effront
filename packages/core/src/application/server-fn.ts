import { Array, Effect, Predicate, Schema, Stream } from "effect";

import { attachEFFRONTMember, type EFFRONTIdentity, type EFFRONTMember } from "./effront-identity";
import type { AnyMiddleware } from "./middleware";
import { ServerFnInputError } from "../rsc/server-fn-error";

const ServerFnInvocationTypeId: unique symbol = Symbol.for("effront/ServerFnInvocation");

export class ServerFnOperationError extends Schema.TaggedError<ServerFnOperationError>()(
  "ServerFnOperationError",
  { cause: Schema.Defect() },
) {}

type ServerFnInvocation<ApplicationServices> = {
  readonly [ServerFnInvocationTypeId]: {
    readonly effect: Effect.Effect<
      unknown,
      ServerFnInputError | ServerFnOperationError,
      ApplicationServices
    >;
    readonly decodeResult: (value: unknown) => Effect.Effect<unknown, Schema.SchemaError>;
    readonly nativeFormEffect: ServerFnInvocation<ApplicationServices>[typeof ServerFnInvocationTypeId]["effect"];
    readonly identity: EFFRONTIdentity<ApplicationServices>;
    readonly middleware: ReadonlyArray<AnyMiddleware<ApplicationServices>>;
  };
};

type ServerFnInvocationMatch<ApplicationServices> =
  | { readonly _tag: "Native" }
  | { readonly _tag: "IdentityMismatch" }
  | {
      readonly _tag: "Match";
      readonly decodeResult: (value: unknown) => Effect.Effect<unknown, Schema.SchemaError>;
      readonly effect: Effect.Effect<
        unknown,
        ServerFnInputError | ServerFnOperationError,
        ApplicationServices
      >;
      readonly middleware: ReadonlyArray<AnyMiddleware<ApplicationServices>>;
    };

type ServerFnInput<Services> =
  | Schema.ConstraintCodec<unknown, unknown, Services, never>
  | ReadonlyArray<Schema.ConstraintCodec<unknown, unknown, Services, never>>;

type ServerFnArguments<Input, Side extends "Type" | "Encoded"> =
  Input extends ReadonlyArray<Schema.Constraint>
    ? {
        -readonly [Key in keyof Input]: Input[Key] extends Schema.Constraint
          ? Input[Key][Side]
          : never;
      }
    : Input extends Schema.Constraint
      ? [Input[Side]]
      : never;

type AcceptsNativeForm<S extends Schema.Constraint> = [S["Encoded"]] extends [FormData]
  ? FormData extends S["Encoded"]
    ? FormData extends S["Type"]
      ? false
      : [Extract<S["Type"], FormData>] extends [never]
        ? true
        : false
    : false
  : false;

type FormPosition<Input> = [Input] extends [readonly Schema.Constraint[]]
  ? {
      [K in keyof Input]: K extends `${infer I extends number}`
        ? Input[K] extends Schema.Constraint
          ? AcceptsNativeForm<Input[K]> extends true
            ? I
            : never
          : never
        : never;
    }[number]
  : [Input] extends [Schema.Constraint]
    ? AcceptsNativeForm<Input> extends true
      ? 0
      : never
    : never;

type CallerArguments<Args extends readonly unknown[], Form> = {
  [K in keyof Args]: K extends `${infer I extends number}`
    ? Args[K] | (I extends Form ? FormData : never)
    : Args[K];
};

interface ServerFunction<
  Args extends ReadonlyArray<unknown>,
  Output,
  ApplicationServices,
> extends EFFRONTMember<ApplicationServices, "ServerFn"> {
  (...args: Args): Promise<Output>;
}

type ValidateServerFnOutput<Output, Services> = [Output] extends [never]
  ? unknown
  : [Output] extends [Stream.Stream<infer _Value, infer Error, infer Requirements>]
    ? [Error] extends [never]
      ? [Requirements] extends [Services]
        ? unknown
        : { readonly "A streaming Server Function must fit the application services": never }
      : { readonly "A streaming Server Function must handle its Stream errors": never }
    : [Extract<Output, Stream.Stream<unknown, unknown, unknown>>] extends [never]
      ? unknown
      : { readonly "A Server Function cannot mix Stream and non-stream results": never };

type BrowserInput<Input> = Input extends readonly Schema.Constraint[]
  ? { readonly [K in keyof Input]: BrowserInput<Input[K]> }
  : Input extends Schema.Constraint
    ? Schema.ConstraintCodec<Input["Type"], Input["Encoded"], unknown, never>
    : never;

type ServerFnOutputSchema<Services> = Schema.ConstraintCodec<unknown, unknown, never, Services>;

type ServerFnResultType<Result, Output> = [Output] extends [never]
  ? never
  : Output extends Stream.Stream<unknown, unknown, unknown>
    ? ReadableStream<Result>
    : Result;

export type ServerFnFactory<ApplicationServices, AvailableServices> = {
  readonly make: <
    const Input extends ServerFnInput<AvailableServices>,
    Result extends ServerFnOutputSchema<AvailableServices>,
    Output = never,
    Error = never,
    const Form extends FormPosition<Input> = never,
  >(
    options: {
      readonly input: Input;
      readonly output: Result;
      readonly formInput?: Form;
      readonly clientInput?: BrowserInput<NoInfer<Input>>;
      readonly clientOutput?: Schema.ConstraintCodec<
        NoInfer<Result>["Type"],
        NoInfer<Result>["Encoded"],
        never,
        unknown
      >;
      readonly handler: (
        ...args: ServerFnArguments<Input, "Type">
      ) => Effect.Effect<Output, Error, AvailableServices>;
    } & ValidateServerFnOutput<Output, AvailableServices> &
      ([Output] extends [Result["Type"] | Stream.Stream<Result["Type"], unknown, AvailableServices>]
        ? unknown
        : { readonly "The handler result must match the output schema": never }),
  ) => ServerFunction<
    CallerArguments<ServerFnArguments<Input, "Type">, Form>,
    ServerFnResultType<Result["Type"], Output>,
    ApplicationServices
  >;
};

export const isServerFnStream = <Services>(
  value: unknown,
): value is Stream.Stream<unknown, unknown, Services> => Stream.isStream(value);

const directInvocationError = () =>
  new TypeError(
    "An EFFRONT ServerFn is a framework intrinsic and cannot be invoked directly in the server graph.",
  );

const isServerFnInvocation = <ApplicationServices>(
  value: unknown,
): value is ServerFnInvocation<ApplicationServices> =>
  Predicate.hasProperty(value, ServerFnInvocationTypeId);

export const matchServerFnInvocation = <ApplicationServices>(
  value: unknown,
  identity: EFFRONTIdentity<ApplicationServices>,
  nativeForm = false,
): ServerFnInvocationMatch<ApplicationServices> => {
  if (!isServerFnInvocation<ApplicationServices>(value)) {
    return { _tag: "Native" };
  }

  // The framework-owned brand proves the state shape; matching the opaque identity proves the
  // application service universe erased by the native React invocation.
  const metadata = value[ServerFnInvocationTypeId];
  if (metadata.identity !== identity) {
    return { _tag: "IdentityMismatch" };
  }

  return {
    _tag: "Match",
    effect: nativeForm ? metadata.nativeFormEffect : metadata.effect,
    decodeResult: metadata.decodeResult,
    middleware: metadata.middleware,
  };
};

export const makeServerFnFactory = <ApplicationServices, AvailableServices>(
  identity: EFFRONTIdentity<ApplicationServices>,
  middleware: ReadonlyArray<AnyMiddleware<ApplicationServices>>,
): ServerFnFactory<ApplicationServices, AvailableServices> => ({
  make: ({ input, output, formInput, handler }) => {
    const schemas =
      Array.ensure<Schema.ConstraintCodec<unknown, unknown, AvailableServices, never>>(input);
    const decode = Schema.decodeUnknownEffect(Schema.Tuple(schemas));
    const decodeResult = Schema.decodeUnknownEffect(output);
    const encodeNative = Schema.encodeUnknownEffect(
      Schema.Tuple(
        schemas.map((schema, index) => (index === formInput ? Schema.FormData : schema)),
      ),
    );
    const encodeResult = Schema.encodeUnknownEffect(output);
    const serverFunction = (...untrustedArgs: ReadonlyArray<unknown>) => {
      // Unary functions still ignore extra native arguments and decode undefined when omitted.
      const args = Array.isArray(input) ? untrustedArgs : [untrustedArgs[0]];
      const run = (wire: ReadonlyArray<unknown>) =>
        decode(wire).pipe(
          Effect.mapError(
            (cause) =>
              new ServerFnInputError({ detail: { message: cause.message, name: cause.name } }),
          ),
          Effect.flatMap((args: ReadonlyArray<unknown>) =>
            // Array.ensure widens the input schemas to an array, so Tuple decoding loses the
            // positional Type tuple. Successful decoding against those same schemas establishes
            // the handler's argument types, but TypeScript cannot recover that relationship here.
            handler(...(args as Parameters<typeof handler>)).pipe(
              Effect.flatMap(
                (value): Effect.Effect<unknown, Schema.SchemaError, AvailableServices> =>
                  isServerFnStream<AvailableServices>(value)
                    ? Effect.succeed(Stream.mapEffect(value, (item) => encodeResult(item)))
                    : encodeResult(value),
              ),
              Effect.mapError((cause) => new ServerFnOperationError({ cause })),
            ),
          ),
        );
      const unavailable =
        Promise.reject<
          ServerFnResultType<typeof output.Type, Effect.Success<ReturnType<typeof handler>>>
        >(directInvocationError());
      void unavailable.catch(() => undefined);

      return Object.assign(unavailable, {
        [ServerFnInvocationTypeId]: Object.freeze({
          effect: Effect.suspend(() => run(args)),
          nativeFormEffect: Effect.suspend(() => encodeNative(args)).pipe(
            Effect.mapError(
              (cause) =>
                new ServerFnInputError({ detail: { message: cause.message, name: cause.name } }),
            ),
            Effect.flatMap(run),
          ),
          decodeResult,
          identity,
          middleware,
        }),
      });
    };

    return attachEFFRONTMember(serverFunction, identity, "ServerFn");
  },
});
