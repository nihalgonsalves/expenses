import { describe, expect, it } from "vitest";

import type { TestHelpers } from "better-auth/plugins";

import {
  accountFactory,
  passkeyFactory,
  userFactory,
} from "../../test/factories.ts";
import { FakeEmailWorker } from "../../test/fake-email-worker.ts";
import { getPrisma } from "../../test/get-prisma.ts";
import { generateId } from "./nanoid.ts";

import { createAuth } from "./auth.ts";

const prisma = await getPrisma();
const emailWorker = new FakeEmailWorker();
const betterAuth = createAuth(prisma, emailWorker);

const getName = async (id: string) =>
  (await prisma.orm.public.User.where({ id }).firstOrThrow()).name;

const createSessions = async () => {
  const { user, cookieHeader } = await userFactory(prisma, betterAuth);
  // @ts-expect-error bad BetterAuth types, see plugins array.
  const testUtils: TestHelpers = (await betterAuth.$context).test;
  const { headers: otherHeaders } = await testUtils.login({
    userId: user.id,
  });
  const headers = new Headers({ cookie: cookieHeader });

  return {
    user,
    headers,
    getActive: async () => ({
      current: (await betterAuth.api.getSession({ headers })) !== null,
      other:
        (await betterAuth.api.getSession({ headers: otherHeaders })) !== null,
    }),
  };
};

describe("user names", () => {
  it("cleans up the name of a new user", async () => {
    const { user } = await betterAuth.api.createUser({
      body: { name: " a\nb ", email: `${generateId()}@example.com` },
    });

    expect(await getName(user.id)).toBe("a b");
  });

  it("falls back to the email for a new user without a name", async () => {
    const localPart = generateId().toLowerCase();
    const { user } = await betterAuth.api.createUser({
      body: { name: "", email: `${localPart}@example.com` },
    });

    expect(await getName(user.id)).toBe(localPart);
  });

  it.each([
    ["cleans up", `a\n${"b".repeat(200)}`, `a ${"b".repeat(98)}`],
    ["ignores a blank", " \n ", "Original"],
  ])("%s name when updating a user", async (_case, name, expected) => {
    const { user, cookieHeader } = await userFactory(prisma, betterAuth, {
      name: "Original",
    });

    await betterAuth.api.updateUser({
      body: { name },
      headers: { cookie: cookieHeader },
    });

    expect(await getName(user.id)).toBe(expected);
  });

  it("keeps the name when updating another field", async () => {
    const { user, cookieHeader } = await userFactory(prisma, betterAuth, {
      name: "Original",
    });

    await betterAuth.api.updateUser({
      body: { image: "https://example.com/avatar.png" },
      headers: { cookie: cookieHeader },
    });

    expect(await getName(user.id)).toBe("Original");
  });
});

describe("sessions", () => {
  it("revokes other sessions when a passkey is deleted", async () => {
    const { user, headers, getActive } = await createSessions();
    const { id } = await passkeyFactory(prisma, user.id);

    await betterAuth.api.deletePasskey({ body: { id }, headers });

    expect(await getActive()).toEqual({ current: true, other: false });
  });

  it("keeps sessions when deleting a passkey fails", async () => {
    const { headers, getActive } = await createSessions();
    const { user: otherUser } = await userFactory(prisma, betterAuth);
    const { id } = await passkeyFactory(prisma, otherUser.id);

    await expect(
      betterAuth.api.deletePasskey({ body: { id }, headers }),
    ).rejects.toMatchObject({ status: "UNAUTHORIZED" });

    expect(await getActive()).toEqual({ current: true, other: true });
  });

  it("keeps the current session if it is the only one", async () => {
    const { user, cookieHeader } = await userFactory(prisma, betterAuth);
    const headers = new Headers({ cookie: cookieHeader });
    const { id } = await passkeyFactory(prisma, user.id);

    await betterAuth.api.deletePasskey({ body: { id }, headers });

    expect(await betterAuth.api.getSession({ headers })).not.toBeNull();
  });

  it("revokes other sessions when an account is unlinked", async () => {
    const { user, headers, getActive } = await createSessions();
    const { id: accountId } = await accountFactory(prisma, user.id);
    await accountFactory(prisma, user.id);

    await betterAuth.api.unlinkAccount({ body: { accountId }, headers });

    expect(await getActive()).toEqual({ current: true, other: false });
  });

  it.each([
    ["with", { current: true, other: false }],
    ["without", { current: false, other: false }],
  ])(
    "revokes sessions when an email change is confirmed %s a session",
    async (type, expected) => {
      const { user, headers, getActive } = await createSessions();
      const newEmail = `${generateId().toLowerCase()}@example.com`;

      await betterAuth.api.changeEmail({ body: { newEmail }, headers });
      expect(await getActive()).toEqual({ current: true, other: true });

      const text = emailWorker.messages.at(-1)?.text;
      if (typeof text !== "string") throw new Error("No email was sent");
      const token = /verify-email\?token=([^&\s]+)/.exec(text)?.[1] ?? "";
      await betterAuth.api.verifyEmail({
        query: { token },
        headers: type === "with" ? headers : new Headers(),
      });

      const updated = await prisma.orm.public.User.where({
        id: user.id,
      }).firstOrThrow();
      expect(updated.email).toBe(newEmail);
      expect(await getActive()).toEqual(expected);
    },
  );
});
