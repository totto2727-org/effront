"use server";

import { Effect, Schema, Stream } from "effect";
import { EFFRONT } from "./effront";
import { storiesAfter, storyById } from "./feed-data";

export const getNote = EFFRONT.ServerFn.make({
  input: Schema.Struct({ id: Schema.Natural }),
  output: Schema.NullOr(Schema.String),
  handler: ({ id }) => Effect.succeed(storyById(id)?.detail ?? null),
});

export const streamFeed = EFFRONT.ServerFn.make({
  input: Schema.Struct({ after: Schema.Natural }),
  output: Schema.Struct({
    id: Schema.Natural,
    title: Schema.String,
    summary: Schema.String,
    detail: Schema.String,
  }),
  handler: ({ after }) =>
    Effect.succeed(
      Stream.fromIterable(storiesAfter(after)).pipe(
        Stream.mapEffect((story) => Effect.sleep(350).pipe(Effect.as(story))),
      ),
    ),
});
