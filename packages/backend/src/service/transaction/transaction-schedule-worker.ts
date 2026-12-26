import {
  Queue,
  Worker,
  type JobProgress,
  type PostgresConnectionOptions,
  type PostgresQueueBackend,
} from "bullmq";
import type { Pool } from "pg";

import { TRANSACTION_SCHEDULE_BULLMQ_QUEUE } from "../../config.ts";
import type { PrismaClientType } from "../../create-prisma.ts";
import type { TransactionCreateInput } from "../../prisma-types.ts";
import type { IWorker } from "../../start-workers.ts";
import { generateId } from "../../utils/nanoid.ts";
import { createPostgresBackend, toBullMQConnection } from "../../postgres.ts";

import { getRRuleInstancesTzAware } from "./rrule-utils.ts";

type TransactionScheduleWorkerResult = {
  now: string;
  schedulesToProcessIds: string[];
  successfulSchedules: Record<
    string,
    { created: number; instances: string[]; nextOccurrenceAt: string }
  >;
  failedSchedules: Record<string, string>;
};

export class TransactionScheduleQueue {
  queue: Queue<
    { now: string | undefined },
    TransactionScheduleWorkerResult,
    string,
    { now: string | undefined },
    TransactionScheduleWorkerResult,
    string,
    PostgresQueueBackend,
    PostgresConnectionOptions
  >;

  private prisma: PrismaClientType;

  constructor(prisma: PrismaClientType, pool: Pool) {
    this.prisma = prisma;
    this.queue = new Queue(
      TRANSACTION_SCHEDULE_BULLMQ_QUEUE,
      { connection: toBullMQConnection(pool) },
      createPostgresBackend,
    );
  }

  async init() {
    const name = "process-transaction-schedules";
    const repeat = {
      // every hour
      pattern: "0 * * * *",
    };

    await this.queue.upsertJobScheduler(name, repeat, {
      name,
      data: { now: undefined },
    });
  }

  async processOnce(now?: Temporal.Instant) {
    await this.queue.add("process-transaction-schedules", {
      now: now?.toString(),
    });
  }

  protected async process(
    now: Temporal.Instant,
  ): Promise<TransactionScheduleWorkerResult> {
    const schedulesToProcess =
      await this.prisma.orm.public.TransactionSchedule.where((s) =>
        s.nextOccurrenceAt.lte(new Date(now.epochMilliseconds)),
      )
        .include("sheet", (sheet) => sheet.include("participants"))
        .all();

    const successfulSchedules: TransactionScheduleWorkerResult["successfulSchedules"] =
      {};
    const failedSchedules: TransactionScheduleWorkerResult["failedSchedules"] =
      {};

    await Promise.all(
      schedulesToProcess.map(async (schedule) => {
        const { tzAwarePastInstances, nextOccurrenceAt } =
          getRRuleInstancesTzAware(
            schedule,
            now.toZonedDateTimeISO(schedule.nextOccurrenceTzId),
          );

        if (tzAwarePastInstances.length > 0) {
          try {
            const userId = schedule.sheet?.participants.find(
              ({ role }) => role === "ADMIN",
            )?.participantId;

            if (!userId) {
              throw new Error("Unexpected schedule with no sheet admin");
            }

            const transactionInputWithIds: TransactionCreateInput[] =
              tzAwarePastInstances.map((instance) => ({
                id: generateId(),
                transactionScheduleId: schedule.id,
                type: schedule.type,
                sheetId: schedule.sheetId,
                category: schedule.category,
                description: schedule.description,
                amount: schedule.amount,
                scale: schedule.scale,
                spentAt: new Date(instance.toInstant().epochMilliseconds),
              }));

            const createdCount = await this.prisma.transaction(
              async (txClient) => {
                const count =
                  await txClient.orm.public.Transaction.createAndCount(
                    transactionInputWithIds,
                  );

                await txClient.orm.public.TransactionEntry.createAll(
                  transactionInputWithIds.map(
                    ({ id: transactionId, amount, scale }) => ({
                      id: generateId(),
                      transactionId,
                      userId,
                      amount,
                      scale,
                    }),
                  ),
                );

                await txClient.orm.public.TransactionSchedule.where({
                  id: schedule.id,
                }).updateFirst({
                  nextOccurrenceAt: new Date(
                    nextOccurrenceAt.toInstant().epochMilliseconds,
                  ),
                });

                return count;
              },
            );

            successfulSchedules[schedule.id] = {
              created: createdCount,
              nextOccurrenceAt: nextOccurrenceAt.toString(),
              instances: tzAwarePastInstances.map((instance) =>
                instance.toString(),
              ),
            };
          } catch (e) {
            failedSchedules[schedule.id] =
              e instanceof Error ? e.message : "Unknown error";
          }
        }
      }),
    );

    return {
      now: now.toString(),
      schedulesToProcessIds: schedulesToProcess.map(({ id }) => id),
      successfulSchedules,
      failedSchedules,
    };
  }
}

export class TransactionScheduleWorker
  extends TransactionScheduleQueue
  implements
    IWorker<{ now: string | undefined }, TransactionScheduleWorkerResult>
{
  worker: Worker<
    { now: string | undefined },
    TransactionScheduleWorkerResult,
    string,
    PostgresQueueBackend,
    JobProgress,
    PostgresConnectionOptions
  >;

  constructor(prisma: PrismaClientType, pool: Pool) {
    super(prisma, pool);
    this.worker = new Worker(
      TRANSACTION_SCHEDULE_BULLMQ_QUEUE,
      async (job) =>
        this.process(
          job.data.now
            ? Temporal.Instant.from(job.data.now)
            : Temporal.Now.instant(),
        ),
      { connection: toBullMQConnection(pool) },
      createPostgresBackend,
    );
  }
}
