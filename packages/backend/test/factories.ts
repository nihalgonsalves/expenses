import { faker } from "@faker-js/faker";

import { CURRENCY_CODES } from "@nihalgonsalves/expenses-shared/money";
import type { User } from "@nihalgonsalves/expenses-shared/types/user";

import type { PrismaClientType } from "../src/create-prisma.ts";
import { SheetParticipantRole, SheetType } from "../src/prisma-types.ts";
import { generateId } from "../src/utils/nanoid.ts";

import { getUserKeys } from "./web-push-utils.ts";
import type { BetterAuthInstance } from "../src/utils/auth.ts";
import type { TestHelpers } from "better-auth/plugins";

const randomItem = <T>(items: T[]): T =>
  items[Math.floor(Math.random() * items.length)]!;

export const currencyCodeFactory = () => randomItem(CURRENCY_CODES);

export const userFactory = async (
  prisma: PrismaClientType,
  betterAuth: BetterAuthInstance,
  overrides: Partial<{ name: string; email: string }> = {},
) => {
  // @ts-expect-error bad BetterAuth types, see plugins array.
  const testUtils: TestHelpers = (await betterAuth.$context).test;

  const betterAuthUser = await testUtils.saveUser(
    testUtils.createUser({
      name: overrides.name ?? faker.person.fullName(),
      email: overrides.email ?? faker.internet.email(),
    }),
  );

  const user = await prisma.orm.public.User.where({
    id: betterAuthUser.id,
  }).firstOrThrow();

  const { headers } = await testUtils.login({ userId: user.id });
  const cookieHeader = headers.get("cookie");
  if (!cookieHeader) {
    throw new Error("No Cookie header found in BetterAuth test utils response");
  }

  return { user, cookieHeader };
};

type SheetParticipantInput = {
  participantId: string;
  role: SheetParticipantRole;
};

const createSheet = async (
  prisma: PrismaClientType,
  opts: {
    type: SheetType;
    name: string;
    participants: SheetParticipantInput[];
    currencyCode?: string;
    isArchived?: boolean;
  },
) =>
  prisma.orm.public.Sheet.create({
    id: generateId(),
    type: opts.type,
    name: opts.name,
    currencyCode: opts.currencyCode ?? currencyCodeFactory(),
    isArchived: opts.isArchived ?? false,
    // Prisma rejects an empty nested create
    ...(opts.participants.length > 0
      ? { participants: (p) => p.create(opts.participants) }
      : {}),
  });

export const groupSheetFactory = async (
  prisma: PrismaClientType,
  opts: {
    withOwnerId?: string;
    withParticipantIds?: string[];
    currencyCode?: string;
    isArchived?: boolean;
  } = {},
) => {
  const participants: SheetParticipantInput[] = [];

  if (opts.withOwnerId) {
    participants.push({
      participantId: opts.withOwnerId,
      role: SheetParticipantRole.ADMIN,
    });
  }

  if (opts.withParticipantIds) {
    participants.push(
      ...opts.withParticipantIds.map((participantId) => ({
        participantId,
        role: SheetParticipantRole.MEMBER,
      })),
    );
  }

  return createSheet(prisma, {
    ...opts,
    type: SheetType.GROUP,
    name: `${faker.location.city()} trip`,
    participants,
  });
};

export const personalSheetFactory = async (
  prisma: PrismaClientType,
  opts: {
    withOwnerId?: string;
    currencyCode?: string;
    isArchived?: boolean;
  } = {},
) => {
  const participants: SheetParticipantInput[] = [];

  if (opts.withOwnerId) {
    participants.push({
      participantId: opts.withOwnerId,
      role: SheetParticipantRole.ADMIN,
    });
  }

  return createSheet(prisma, {
    ...opts,
    type: SheetType.PERSONAL,
    name: "Personal expenses",
    participants,
  });
};

export const notificationSubscriptionFactory = async (
  prisma: PrismaClientType,
  user: User,
  endpoint?: string,
) => {
  const { auth, p256dh } = getUserKeys();

  return prisma.orm.public.NotificationSubscription.create({
    id: generateId(),
    userId: user.id,
    description: "Test",
    endpoint: endpoint ?? `https://push.example.com/user/${user.id}`,
    keyAuth: auth,
    keyP256dh: p256dh,
  });
};

export const passkeyFactory = async (
  prisma: PrismaClientType,
  userId: string,
) =>
  prisma.orm.public.Passkey.create({
    userId,
    publicKey: "key",
    credentialID: generateId(),
    counter: 0,
    deviceType: "singleDevice",
    backedUp: false,
  });

export const accountFactory = async (
  prisma: PrismaClientType,
  userId: string,
) =>
  prisma.orm.public.Account.create({
    userId,
    accountId: generateId(),
    providerId: "test",
    issuer: "test",
  });
