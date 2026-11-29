import { Array, Context, Effect, Schema } from "effect";

import { ServerFnInputError } from "../rsc/server-fn-error";

export interface BrowserServerFnCodec {
  readonly input:
    | Schema.ConstraintEncoder<unknown>
    | ReadonlyArray<Schema.ConstraintEncoder<unknown>>;
  readonly formInput?: number;
  readonly output: Schema.ConstraintDecoder<unknown>;
}

export const makeBrowserServerFnCodec = ({ input, output, formInput }: BrowserServerFnCodec) => {
  const schemas = Array.ensure<Schema.ConstraintEncoder<unknown>>(input);
  const encode = Schema.encodeUnknownEffect(Schema.Tuple(schemas));
  const encodeForm =
    formInput === undefined
      ? undefined
      : Schema.encodeUnknownEffect(
          Schema.Tuple(
            schemas.map((schema, position) => (position === formInput ? Schema.FormData : schema)),
          ),
        );
  const decode = Schema.decodeUnknownEffect(output);
  return {
    encodeArguments: (args: ReadonlyArray<unknown>) => {
      const encodeInput =
        encodeForm && formInput !== undefined && args[formInput] instanceof FormData
          ? encodeForm
          : encode;
      return encodeInput(globalThis.Array.isArray(input) ? args : [args[0]]).pipe(
        Effect.mapError(
          (cause) =>
            new ServerFnInputError({ detail: { name: cause.name, message: cause.message } }),
        ),
      );
    },
    decodeResult: decode,
  };
};

export type LookupServerFnCodec = (id: string) => Promise<BrowserServerFnCodec | undefined>;
export class ServerFnCodecs extends Context.Service<ServerFnCodecs, LookupServerFnCodec>()(
  "effront/client/ServerFnCodecs",
) {}
