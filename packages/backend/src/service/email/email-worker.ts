import {
  Queue,
  Worker,
  type JobProgress,
  type PostgresConnectionOptions,
  type PostgresQueueBackend,
} from "bullmq";
import type { Pool } from "pg";
import { createTransport, type SendMailOptions } from "nodemailer";
import { RateLimiterPostgres, RateLimiterRes } from "rate-limiter-flexible";

import { EMAIL_BULLMQ_QUEUE, config } from "../../config.ts";
import type { IWorker } from "../../start-workers.ts";
import { durationSeconds } from "../../utils/temporal.ts";
import { createPostgresBackend, toBullMQConnection } from "../../postgres.ts";
import { AppError } from "../../utils/errors.ts";

export type EmailPayload = Pick<
  SendMailOptions,
  "subject" | "text" | "headers"
> & {
  to: {
    name: string;
    address: string;
  };
};

export type IEmailWorker = {
  sendEmail: (email: EmailPayload) => Promise<void>;
};

export class EmailWorkerError extends AppError {}

const nodemailerTransport = createTransport({
  host: config.SMTP_HOST,
  port: config.SMTP_PORT,
  secure: config.SECURE,
  ...(config.SMTP_USER && config.SMTP_PASSWORD
    ? {
        auth: {
          user: config.SMTP_USER,
          pass: config.SMTP_PASSWORD,
        },
        requireTLS: true,
      }
    : undefined),
});

export class EmailQueue implements IEmailWorker {
  queue: Queue<
    EmailPayload,
    void,
    string,
    EmailPayload,
    void,
    string,
    PostgresQueueBackend,
    PostgresConnectionOptions
  >;

  globalRateLimiter: RateLimiterPostgres;
  recipientRateLimiter: RateLimiterPostgres;

  constructor(pool: Pool) {
    this.queue = new Queue(
      EMAIL_BULLMQ_QUEUE,
      { connection: toBullMQConnection(pool) },
      createPostgresBackend,
    );

    this.recipientRateLimiter = new RateLimiterPostgres({
      storeClient: pool,
      tableName: "email_rate_limits",
      tableCreated: true,
      keyPrefix: "rl:email:recipient",
      // 3 emails per minute per recipient
      points: 3,
      duration: durationSeconds({ minutes: 1 }),
    });

    this.globalRateLimiter = new RateLimiterPostgres({
      storeClient: pool,
      tableName: "email_rate_limits",
      tableCreated: true,
      keyPrefix: "rl:email:global",
      // very conservative current maximum of 100 emails per hour
      points: 100,
      duration: durationSeconds({ hours: 1 }),
    });
  }

  async sendEmail(email: EmailPayload) {
    try {
      await Promise.all([
        this.globalRateLimiter.consume("", 1),
        this.recipientRateLimiter.consume(email.to.address, 1),
      ]);
    } catch (error) {
      if (error instanceof RateLimiterRes) {
        throw new EmailWorkerError({
          code: "TOO_MANY_REQUESTS",
          message: "Email rate limit exceeded",
          cause: error,
        });
      }
    }

    await this.queue.add("email", email);
  }

  protected static async process(payload: EmailPayload): Promise<void> {
    await nodemailerTransport.sendMail({
      ...payload,
      from: `${config.APP_NAME} <${config.EMAIL_FROM}>`,
    });
  }
}

export class EmailWorker
  extends EmailQueue
  implements IWorker<EmailPayload, void>
{
  worker: Worker<
    EmailPayload,
    void,
    string,
    PostgresQueueBackend,
    JobProgress,
    PostgresConnectionOptions
  >;

  constructor(pool: Pool) {
    super(pool);
    this.worker = new Worker(
      EMAIL_BULLMQ_QUEUE,
      async (job) => EmailWorker.process(job.data),
      { connection: toBullMQConnection(pool) },
      createPostgresBackend,
    );
  }
}
