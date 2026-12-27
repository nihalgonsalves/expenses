import type { NotificationSubscriptionUpsertInput } from "@nihalgonsalves/expenses-shared/types/notification";
import type { User } from "@nihalgonsalves/expenses-shared/types/user";

import type { DbWithModels } from "../../create-prisma.ts";
import { AppError } from "../../utils/errors.ts";
import { generateId } from "../../utils/nanoid.ts";

const MAX_SUBSCRIPTIONS_PER_USER = 10;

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

    const subscription =
      await this.prismaClient.orm.public.NotificationSubscription.upsert({
        create: { ...createOrUpdate, id: generateId() },
        update: createOrUpdate,
        conflictOn: ["endpoint"],
      });

    const excess =
      await this.prismaClient.orm.public.NotificationSubscription.where({
        userId: user.id,
      })
        .where((s) => s.id.neq(subscription.id))
        .orderBy((s) => s.updatedAt.desc())
        .offset(MAX_SUBSCRIPTIONS_PER_USER - 1)
        .all();

    if (excess.length > 0) {
      await this.prismaClient.orm.public.NotificationSubscription.where((s) =>
        s.id.in(excess.map(({ id }) => id)),
      ).deleteAll();
    }

    return subscription;
  }

  async deleteSubscription(user: User, id: string) {
    await this.prismaClient.orm.public.NotificationSubscription.where({
      id,
      userId: user.id,
    }).deleteFirst();
  }
}
