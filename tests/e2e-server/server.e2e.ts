import { expect, test } from "@playwright/test";
import { request as nodeRequest } from "node:http";

test("native HTTP serves SSR, hydration, Server Functions and navigation", async ({
  page,
  request,
}, testInfo) => {
  const runtime = testInfo.project.name === "bun" ? "Bun" : "Node";
  const response = await request.get("/");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("charset=utf-8");
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  expect(await response.text()).toContain(`Hello from ${runtime}!`);
  const head = await request.head("/");
  expect(head.status()).toBe(200);
  expect(await head.body()).toHaveLength(0);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (/hydrat|server rendered html|did not match/i.test(message.text())) {
      errors.push(message.text());
    }
  });
  const documentResponse = await page.goto("/");
  expect(documentResponse?.headers()["content-type"]).toContain("charset=utf-8");
  await page.waitForLoadState("networkidle");
  expect(await page.evaluate(() => document.characterSet)).toBe("UTF-8");
  expect(errors).toEqual([]);
  await page.getByRole("button", { name: "Count: 0", exact: true }).click();
  await expect(page.getByRole("button", { name: "Count: 1", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Call a Server Function" }).click();
  await expect(page.getByTestId("action-greeting")).toHaveText(`Hello from ${runtime}!, Ada!`);
  // Observe real native animation frames, not a mocked transition API or React callback.
  const transition = page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const deadline = performance.now() + 5_000;
        const observe = () => {
          for (const animation of document.getAnimations()) {
            const effect = animation.effect;
            if (!(effect instanceof KeyframeEffect)) continue;
            const progress = effect.getComputedTiming().progress;
            if (
              effect.pseudoElement?.includes("effront-page") &&
              animation.playState === "running" &&
              typeof progress === "number" &&
              progress > 0 &&
              progress < 1
            ) {
              resolve(true);
              return;
            }
          }
          if (performance.now() >= deadline) resolve(false);
          else requestAnimationFrame(observe);
        };
        requestAnimationFrame(observe);
      }),
  );
  await page.getByRole("link", { name: "About", exact: true }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByTestId("label")).toHaveText(runtime);
  expect(await transition).toBe(true);
  expect(errors).toEqual([]);
});

test("public files and generated CSS are available in initial HTML without JavaScript", async ({
  browser,
  baseURL,
  request,
}, testInfo) => {
  const runtime = testInfo.project.name === "bun" ? "Bun" : "Node";
  const asset = await request.get("/hello.txt");
  expect(asset.status()).toBe(200);
  expect(await asset.text()).toBe(`Hello from ${runtime} public assets!\n`);
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(baseURL!);
    await expect(page.getByRole("main")).toHaveCSS("max-width", "768px");
    await expect(page.getByRole("button", { name: "Count: 0", exact: true })).toHaveCSS(
      "padding-left",
      "16px",
    );
    const styles = await page
      .locator('link[rel="stylesheet"]')
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    expect(styles.length).toBeGreaterThan(0);
    for (const href of styles) {
      const css = await request.get(href!, { headers: { Accept: "text/css" } });
      expect(css.status()).toBe(200);
      expect(css.headers()["content-type"]).toContain("text/css");
    }
  } finally {
    await context.close();
  }
});

test("native hosts do not impose Effront's former request-body size cap", async ({ request }) => {
  const response = await request.post("/__effront_body_policy_probe__", {
    data: "x".repeat(10 * 1024 * 1024 + 1),
  });
  expect(response.status()).toBe(404);
});

test("an app budget refuses a streamed Server Function before React decoding", async ({
  baseURL,
}) => {
  if (!baseURL) throw new Error("Expected an acceptance host URL");
  const status = await new Promise<number | undefined>((resolve, reject) => {
    const request = nodeRequest(`${baseURL}/`, {
      method: "POST",
      headers: {
        origin: baseURL,
        "content-type": "multipart/form-data; boundary=effront",
        "transfer-encoding": "chunked",
      },
      agent: false,
    });
    request.on("error", reject);
    request.setTimeout(5_000, () => request.destroy(new Error("No response to the oversize form")));
    request.once("response", (response) => {
      resolve(response.statusCode);
      response.resume();
      request.end();
    });
    request.write(
      `--effront\r\nContent-Disposition: form-data; name="0"\r\n\r\n${"x".repeat(32 * 1024)}`,
    );
  });
  expect(status).toBe(413);
});

test("production static policy never exposes server source or replaces missing assets with HTML", async ({
  request,
}, testInfo) => {
  test.skip(testInfo.project.name === "dev", "Vite owns the development filesystem policy");
  for (const path of [
    "/assets/missing.js",
    "/entry.server.ts",
    "/rsc/server.js",
    "/package.json",
    "/.env",
  ]) {
    const response = await request.get(path);
    expect(response.status()).toBe(404);
  }
  const response = await request.get("/hello.txt");
  const etag = response.headers()["etag"];
  expect(etag).toBeTruthy();
  const cached = await request.get("/hello.txt", { headers: { "If-None-Match": etag! } });
  expect(cached.status()).toBe(304);
  expect(await cached.body()).toHaveLength(0);
});
