import { expect, test } from "@playwright/test";

const serverSecret = "acceptance-test-secret";

// The independent Wrangler host supplies these test-only runtime overrides.
const expected = { label: "Workers override", secretConfigured: true };

test("serves HTML and Flight responses without leaking server bindings", async ({
  page,
  request,
}) => {
  const html = await request.get("/");
  const htmlBody = await html.text();

  expect(html.status()).toBe(200);
  expect(html.headers()["content-type"]).toContain("text/html");
  expect(html.headers()["cache-control"]).toBe("private, no-store");
  expect(html.headers()["vary"]).toContain("Accept");
  expect(htmlBody).not.toContain(serverSecret);

  const flight = await request.get("/", { headers: { Accept: "text/x-component" } });
  const flightBody = await flight.text();

  expect(flight.status()).toBe(200);
  expect(flight.headers()["content-type"]).toContain("text/x-component");
  expect(flight.headers()["cache-control"]).toBe("private, no-store");
  expect(flight.headers()["vary"]).toContain("Accept");
  expect(flightBody).not.toContain(serverSecret);

  const scriptUrls = new Set<string>();
  page.on("response", (response) => {
    if (response.request().resourceType() === "script") {
      scriptUrls.add(response.url());
    }
  });
  await page.goto("/");
  await expect(page).toHaveTitle("Effront Workers");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(expected.label);
  await expect(page.getByTestId("secret-status")).toHaveText(
    expected.secretConfigured ? "Server secret configured" : "No server secret",
  );
  await expect(page.locator("body")).not.toContainText(serverSecret);

  expect(scriptUrls.size).toBeGreaterThan(0);
  for (const source of scriptUrls) {
    const asset = await request.get(source);
    expect(asset.ok()).toBeTruthy();
    expect(await asset.text()).not.toContain(serverSecret);
  }
});

test("hydrates the client counter and navigates application links", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Effront Workers");
  await page.waitForLoadState("networkidle");
  const counter = page.getByRole("button", { name: "Count: 0" });
  await expect(counter).toBeVisible();
  await counter.click();
  await expect(page.getByRole("button", { name: "Count: 1", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("About");
  await expect(page.getByTestId("label")).toHaveText(expected.label);

  await page.getByRole("link", { name: "Back home" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(expected.label);
});

test("invokes a Server Function with the request-scoped Workers greeting binding", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Read greeting binding" }).click();
  await expect(page.getByTestId("action-greeting")).toHaveText("Hello from workerd binding, Ada!");
});

test("returns a non-success response for an unknown route", async ({ request }) => {
  const response = await request.get("/not-a-route");
  expect(response.status()).toBe(404);
});

for (const javaScriptEnabled of [false, true]) {
  test.describe(`Server Function form with JavaScript ${javaScriptEnabled}`, () => {
    test.use({ javaScriptEnabled });
    test("submits FormData and restores form state", async ({ page }) => {
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      const posts: string[] = [];
      page.on("request", (request) => {
        if (request.method() === "POST") posts.push(request.resourceType());
      });
      await page.getByRole("textbox", { name: "Name", exact: true }).fill("Ada");
      await page.getByRole("button", { name: "Submit name" }).click();
      await expect(page.getByTestId("saved-name")).toHaveText("number 13");
      expect(posts).toEqual([javaScriptEnabled ? "fetch" : "document"]);
    });
  });
}

test("accepts decoded records and declared FormData for direct calls", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Compare form inputs" }).click();
  await expect(page.getByTestId("direct-form")).toHaveText("13/13");
});

test("stops before Flight on encode failure and rejects an invalid Flight result", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") requests.push(request.url());
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Validate -1", exact: true }).click();
  await expect(page.getByTestId("codec-error")).toHaveText("ServerFnInputError");
  expect(requests).toHaveLength(0);
  await page.getByRole("button", { name: "Validate 1", exact: true }).click();
  await expect(page.getByTestId("codec-error")).toHaveText("ServerFnTransportError");
  expect(requests).toHaveLength(1);
});
