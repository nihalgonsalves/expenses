import { describe, expect, it } from "vitest";

import { userFactory } from "../../test/factories.ts";
import { FakeEmailWorker } from "../../test/fake-email-worker.ts";
import { getPrisma } from "../../test/get-prisma.ts";
import { generateId } from "./nanoid.ts";

import { createAuth } from "./auth.ts";

const prisma = await getPrisma();
const betterAuth = createAuth(prisma, new FakeEmailWorker());

const getName = async (id: string) =>
  (await prisma.orm.public.User.where({ id }).firstOrThrow()).name;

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
