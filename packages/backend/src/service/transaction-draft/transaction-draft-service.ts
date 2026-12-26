import { toDescription } from "@nihalgonsalves/expenses-shared/text";
import type { CreateAppleWalletDraftInput } from "@nihalgonsalves/expenses-shared/types/transaction-draft";
import type { User } from "@nihalgonsalves/expenses-shared/types/user";

import type { DbWithModels } from "../../create-prisma.ts";
import { TransactionDraftSource } from "../../prisma-types.ts";
import { AppError } from "../../utils/errors.ts";
import { generateId } from "../../utils/nanoid.ts";
import type { INotificationDispatchWorker } from "../notification/notification-dispatch-worker.ts";

import { draftToNotificationPayload } from "./draft-mappers.ts";
import { parseFormattedAmount } from "./parse-formatted-amount.ts";

class TransactionDraftServiceError extends AppError {}

export class TransactionDraftService {
  private prismaClient: DbWithModels<"TransactionDraft">;
  private notificationDispatchWorker: INotificationDispatchWorker;

  constructor(
    prismaClient: DbWithModels<"TransactionDraft">,
    notificationDispatchWorker: INotificationDispatchWorker,
  ) {
    this.prismaClient = prismaClient;
    this.notificationDispatchWorker = notificationDispatchWorker;
  }

  /**
   * Always stores the draft, even if the amount can't be parsed
   */
  async createFromAppleWallet(
    user: Pick<User, "id">,
    input: CreateAppleWalletDraftInput,
    spentAt: Temporal.Instant,
  ) {
    const parsed = parseFormattedAmount(input.amount);

    const draft = await this.prismaClient.orm.public.TransactionDraft.create({
      id: generateId(),
      userId: user.id,
      source: TransactionDraftSource.APPLE_WALLET,
      // kept so that drafts can be re-parsed if the format changes
      rawInput: Object.fromEntries(
        Object.entries(input).filter(
          (entry): entry is [string, string] => entry[1] !== undefined,
        ),
      ),
      description:
        input.merchant === undefined ? null : toDescription(input.merchant),
      amount: parsed?.amount ?? null,
      scale: parsed?.scale ?? null,
      currencyCode: parsed?.currencyCode ?? null,
      spentAt,
    });

    try {
      await this.notificationDispatchWorker.sendNotifications({
        [user.id]: draftToNotificationPayload(draft),
      });
    } catch (error) {
      console.error(
        `Error sending draft notification to user=${user.id}`,
        error,
      );
    }

    return draft;
  }

  async getDrafts(user: Pick<User, "id">) {
    return this.prismaClient.orm.public.TransactionDraft.where({
      userId: user.id,
    })
      .orderBy((d) => d.spentAt.desc())
      .all();
  }

  async deleteDraft(
    user: Pick<User, "id">,
    id: string,
    prismaClient: DbWithModels<"TransactionDraft"> = this.prismaClient,
  ) {
    const deleted = await prismaClient.orm.public.TransactionDraft.where({
      id,
      userId: user.id,
    }).deleteFirst();

    if (deleted === null) {
      throw new TransactionDraftServiceError({
        code: "NOT_FOUND",
        message: "Draft not found",
      });
    }
  }
}
