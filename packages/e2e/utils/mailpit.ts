import { expect, type APIRequestContext } from "@playwright/test";
import { z } from "zod";

import { MAILPIT_URL } from "./env";

// https://mailpit.axllent.org/docs/api-v1/view.html#get-/api/v1/search
const ZSearchResult = z.object({
  messages: z.array(z.object({ ID: z.string() })),
});

// https://mailpit.axllent.org/docs/api-v1/view.html#get-/api/v1/message/-ID-
const ZEmail = z.object({ Text: z.string() });

const waitForEmailText = async (
  request: APIRequestContext,
  { to, subject }: { to: string; subject: string },
): Promise<string> => {
  let id: string | undefined;

  await expect
    .poll(
      async () => {
        const response = await request.get(`${MAILPIT_URL}/api/v1/search`, {
          params: { query: `to:"${to}" subject:"${subject}"` },
        });
        id = ZSearchResult.parse(await response.json()).messages[0]?.ID;
        return id;
      },
      { message: `email "${subject}" to ${to}`, timeout: 15_000 },
    )
    .toBeDefined();

  const response = await request.get(`${MAILPIT_URL}/api/v1/message/${id}`);
  return ZEmail.parse(await response.json()).Text;
};

const extract = (text: string, pattern: RegExp): string => {
  const match = pattern.exec(text)?.[1];
  if (match == null) {
    throw new Error(`Email did not match ${pattern}:\n${text}`);
  }
  return match;
};

export const waitForOtp = async (request: APIRequestContext, to: string) =>
  extract(
    await waitForEmailText(request, { to, subject: "verification code" }),
    /\bcode (\d{6})\b/,
  );

export const waitForInviteUrl = async (
  request: APIRequestContext,
  to: string,
) =>
  extract(
    await waitForEmailText(request, { to, subject: "Share expenses for" }),
    /(https?:\/\/\S+\/auth\/sign-in\S*)/,
  );
