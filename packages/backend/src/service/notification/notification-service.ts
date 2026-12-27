import type { NotificationSubscriptionUpsertInput } from "@nihalgonsalves/expenses-shared/types/notification";
import type { User } from "@nihalgonsalves/expenses-shared/types/user";

import type { DbWithModels } from "../../create-prisma.ts";
import { AppError } from "../../utils/errors.ts";
import { generateId } from "../../utils/nanoid.ts";

class NotificationServiceError extends AppError {}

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
    const { endpoint, keys } = input.pushSubscription;

    // The keys are never sent to clients, so only the browser that owns the
    // subscription can move it to another user
    const existing =
      await this.prismaClient.orm.public.NotificationSubscription.where({
        endpoint,
      }).first();
    if (
      existing &&
      existing.userId !== user.id &&
      (existing.keyAuth !== keys.auth || existing.keyP256dh !== keys.p256dh)
    ) {
      throw new NotificationServiceError({
        code: "CONFLICT",
        message: "This subscription belongs to another user",
      });
    }

    const createOrUpdate = {
      userId: user.id,
      description,

      endpoint,
      keyAuth: keys.auth,
      keyP256dh: keys.p256dh,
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
