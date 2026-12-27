import type { Page } from "@playwright/test";

import { waitForInviteUrl, waitForOtp } from "../utils/mailpit";
import { test, expect } from "../utils/test";
import { randomUUID } from "crypto";

const signInForm = async (page: Page, email: string) => {
  await page.getByLabel(/email/i).fill(email);
  await page.getByRole("button", { name: /send code/i }).click();
};

test("signs in and out successfully", async ({ page, request, createUser }) => {
  const { email } = await createUser();

  await page.goto("/auth/sign-in");

  await expect(page).toHaveTitle(/sign in/i);

  await signInForm(page, email);

  await page.getByLabel(/verification/i).fill(await waitForOtp(request, email));
  await page.getByRole("button", { name: /verify/i }).click();

  await expect(page).toHaveTitle(/transactions/i);

  await page.getByRole("button", { name: email }).click();
  await page.getByRole("menuitem", { name: /sign out/i }).click();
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
