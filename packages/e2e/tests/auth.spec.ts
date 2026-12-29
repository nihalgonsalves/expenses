import { randomUUID } from "crypto";

import type { Page } from "@playwright/test";

import { waitForInviteUrl, waitForOtp } from "../utils/mailpit";
import { test, expect } from "../utils/test";

const signInForm = async (page: Page, email: string) => {
  await page.getByLabel(/email/i).fill(email);
  await page.getByRole("button", { name: /send code/i }).click();
};

const signOut = async (page: Page, email: string) => {
  await page.getByRole("button", { name: email }).click();
  await page.getByRole("menuitem", { name: /sign out/i }).click();
  await expect(page).toHaveTitle(/sign in/i);
};

test("signs in and out successfully", async ({ page, request, createUser }) => {
  const { email } = await createUser();

  await page.goto("/auth/sign-in");

  await expect(page).toHaveTitle(/sign in/i);

  await signInForm(page, email);

  await page.getByLabel(/verification/i).fill(await waitForOtp(request, email));
  await page.getByRole("button", { name: /verify/i }).click();

  await expect(page).toHaveTitle(/transactions/i);

  await signOut(page, email);
});

test("signs up and back in with an OAuth provider", async ({
  page,
  backendSheets,
}) => {
  // See infra/dex.yml
  const email = "e2e-dex@example.com";
  await backendSheets.deleteUser(email);

  const signInWithDex = async () => {
    await page.goto("/auth/sign-in");
    await page.getByRole("button", { name: /login with dex/i }).click();

    await page.getByLabel(/email address/i).fill(email);
    await page.getByLabel(/password/i).fill("password1234");
    await page.getByRole("button", { name: /login/i }).click();

    await expect(page).toHaveTitle(/transactions/i);
  };

  await signInWithDex();

  await signOut(page, email);

  await signInWithDex();
});

test("clears saved data when the session has ended", async ({
  page,
  context,
  signIn,
}) => {
  const { email } = await signIn();
  await page.goto("/");

  const getSavedQueries = async () =>
    page.evaluate(async () => {
      // Runs in the page, so it cannot use functions from the outer scope
      // oxlint-disable-next-line unicorn/consistent-function-scoping
      const settle = async <T>(request: IDBRequest<T>) =>
        new Promise<T>((resolve, reject) => {
          request.addEventListener("success", () => {
            resolve(request.result);
          });
          request.addEventListener("error", () => {
            reject(new Error("IndexedDB request failed"));
          });
        });

      const db = await settle(indexedDB.open("expenses"));
      const values = await settle(
        db
          .transaction("react-query-cache")
          .objectStore("react-query-cache")
          .getAll(),
      );
      db.close();

      return JSON.stringify(values);
    });
  const hasSavedPages = async () =>
    page.evaluate(async () => caches.has("pages-cache"));

  // The service worker does not save pages in this environment
  await page.evaluate(async () => {
    const cache = await caches.open("pages-cache");
    await cache.put("/", new Response("saved page"));
  });
  await expect.poll(getSavedQueries).toContain(email);

  await context.clearCookies();
  await page.goto("/");
  await expect(page).toHaveTitle(/sign in/i);

  await expect.poll(hasSavedPages).toBe(false);
  // Longer than the persister's throttle, so that a late write would be seen
  await page.waitForTimeout(1500);
  expect(await getSavedQueries()).not.toContain(email);
});

test("signs up via invite flow successfully", async ({
  page,
  request,
  signIn,
  backendSheets,
  browser,
}) => {
  const user = await signIn();
  const { id } = await backendSheets.createGroup(user);

  await page.goto(`/groups/${id}`);

  const invitedUserEmail = `${randomUUID()}@example.com`;

  await page.getByRole("button", { name: /add participant/i }).click();
  await page.getByRole("textbox", { name: /name/i }).fill("Invited User");
  await page
    .getByRole("textbox", { name: /email address/i })
    .fill(invitedUserEmail);
  await page.getByRole("button", { name: /add/i }).click();

  // Closing the page before the invite is sent could abort the request
  const inviteUrl = await waitForInviteUrl(request, invitedUserEmail);
  await page.context().close();

  const otherPage = await (await browser.newContext()).newPage();
  await otherPage.goto(inviteUrl);
  await otherPage.waitForSelector("body[data-hydrated]");

  await signInForm(otherPage, invitedUserEmail);

  await otherPage
    .getByLabel(/verification/i)
    .fill(await waitForOtp(request, invitedUserEmail));
  await otherPage.getByRole("button", { name: /verify/i }).click();

  await otherPage.getByRole("link", { name: /sheets/i }).click();
  await expect(otherPage.getByText("Test Sheet")).toBeVisible();
});
