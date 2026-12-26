import { describe, expect, it, vi } from "vitest";

import {
  accountFactory,
  notificationSubscriptionFactory,
  passkeyFactory,
  personalSheetFactory,
  userFactory,
} from "../../../test/factories.ts";
import { generateId } from "../../utils/nanoid.ts";

import { UserService } from "./user-service.ts";
import { getApiCaller } from "../../../test/get-api-caller.ts";
import { createPersonalSheetTransactionInput } from "../../../test/input.ts";

const { usePublicCaller, useProtectedCaller, prisma, betterAuth, emailWorker } =
  getApiCaller();

describe("signOut", () => {
  it("signs a user out", async () => {
    const clearSiteData = vi.fn<() => void>();

    const caller = usePublicCaller({ clearSiteData });

    await caller.user.signOut();
    expect(clearSiteData).toHaveBeenCalledExactlyOnceWith();
  });

  it("revokes the session and expires its cookie", async () => {
    const { cookieHeader } = await userFactory(prisma, betterAuth);
    const headers = new Headers({ cookie: cookieHeader });
    expect(await betterAuth.api.getSession({ headers })).not.toBeNull();

    const responseHeaders = new Headers();
    const caller = usePublicCaller({
      headers,
      appendResponseHeaders: (added) => {
        for (const cookie of added.getSetCookie()) {
          responseHeaders.append("set-cookie", cookie);
        }
      },
    });
    await caller.user.signOut();

    expect(await betterAuth.api.getSession({ headers })).toBeNull();
    expect(responseHeaders.getSetCookie()).toContainEqual(
      expect.stringMatching(/session_token=;.*Max-Age=0/),
    );
  });
});

describe("findActiveById", () => {
  const userService = new UserService(prisma, betterAuth, emailWorker);

  it.each([
    ["finds a user who is not banned", false, null, true],
    ["ignores a banned user", true, null, false],
    ["ignores a user whose ban is active", true, 60_000, false],
    ["finds a user whose ban has expired", true, -60_000, true],
  ])("%s", async (_case, banned, expiresInMs, isFound) => {
    const { user } = await userFactory(prisma, betterAuth);
    await prisma.orm.public.User.where({ id: user.id }).updateFirst({
      banned,
      banExpires:
        expiresInMs === null ? null : new Date(Date.now() + expiresInMs),
    });

    const found = await userService.findActiveById(user.id);
    expect(found !== null).toBe(isFound);
  });
});

