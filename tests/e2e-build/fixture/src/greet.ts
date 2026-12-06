"use server";

import { Effect, Option, Schema } from "effect";
import { EFFRONT } from "./effront";
import { Host } from "./greeting-host";

export const greet = EFFRONT.ServerFn.make({
  input: Schema.Struct({
    name: Schema.OptionFromNullOr(Schema.String),
    suffix: Schema.OptionFromNullOr(Schema.String),
  }),
  output: Schema.OptionFromNullOr(Schema.String),
  handler: Effect.fn("greet")(function* ({ name, suffix }) {
    const host = yield* Host;
    return Option.map(
      name,
      (value) => `${host.greeting}, ${value}${Option.getOrElse(suffix, () => "!")}`,
    );
  }),
});

const Name = Schema.fromFormData(Schema.Struct({ name: Schema.NonEmptyString }));

export const submitName = EFFRONT.ServerFn.make({
  input: [
    Schema.FiniteFromString,
    Name.pipe(Schema.middlewareDecoding((effect) => Effect.andThen(Host, effect))),
  ],
  clientInput: [Schema.FiniteFromString, Name],
  formInput: 1,
  output: Schema.FiniteFromString,
  handler: (previous, { name }) => Effect.succeed(previous + name.length),
});

export const validateCount = EFFRONT.ServerFn.make({
  input: Schema.Natural,
  output: Schema.String,
  clientOutput: Schema.NonEmptyString,
  handler: () => Effect.succeed(""),
});
