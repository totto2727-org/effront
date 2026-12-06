"use server";

import { Effect, Schema } from "effect";
import { EFFRONT } from "../../effront";
import { demoOrganizer } from "./data";
import { CheckInStore } from "./services";

// In production, obtain this actor from verified request authentication, never from action input.
const currentOrganizer = demoOrganizer;

export const previewCheckIn = EFFRONT.ServerFn.make({
  input: Schema.Void,
  output: Schema.NullOr(
    Schema.Struct({
      eventId: Schema.String,
      eventName: Schema.String,
      organizerName: Schema.String,
      checkedIn: Schema.Natural,
      total: Schema.Natural,
      attendees: Schema.Array(
        Schema.Struct({
          ticketCode: Schema.String,
          attendeeName: Schema.String,
          status: Schema.Literals(["ready", "checked-in"]),
        }),
      ),
      audit: Schema.Array(
        Schema.Struct({
          ticketCode: Schema.String,
          actorId: Schema.String,
          occurredAt: Schema.String,
        }),
      ),
    }),
  ),
  handler: Effect.fn("previewCheckIn")(function* () {
    const store = yield* CheckInStore;
    return store.preview(currentOrganizer.id);
  }),
});

export const checkInAttendee = EFFRONT.ServerFn.make({
  input: Schema.Struct({ ticketCode: Schema.String }),
  output: Schema.Union([
    Schema.Struct({
      status: Schema.Literal("checked-in"),
      attendeeName: Schema.String,
      occurredAt: Schema.String,
    }),
    Schema.Struct({
      status: Schema.Literal("already-checked-in"),
      attendeeName: Schema.String,
      occurredAt: Schema.String,
    }),
    Schema.Struct({ status: Schema.Literal("invalid-ticket") }),
    Schema.Struct({ status: Schema.Literal("not-found") }),
    Schema.Struct({ status: Schema.Literal("forbidden") }),
  ]),
  handler: Effect.fn("checkInAttendee")(function* ({ ticketCode }) {
    const store = yield* CheckInStore;
    return store.checkIn(currentOrganizer.id, ticketCode);
  }),
});
