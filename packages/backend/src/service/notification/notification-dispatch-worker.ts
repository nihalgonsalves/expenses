import https from "node:https";
import type { SocketConstructorOpts } from "node:net";

import {
  Queue,
  Worker,
  type JobProgress,
  type PostgresConnectionOptions,
  type PostgresQueueBackend,
} from "bullmq";
import type { Pool } from "pg";
import {
  sendNotification,
  WebPushError,
  type PushSubscription,
  type RequestOptions,
} from "web-push";

import {
  type NotificationPayload,
  ZNotificationPayload,
} from "@nihalgonsalves/expenses-shared/types/notification";

import { NOTIFICATION_BULLMQ_QUEUE } from "../../config.ts";
import type { PrismaClientType } from "../../create-prisma.ts";
import { createPostgresBackend, toBullMQConnection } from "../../postgres.ts";
import type { IWorker } from "../../start-workers.ts";

const PUSH_TIMEOUT_MS = 10_000;
const PUSH_CONCURRENCY = 5;

type WebPushQueueItem = {
  userId: string;
  subscriptionId: string;
  pushSubscription: PushSubscription;
  payload: NotificationPayload;
};
type NotificationDispatchResult = { id: string; userId: string } & (
  | { success: false; errorType: "SERVER"; statusCode: number }
  | { success: false; errorType: "UNKNOWN"; error: unknown }
  | { success: true }
);

export type INotificationDispatchWorker = {
  sendNotifications: (
    messagesByUserId: Record<string, NotificationPayload>,
  ) => Promise<void>;
};

export class NotificationDispatchQueue implements INotificationDispatchWorker {
  queue: Queue<
    WebPushQueueItem,
    NotificationDispatchResult,
    string,
    WebPushQueueItem,
    NotificationDispatchResult,
    string,
    PostgresQueueBackend,
    PostgresConnectionOptions
  >;

  protected prismaClient: PrismaClientType;

  constructor(prismaClient: PrismaClientType, pool: Pool) {
    this.prismaClient = prismaClient;

    this.queue = new Queue(
      NOTIFICATION_BULLMQ_QUEUE,
      { connection: toBullMQConnection(pool) },
      createPostgresBackend,
    );
  }

  async sendNotifications(
    messagesByUserId: Record<string, NotificationPayload>,
  ) {
    const subscriptions =
      await this.prismaClient.orm.public.NotificationSubscription.where((s) =>
        s.userId.in(Object.keys(messagesByUserId)),
      ).all();

    await this.queue.addBulk(
      subscriptions.map(({ id, userId, endpoint, keyAuth, keyP256dh }) => ({
        name: "push-message",
        data: {
          userId,
          subscriptionId: id,
          pushSubscription: {
            endpoint,
            keys: {
              auth: keyAuth,
              p256dh: keyP256dh,
            },
          },
          payload: ZNotificationPayload.parse(messagesByUserId[userId]),
        },
      })),
    );
  }
}

export class NotificationDispatchWorker
  extends NotificationDispatchQueue
  implements IWorker<WebPushQueueItem, NotificationDispatchResult>
{
  worker: Worker<
    WebPushQueueItem,
    NotificationDispatchResult,
    string,
    PostgresQueueBackend,
    JobProgress,
    PostgresConnectionOptions
  >;

  private vapidDetails: NonNullable<RequestOptions["vapidDetails"]>;
  private agentOptions: https.AgentOptions;

  constructor(
    prismaClient: PrismaClientType,
    pool: Pool,
    vapidDetails: NonNullable<RequestOptions["vapidDetails"]>,
    egressProxyUrl: string,
  ) {
    super(prismaClient, pool);
    this.vapidDetails = vapidDetails;
    this.agentOptions =
      egressProxyUrl === "unsafe-no-proxy"
        ? {}
        : { proxyEnv: { HTTPS_PROXY: egressProxyUrl } };
    this.worker = new Worker(
      NOTIFICATION_BULLMQ_QUEUE,
      async (job) => this.process(job.data),
      {
        connection: toBullMQConnection(pool),
        concurrency: PUSH_CONCURRENCY,
      },
      createPostgresBackend,
    );
  }

  private async process({
    subscriptionId,
    userId,
    pushSubscription,
    payload,
  }: WebPushQueueItem): Promise<NotificationDispatchResult> {
    const baseResult = { id: subscriptionId, userId };

    // The timeout covers connecting to the proxy, and the signal everything after,
    // including slow responses. The agent's type is missing the signal option
    const agentOptions: https.AgentOptions &
      Pick<SocketConstructorOpts, "signal"> = {
      ...this.agentOptions,
      timeout: PUSH_TIMEOUT_MS,
      signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
    };

    try {
      await sendNotification(pushSubscription, JSON.stringify(payload), {
        vapidDetails: this.vapidDetails,
        agent: new https.Agent(agentOptions),
      });

      return { ...baseResult, success: true };
    } catch (error) {
      if (error instanceof WebPushError) {
        console.error(
          `Error sending notification to user=${userId}, endpoint=${pushSubscription.endpoint}, statusCode=${error.statusCode}`,
        );

        if ([400, 404, 410].includes(error.statusCode)) {
          await this.prismaClient.orm.public.NotificationSubscription.where({
            id: subscriptionId,
          }).deleteAll();
        }

        return {
          ...baseResult,
          success: false,
          errorType: "SERVER",
          statusCode: error.statusCode,
        };
      } else {
        console.error(
          `Error sending notification to user=${userId}, endpoint=${pushSubscription.endpoint}`,
          error,
        );

        return {
          ...baseResult,
          success: false,
          errorType: "UNKNOWN",
          error,
        };
      }
    }
  }
}
