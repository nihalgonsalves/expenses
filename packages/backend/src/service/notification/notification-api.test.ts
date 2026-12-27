import { describe, expect, it } from "vitest";

import { userFactory } from "../../../test/factories.ts";
import { getApiCaller } from "../../../test/get-api-caller.ts";

const { prisma, betterAuth, useProtectedCaller } = getApiCaller();

describe("getPublicKey", () => {
  it("returns the server public key", async () => {
    const userAndCookie = await userFactory(prisma, betterAuth);
    const caller = useProtectedCaller(userAndCookie);

    await expect(caller.notification.getPublicKey()).resolves.toBe(
      "<public-key>",
    );
  });
});

const args = {
  pushSubscription: {
    endpoint: "https://push.example.com/foo/bar",
    keys: {
      auth: "<auth-key>",
      p256dh: "<p256dh-key>",
    },
  },
};

const expected = {
  id: expect.any(String),
  description: "Macintosh (Safari)",
  endpoint: "https://push.example.com/foo/bar",
};

describe("getSubscriptions", () => {
  it("returns all user subscriptions", async () => {
    const userAndCookie = await userFactory(prisma, betterAuth);
    const caller = useProtectedCaller(userAndCookie);

    await caller.notification.upsertSubscription(args);
    await expect(caller.notification.getSubscriptions()).resolves.toStrictEqual(
      [expected],
    );
  });
});

describe("upsertSubscription", () => {
  it("creates a subscription", async () => {
    const userAndCookie = await userFactory(prisma, betterAuth);
    const caller = useProtectedCaller(userAndCookie);

    await expect(
      caller.notification.upsertSubscription(args),
    ).resolves.toStrictEqual(expected);
  });

  it("updates an existing subscription", async () => {
    const userAndCookie = await userFactory(prisma, betterAuth);
    const caller = useProtectedCaller(userAndCookie);

    const firstResult = await caller.notification.upsertSubscription(args);
    expect(firstResult).toStrictEqual(expected);

    const secondResult = await caller.notification.upsertSubscription(args);
    expect(secondResult).toStrictEqual(expected);

    expect(firstResult.id).toBe(secondResult.id);
  });

  it("moves a subscription to another user of the same browser", async () => {
    const first = useProtectedCaller(await userFactory(prisma, betterAuth));
    const second = useProtectedCaller(await userFactory(prisma, betterAuth));

    await first.notification.upsertSubscription(args);
    await second.notification.upsertSubscription(args);

    expect(await first.notification.getSubscriptions()).toHaveLength(0);
    expect(await second.notification.getSubscriptions()).toHaveLength(1);
  });

  it.each(["auth", "p256dh"])(
    "does not move a subscription if the %s key is different",
    async (key) => {
      const owner = useProtectedCaller(await userFactory(prisma, betterAuth));
      const other = useProtectedCaller(await userFactory(prisma, betterAuth));
      const { endpoint, keys } = args.pushSubscription;

      await owner.notification.upsertSubscription(args);
      await expect(
        other.notification.upsertSubscription({
          pushSubscription: { endpoint, keys: { ...keys, [key]: "different" } },
        }),
      ).rejects.toMatchObject({ code: "CONFLICT" });

      expect(await owner.notification.getSubscriptions()).toHaveLength(1);
    },
  );

  it("replaces the user's oldest subscription above the limit", async () => {
    const caller = useProtectedCaller(await userFactory(prisma, betterAuth));
    const other = useProtectedCaller(await userFactory(prisma, betterAuth));
    const subscribe = async (target: typeof caller, name: string) =>
      target.notification.upsertSubscription({
        pushSubscription: {
          ...args.pushSubscription,
          endpoint: `https://push.example.com/${name}`,
        },
      });

    await subscribe(other, "other");
    const ids: string[] = [];
    for (let i = 0; i < 11; i += 1) {
      const { id } = await subscribe(caller, `device-${i}`);
      ids.push(id);
    }

    const remaining = await caller.notification.getSubscriptions();
    expect(remaining.map(({ id }) => id).toSorted()).toStrictEqual(
      ids.slice(1).toSorted(),
    );
    expect(await other.notification.getSubscriptions()).toHaveLength(1);
  });
});

describe("deleteSubscription", () => {
  it("deletes a subscription", async () => {
    const userAndCookie = await userFactory(prisma, betterAuth);
    const caller = useProtectedCaller(userAndCookie);

    const { id } = await caller.notification.upsertSubscription(args);

    await caller.notification.deleteSubscription(id);

    await expect(
      prisma.orm.public.NotificationSubscription.where({ id }).first(),
    ).resolves.toBeNull();
  });
});
