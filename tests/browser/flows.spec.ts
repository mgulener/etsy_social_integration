import { createHmac } from "node:crypto";
import { test, expect } from "@playwright/test";

const protectedPages = ["/dashboard", "/settings", "/etsy/listings", "/pinterest/queue", "/pinterest/posts", "/instagram/queue", "/instagram/posts", "/facebook/queue", "/facebook/posts"];
const publicPages = ["/", "/login", "/privacy", "/terms", "/data-deletion"];
const protectedApis = [
  ["GET", "/api/auth/etsy/start"], ["GET", "/api/auth/pinterest/start"],
  ["POST", "/api/etsy/sync"], ["POST", "/api/pinterest/publish"], ["POST", "/api/instagram/publish"],
  ...["etsy-sync", "instagram-ai-captions", "instagram-publish"].flatMap(job => [
    ["GET", `/api/jobs/${job}/latest`], ["POST", `/api/jobs/${job}/run`]
  ]),
  ["POST", "/api/jobs/dismiss"], ["POST", "/api/instagram/caption"]
];
function token(expiresAt = Math.floor(Date.now() / 1000) + 3600) {
  const payload = Buffer.from(JSON.stringify({ userId: "browser-test-owner", email: "owner@test.invalid", expiresAt })).toString("base64url");
  return `${payload}.${createHmac("sha256", "pinterest-description-browser-test-only").update(payload).digest("base64url")}`;
}

test("public pages load; every private page and API rejects anonymous access", async ({ page, request }) => {
  for (const path of publicPages) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
  }
  for (const path of protectedPages) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
  for (const [method, path] of protectedApis) {
    const response = await request.fetch(path, { method, data: method === "POST" ? {} : undefined });
    expect(response.status(), `${method} ${path}`).toBe(401);
  }
  for (const channel of ["etsy/sync", "pinterest/publish", "instagram/publish", "facebook/publish", "health"]) {
    const response = await request.get(`/api/cron/${channel}`);
    expect(response.status(), channel).toBe(401);
  }
});

test("tampered, expired, malformed and extended session cookies cannot authenticate", async ({ page, context }) => {
  for (const value of ["invalid", `${token()}extra`, `${token()}.extra`, token(1)]) {
    await context.addCookies([{ name: "etsy_pinterest_admin", value, url: "http://127.0.0.1:3107" }]);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    await context.clearCookies();
  }
});

test("login rejects wrong credentials, opens all channel pages, and logout revokes the browser session", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("owner@test.invalid");
  await page.getByLabel("Password", { exact: true }).fill("incorrect");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Invalid email or password", { exact: true })).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill("owner@test.invalid");
  await page.getByLabel("Password", { exact: true }).fill("test-only-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const cookie = (await context.cookies()).find(cookie => cookie.name === "etsy_pinterest_admin");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
  for (const path of protectedPages) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator("h1").first()).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator("h1").first()).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  await page.getByRole("button", { name: /log\s?out|sign out/i }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await context.cookies()).some(cookie => cookie.name === "etsy_pinterest_admin")).toBe(false);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  expect(errors).toEqual([]);
});

test("Etsy and Pinterest OAuth reject forged state, bind the user, save mocked tokens and reject callback replay", async ({ context }) => {
  await context.addCookies([{ name: "etsy_pinterest_admin", value: token(), url: "http://127.0.0.1:3107" }]);
  const api = context.request;
  for (const provider of ["etsy", "pinterest"]) {
    const start = await api.get(`/api/auth/${provider}/start`, { maxRedirects: 0 });
    expect(start.status()).toBe(307);
    const location = new URL(start.headers().location);
    expect(location.hostname).toBe(provider === "etsy" ? "www.etsy.com" : "www.pinterest.com");
    if (provider === "etsy") {
      expect(location.searchParams.get("scope")).toBe("listings_r shops_r");
      expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    }
    const state = location.searchParams.get("state")!;
    const code = `test-${provider}-code`;
    const forged = await api.get(`/api/auth/${provider}/callback?code=${code}&state=forged`, { maxRedirects: 0 });
    expect(forged.headers().location).toContain(`${provider}=error`);
    const callback = `/api/auth/${provider}/callback?code=${code}&state=${encodeURIComponent(state)}`;
    if (provider === "pinterest") {
      const ownerCookie = token();
      const payload = Buffer.from(JSON.stringify({ userId: "other-owner", email: "other@test.invalid", expiresAt: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url");
      const otherCookie = `${payload}.${createHmac("sha256", "pinterest-description-browser-test-only").update(payload).digest("base64url")}`;
      await context.addCookies([{ name: "etsy_pinterest_admin", value: otherCookie, url: "http://127.0.0.1:3107" }]);
      const other = await api.get(callback, { maxRedirects: 0 });
      expect(other.headers().location).toContain("pinterest=error");
      await context.addCookies([{ name: "etsy_pinterest_admin", value: ownerCookie, url: "http://127.0.0.1:3107" }]);
    }
    const complete = await api.get(callback, { maxRedirects: 0 });
    expect(complete.headers().location).toContain(`${provider}=connected`);
    expect(complete.headers().location).not.toContain("warning");
    const replay = await api.get(callback, { maxRedirects: 0 });
    expect(replay.headers().location).toContain(`${provider}=error`);
    expect((await context.cookies()).some(cookie => cookie.name === (provider === "etsy" ? "etsy_oauth_pkce" : "pinterest_oauth_state"))).toBe(false);
  }
});
