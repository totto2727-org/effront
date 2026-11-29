"use client";

import { Option } from "effect";
import { useActionState, useState } from "react";
import { greet, submitName, validateCount } from "./greet";

export function GreetingAction() {
  const [greeting, submit, pending] = useActionState(
    async () => Option.getOrThrow(await greet({ name: Option.some("Ada"), suffix: Option.none() })),
    "",
  );
  const [name, submitForm] = useActionState(submitName, 10);
  const [direct, setDirect] = useState("");
  const [error, setError] = useState("");
  return (
    <>
      <form action={submit}>
        <button disabled={pending}>Read greeting binding</button>
        <output data-testid="action-greeting">{greeting}</output>
      </form>
      <form action={submitForm}>
        <label>
          Name <input name="name" />
        </label>
        <button>Submit name</button>
        <output data-testid="saved-name">
          {typeof name} {name}
        </output>
      </form>
      <button
        onClick={async () => {
          const form = new FormData();
          form.set("name", "Ada");
          const record = await submitName(10, { name: "Ada" });
          const raw = await submitName(10, form);
          setDirect(`${record}/${raw}`);
        }}
      >
        Compare form inputs
      </button>
      <output data-testid="direct-form">{direct}</output>
      {[-1, 1].map((count) => (
        <button
          key={count}
          onClick={async () => {
            try {
              await validateCount(count);
              setError("unexpected success");
            } catch (cause) {
              setError(cause instanceof Error ? cause.name : "unknown");
            }
          }}
        >
          Validate {count}
        </button>
      ))}
      <output data-testid="codec-error">{error}</output>
    </>
  );
}
