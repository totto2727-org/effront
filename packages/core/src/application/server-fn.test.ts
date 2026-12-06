import { describe, expect, it } from "@effect/vitest";
import { Context, Effect, Option, Ref, Schema, Stream } from "effect";

import { Application } from "./effront";
import { type EFFRONTIdentity, getEFFRONTIdentity } from "./effront-identity";
import { isServerFnStream, matchServerFnInvocation } from "./server-fn";

class Greeting extends Context.Service<Greeting, { readonly prefix: string }>()(
  "effront/tests/application/server-fn/Greeting",
) {}

const invocationEffect = <Output, Services>(
  invocation: Promise<Output>,
  identity: EFFRONTIdentity<Services>,
) => {
  const match = matchServerFnInvocation(invocation, identity);
  if (match._tag !== "Match") {
    return Effect.die("Expected an EFFRONT ServerFn invocation.");
  }

  return match.effect;
};

describe("ServerFn.make", () => {
  it.effect("rejects direct invocation in the server graph", () =>
    Effect.gen(function* () {
      const EFFRONT = Application.effront();
      const serverFn = EFFRONT.ServerFn.make({
        output: Schema.String,
        input: Schema.String,
        handler: Effect.succeed,
      });

      yield* Effect.promise(() =>
        expect(serverFn("value")).rejects.toThrow(
          "An EFFRONT ServerFn is a framework intrinsic and cannot be invoked directly in the server graph.",
        ),
      );
    }),
  );

  it.effect("encodes each stream element with the declared result schema", () =>
    Effect.gen(function* () {
      const app = Application.effront();
      const action = app.ServerFn.make({
        input: [],
        output: Schema.OptionFromNullOr(Schema.FiniteFromString),
        handler: () => Effect.succeed(Stream.make(Option.some(7), Option.none<number>())),
      });
      const source = yield* invocationEffect(action(), getEFFRONTIdentity(app));
      if (!isServerFnStream<never>(source)) throw new Error("Expected a stream result");
      expect(yield* Stream.runCollect(source)).toEqual(["7", null]);
    }),
  );

  it.effect("rejects an output that fails schema validation", () =>
    Effect.gen(function* () {
      const app = Application.effront();
      const action = app.ServerFn.make({
        input: [],
        output: Schema.NonEmptyString,
        handler: () => Effect.succeed(""),
      });
      const error = yield* Effect.flip(invocationEffect(action(), getEFFRONTIdentity(app)));
      expect(error._tag).toBe("ServerFnOperationError");
    }),
  );

  it.effect("validates input and runs the handler with request services", () =>
    Effect.gen(function* () {
      const EFFRONT = Application.effront<Greeting>();
      const greet = EFFRONT.ServerFn.make({
        output: Schema.String,
        input: Schema.Struct({ name: Schema.NonEmptyString }),
        handler: Effect.fn("greet")(function* ({ name }) {
          const greeting = yield* Greeting;
          return `${greeting.prefix}, ${name}`;
        }),
      });

      const invocation: Promise<string> = greet({ name: "Nikhil" });
      const result = yield* invocationEffect(invocation, getEFFRONTIdentity(EFFRONT));

      expect(result).toBe("Hello, Nikhil");
    }).pipe(Effect.provideService(Greeting, { prefix: "Hello" })),
  );

  it.effect("decodes FormData before invoking a form action handler", () =>
    Effect.gen(function* () {
      const EFFRONT = Application.effront();
      const createGreeting = EFFRONT.ServerFn.make({
        output: Schema.String,
        input: Schema.fromFormData(Schema.Struct({ name: Schema.NonEmptyString })),
        handler: ({ name }) => Effect.succeed(`Hello, ${name}`),
      });
      const formData = new FormData();
      formData.set("name", "Nikhil");

      const invocation: Promise<string> = Reflect.apply(createGreeting, null, [
        formData,
      ] as ReadonlyArray<unknown>);
      const result = yield* invocationEffect(invocation, getEFFRONTIdentity(EFFRONT));

      expect(result).toBe("Hello, Nikhil");
    }),
  );

  it.effect("decodes previous state and FormData with request services", () =>
    Effect.gen(function* () {
      const EFFRONT = Application.effront<Greeting>();
      const greet = EFFRONT.ServerFn.make({
        output: Schema.String,
        input: [
          Schema.FiniteFromString,
          Schema.fromFormData(Schema.Struct({ name: Schema.NonEmptyString })),
        ],
        handler: Effect.fn("greet")(function* (count, { name }) {
          const greeting = yield* Greeting;
          return `${greeting.prefix}, ${name}: ${count + 1}`;
        }),
      });
      const form = new FormData();
      form.set("name", "Nikhil");
      const invocation: Promise<string> = Reflect.apply(greet, null, [
        "2",
        form,
      ] as ReadonlyArray<unknown>);
      const result = yield* invocationEffect(invocation, getEFFRONTIdentity(EFFRONT));
      expect(result).toBe("Hello, Nikhil: 3");
    }).pipe(Effect.provideService(Greeting, { prefix: "Hello" })),
  );

  it.effect("validates every positional argument before running the handler", () =>
    Effect.gen(function* () {
      let invoked: "Waiting" | "Invoked" = "Waiting";
      const EFFRONT = Application.effront();
      const action = EFFRONT.ServerFn.make({
        output: Schema.Void,
        input: [Schema.Finite, Schema.fromFormData(Schema.Struct({ name: Schema.NonEmptyString }))],
        handler: () =>
          Effect.sync(() => {
            invoked = "Invoked";
          }),
      });
      const form = new FormData();
      form.set("name", "Nikhil");
      for (const args of [["invalid state", form], [0, new FormData()], [0], []]) {
        const invocation = Reflect.apply(action, null, args);
        const exit = yield* Effect.exit(invocationEffect(invocation, getEFFRONTIdentity(EFFRONT)));
        expect(exit._tag).toBe("Failure");
      }
      expect(invoked).toBe("Waiting");
    }),
  );

  it.effect("keeps array and tuple Schemas as single arguments", () =>
    Effect.gen(function* () {
      const EFFRONT = Application.effront();
      const array = EFFRONT.ServerFn.make({
        output: Schema.Array(Schema.String),
        input: Schema.Array(Schema.String),
        handler: Effect.succeed,
      });
      const tuple = EFFRONT.ServerFn.make({
        output: Schema.Tuple([Schema.String, Schema.Finite]),
        input: Schema.Tuple([Schema.String, Schema.Finite]),
        handler: Effect.succeed,
      });
      const arrayResult = yield* invocationEffect(
        array(["first", "second"]),
        getEFFRONTIdentity(EFFRONT),
      );
      const tupleResult = yield* invocationEffect(tuple(["first", 2]), getEFFRONTIdentity(EFFRONT));
      expect(arrayResult).toEqual(["first", "second"]);
      expect(tupleResult).toEqual(["first", 2]);
    }),
  );

  it.effect("preserves unary handling of omitted and extra native arguments", () =>
    Effect.gen(function* () {
      const EFFRONT = Application.effront();
      const action = EFFRONT.ServerFn.make({
        output: Schema.String,
        input: Schema.Undefined,
        handler: () => Effect.succeed("done"),
      });
      for (const args of [[], [undefined, "ignored"]]) {
        const result = yield* invocationEffect(
          Reflect.apply(action, null, args),
          getEFFRONTIdentity(EFFRONT),
        );
        expect(result).toBe("done");
      }
    }),
  );

  it.effect("retains lazy execution and positional order after binding arguments", () =>
    Effect.gen(function* () {
      const values: Array<string> = [];
      const EFFRONT = Application.effront();
      const action = EFFRONT.ServerFn.make({
        output: Schema.String,
        input: [Schema.String, Schema.Finite, Schema.String],
        handler: (prefix, count, suffix) =>
          Effect.sync(() => {
            const value = `${prefix}:${count}:${suffix}`;
            values.push(value);
            return value;
          }),
      });
      const invocation = action.bind(null, "bound")(2, "tail");
      expect(values).toEqual([]);
      const result = yield* invocationEffect(invocation, getEFFRONTIdentity(EFFRONT));
      expect(result).toBe("bound:2:tail");
      expect(values).toEqual(["bound:2:tail"]);
    }),
  );

  it.effect("supports an empty argument list", () =>
    Effect.gen(function* () {
      const EFFRONT = Application.effront();
      const action = EFFRONT.ServerFn.make({
        output: Schema.String,
        input: [],
        handler: () => Effect.succeed("done"),
      });
      const result = yield* invocationEffect(action(), getEFFRONTIdentity(EFFRONT));
      expect(result).toBe("done");
    }),
  );

  it.effect("rejects extra native arguments for empty input before running the handler", () =>
    Effect.gen(function* () {
      let invoked = false;
      const EFFRONT = Application.effront();
      const action = EFFRONT.ServerFn.make({
        output: Schema.Void,
        input: [],
        handler: () =>
          Effect.sync(() => {
            invoked = true;
          }),
      });
      for (const args of [["extra"], [undefined], [new FormData()]]) {
        const error = yield* Effect.flip(
          invocationEffect(Reflect.apply(action, null, args), getEFFRONTIdentity(EFFRONT)),
        );
        expect(error).toMatchObject({ _tag: "ServerFnInputError" });
      }
      expect(invoked).toBe(false);
    }),
  );

  it.effect("rejects untrusted input before invoking the handler", () =>
    Effect.gen(function* () {
      const invoked = yield* Ref.make(false);
      const EFFRONT = Application.effront();
      const serverFn = EFFRONT.ServerFn.make({
        output: Schema.Void,
        input: Schema.Struct({ value: Schema.NonEmptyString }),
        handler: Effect.fn("serverFn")(function* () {
          yield* Ref.set(invoked, true);
        }),
      });
      const exit = yield* Effect.exit(
        invocationEffect(serverFn({ value: "" }), getEFFRONTIdentity(EFFRONT)),
      );

      const invokedBeforeRender = yield* Ref.get(invoked);
      expect(exit._tag).toBe("Failure");
      expect(invokedBeforeRender).toBe(false);
    }),
  );

  it.effect("remains lazy until the request handler executes it", () =>
    Effect.gen(function* () {
      const invoked = yield* Ref.make(false);
      const EFFRONT = Application.effront();
      const serverFn = EFFRONT.ServerFn.make({
        output: Schema.Void,
        input: Schema.Struct({ id: Schema.String }),
        handler: Effect.fn("serverFn")(function* () {
          yield* Ref.set(invoked, true);
        }),
      });

      const invocation = serverFn({ id: "session" });
      const invokedBeforeExecution = yield* Ref.get(invoked);
      expect(invokedBeforeExecution).toBe(false);

      yield* invocationEffect(invocation, getEFFRONTIdentity(EFFRONT));
      const invokedAfterExecution = yield* Ref.get(invoked);
      expect(invokedAfterExecution).toBe(true);
    }),
  );

  it("rejects an invocation owned by another EFFRONT application", () => {
    const First = Application.effront();
    const Second = Application.effront();
    const serverFn = First.ServerFn.make({
      output: Schema.String,
      input: Schema.String,
      handler: Effect.succeed,
    });

    const match = matchServerFnInvocation(serverFn("value"), getEFFRONTIdentity(Second));

    expect(match._tag).toBe("IdentityMismatch");
  });

  it("retains the middleware scope on the native invocation metadata", () => {
    const EFFRONT = Application.effront();
    const RequireScope = EFFRONT.Middleware.make((httpEffect) => httpEffect);
    const serverFn = EFFRONT.withMiddleware(RequireScope).ServerFn.make({
      output: Schema.String,
      input: Schema.String,
      handler: Effect.succeed,
    });

    const match = matchServerFnInvocation(serverFn("value"), getEFFRONTIdentity(EFFRONT));

    expect(match._tag).toBe("Match");
    if (match._tag === "Match") {
      expect(match.middleware).toEqual([RequireScope]);
    }
  });
});
