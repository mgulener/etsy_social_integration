import { createHmac } from "node:crypto";
import { test, expect } from "@playwright/test";

test("Instagram cancels stale AI responses and saves only the approved caption", async ({ page, context }) => {
  const payload = Buffer.from(JSON.stringify({ userId: "browser-test-owner", email: "owner@test.invalid", expiresAt: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url");
  const signature = createHmac("sha256", "pinterest-description-browser-test-only").update(payload).digest("base64url");
  await context.addCookies([{ name: "etsy_pinterest_admin", value: `${payload}.${signature}`, url: "http://127.0.0.1:3107" }]);
  let release!: () => void;
  let delivered!: () => void;
  let started = false;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const finished = new Promise<void>(resolve => { delivered = resolve; });
  await page.route("**/api/instagram/caption", async route => {
    started = true;
    await gate;
    await route.fulfill({ json: { caption: "Stale AI caption from closed editor." } }).catch(() => {});
    delivered();
  });
  await page.goto("/instagram/queue");
  const edit = page.getByRole("button", { name: "Edit caption", exact: true });
  await edit.click();
  let dialog = page.getByRole("dialog");
  await expect(dialog.locator("textarea")).toHaveValue("Original Instagram caption.");
  await dialog.getByRole("button", { name: "Update With AI" }).click();
  await expect.poll(() => started).toBe(true);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await edit.click();
  dialog = page.getByRole("dialog");
  await dialog.locator("textarea").fill("Approved Instagram caption.");
  release();
  await finished;
  await expect(dialog.getByRole("button", { name: "Update With AI" })).toBeEnabled();
  await expect(dialog.locator("textarea")).toHaveValue("Approved Instagram caption.");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".caption-snippet")).toHaveText("Approved Instagram caption.");
});
