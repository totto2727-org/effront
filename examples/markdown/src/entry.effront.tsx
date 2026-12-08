import { MarkdownDocument } from "@effront/markdown/document";
import { parseMarkdown } from "@effront/markdown";
import type { MarkdownEntry } from "@effront/markdown";
import { Context, Effect, Result, Schema } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";
import { Application } from "@effront/core";
import { manual } from "#example/content.ts";
import { Shell } from "./components/shell.tsx";

const EFFRONT = Application.effront();
const RootLayout = EFFRONT.Layout.make({
  render: ({ children }) =>
    Effect.succeed(
      <html lang="en" className="bg-gray-900 font-sans text-slate-200 scheme-dark">
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>Effront Markdown</title>
        </head>
        <body>
          <Shell>{children}</Shell>
        </body>
      </html>,
    ),
});

class CurrentEntry extends Context.Service<CurrentEntry, MarkdownEntry>()(
  "markdown-example/CurrentEntry",
) {}

const FindEntry = EFFRONT.Middleware.make<{ provides: CurrentEntry }>(
  Effect.fn(function* (httpEffect) {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const collection = yield* Effect.result(manual);
    if (Result.isFailure(collection)) {
      return HttpServerResponse.text("Unable to load Markdown collection", { status: 500 });
    }
    const entry = collection.success.get(request.url);
    if (!entry) {
      return HttpServerResponse.text("Not found", { status: 404 });
    }
    // oxlint-disable-next-line rules/no-effect-provide -- This runtime boundary provides service layers at the composition root.
    return yield* httpEffect.pipe(Effect.provideService(CurrentEntry, entry));
  }),
);
const Manual = EFFRONT.withMiddleware(FindEntry);
const ManualPage = Manual.Page.make({
  params: Schema.Struct({ path: Schema.String }),
  render: () =>
    Effect.gen(function* () {
      const entry = yield* CurrentEntry;
      const document = yield* parseMarkdown(entry);
      return (
        <article
          className="comark prose prose-slate prose-invert max-w-none prose-a:text-blue-300 prose-blockquote:border-blue-400 prose-pre:bg-slate-800 prose-td:border prose-td:border-slate-600 prose-td:px-4 prose-td:py-1.5 prose-th:border prose-th:border-slate-600 prose-th:px-4 prose-th:py-1.5"
          data-markdown-page={entry.url}
        >
          <MarkdownDocument value={document} />
        </article>
      );
    }),
});

const application = EFFRONT.make({
  routes: Manual.Routes.make({ layout: RootLayout }).page("/manual/*path", ManualPage),
});

// oxlint-disable-next-line import/no-default-export -- The Effront Vite plugin loads this application through its default export.
export default application;