describe("anonymizeUser", () => {
  it("removes all credentials and personal data", async () => {
    const userAndCookie = await userFactory(prisma, betterAuth);
    const { user } = userAndCookie;
    const caller = useProtectedCaller(userAndCookie, {});
    const userId = user.id;
    const models = prisma.orm.public;

    await models.User.where({ id: userId }).updateFirst({
      image: "https://example.com/avatar.png",
      theme: "dark",
    });
    await accountFactory(prisma, userId);
    await passkeyFactory(prisma, userId);
    await betterAuth.api.createApiKey({ body: { name: "Test", userId } });
    await notificationSubscriptionFactory(prisma, user);
    await models.TransactionDraft.create({
      id: generateId(),
      userId,
      source: "APPLE_WALLET",
      rawInput: {},
      spentAt: Temporal.Now.instant(),
    });
    await caller.transaction.setCategoryEmoji({ id: "Food", emoji: "🍕" });
    await caller.user.createCategoryGroup({ name: "Food", categories: [] });

    const getCounts = async () => ({
      accounts: (await models.Account.where({ userId }).all()).length,
      passkeys: (await models.Passkey.where({ userId }).all()).length,
      apiKeys: (await models.Apikey.where({ referenceId: userId }).all())
        .length,
      sessions: (await models.Session.where({ userId }).all()).length,
      subscriptions: (
        await models.NotificationSubscription.where({ userId }).all()
      ).length,
      drafts: (await models.TransactionDraft.where({ userId }).all()).length,
      categories: (await models.Category.where({ userId }).all()).length,
      categoryGroups: (await models.CategoryGroup.where({ userId }).all())
        .length,
    });

    const before = await getCounts();
    expect(Object.values(before)).toEqual(Object.keys(before).map(() => 1));

    await caller.user.anonymizeUser();

    const after = await getCounts();
    expect(Object.values(after)).toEqual(Object.keys(after).map(() => 0));
    expect(await models.User.where({ id: userId }).first()).toMatchObject({
      image: null,
      theme: null,
    });
  });

  it("refuses new sessions", async () => {
    const userAndCookie = await userFactory(prisma, betterAuth);
    await useProtectedCaller(userAndCookie, {}).user.anonymizeUser();

    const { internalAdapter } = await betterAuth.$context;
    await expect(
      internalAdapter.createSession(userAndCookie.user.id),
    ).rejects.toMatchObject({ body: { code: "BANNED_USER" } });
  });

  it("anonymizes a user", async () => {
    const userAndCookie = await userFactory(prisma, betterAuth);
    const user = userAndCookie.user;

    const caller = useProtectedCaller(userAndCookie, {});

    const deletedUserId = await caller.user.anonymizeUser();

    expect(deletedUserId).toBe(user.id);

    const deletedUser = await prisma.orm.public.User.where({
      id: user.id,
    }).first();
    expect(deletedUser).toMatchObject({
      id: user.id,
      name: "Deleted User",
      email: expect.stringMatching(/^deleted_.+@example.com$/),
    });
  });

  it("clears site data", async () => {
    const userAndCookie = await userFactory(prisma, betterAuth);

    const clearSiteData = vi.fn<() => void>();
    const caller = useProtectedCaller(userAndCookie, { clearSiteData });

    await caller.user.anonymizeUser();

    expect(clearSiteData).toHaveBeenCalledExactlyOnceWith();
  });

  it("deletes personal sheets and transactions", async () => {
    const userAndCookie = await userFactory(prisma, betterAuth);
    const user = userAndCookie.user;

    const personalSheet = await personalSheetFactory(prisma, {
      withOwnerId: user.id,
    });

    const caller = useProtectedCaller(userAndCookie, {});

    const transaction = await caller.transaction.createPersonalSheetTransaction(
      createPersonalSheetTransactionInput(
        personalSheet.id,
        personalSheet.currencyCode,
        "EXPENSE",
      ),
    );

    await caller.user.anonymizeUser();

    await expect(
      prisma.orm.public.Sheet.where({ id: personalSheet.id }).first(),
    ).resolves.toBeNull();

    await expect(
      prisma.orm.public.Transaction.where({ id: transaction.id }).first(),
    ).resolves.toBeNull();
  });
});

describe("category groups", () => {
  it("creates, updates, and deletes a user's category group", async () => {
    const userAndCookie = await userFactory(prisma, betterAuth);
    const caller = useProtectedCaller(userAndCookie, {});

    const created = await caller.user.createCategoryGroup({
      name: "Food",
      categories: ["Eating Out", "Work Lunch"],
    });

    await expect(caller.user.getCategoryGroups()).resolves.toMatchObject([
      {
        id: created.id,
        name: "Food",
        categories: ["Eating Out", "Work Lunch"],
      },
    ]);

    await caller.user.updateCategoryGroup({
      id: created.id,
      name: "Meals",
      categories: ["Eating Out"],
    });

    await caller.user.deleteCategoryGroup(created.id);
    await expect(caller.user.getCategoryGroups()).resolves.toEqual([]);
  });

  it("does not let a category belong to two groups for the same user", async () => {
    const userAndCookie = await userFactory(prisma, betterAuth);
    const caller = useProtectedCaller(userAndCookie, {});

    await caller.user.createCategoryGroup({
      name: "Food",
      categories: ["Groceries"],
    });

    await expect(
      caller.user.createCategoryGroup({
        name: "Home",
        categories: ["Groceries"],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
