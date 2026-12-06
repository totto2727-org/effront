import { Effect } from "effect";
import type { ReactFormState } from "react-dom/client";

// React returns [actionResult, keyPath, referenceId, boundArity] from decodeFormState.
// Keep the original wire state for Flight and replace only the result for React rendering.
export const decodeServerFnFormState = <E>(
  state: ReactFormState | null,
  decode: (id: string, encoded: unknown) => Effect.Effect<unknown, E>,
) =>
  Effect.gen(function* () {
    if (state === null) return null;
    if (!Array.isArray(state) || typeof state[2] !== "string") {
      return yield* Effect.die(new TypeError("Unexpected React form state metadata."));
    }
    const result = yield* decode(state[2], state[0]);
    return Object.assign([], state, { 0: result });
  });
