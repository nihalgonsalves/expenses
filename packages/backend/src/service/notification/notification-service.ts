import type { NotificationSubscriptionUpsertInput } from "@nihalgonsalves/expenses-shared/types/notification";
import type { User } from "@nihalgonsalves/expenses-shared/types/user";

import type { DbWithModels } from "../../create-prisma.ts";
import { generateId } from "../../utils/nanoid.ts";

export class NotificationService {
  private prismaClient: DbWithModels<"NotificationSubscription">;

  constructor(prismaClient: DbWithModels<"NotificationSubscription">) {
    this.prismaClient = prismaClient;
  }

  async getSubscriptions(user: User) {
    return this.prismaClient.orm.public.NotificationSubscription.where({
      userId: user.id,
    }).all();
  }

  async upsertSubscription(
    user: User,
    input: NotificationSubscriptionUpsertInput,
    description: string,
  ) {
    const createOrUpdate = {
      userId: user.id,
      description,

      endpoint: input.pushSubscription.endpoint,
      keyAuth: input.pushSubscription.keys.auth,
      keyP256dh: input.pushSubscription.keys.p256dh,
    };

    return this.prismaClient.orm.public.NotificationSubscription.upsert({
      create: { ...createOrUpdate, id: generateId() },
      update: createOrUpdate,
      conflictOn: ["endpoint"],
    });
  }

  async deleteSubscription(user: User, id: string) {
    await this.prismaClient.orm.public.NotificationSubscription.where({
      id,
      userId: user.id,
    }).deleteFirst();
  }
}
