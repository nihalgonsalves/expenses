import {
  type Money,
  sumMoney,
  zeroMoney,
  negateMoney,
  equalMoney,
  addMoney,
} from "@nihalgonsalves/expenses-shared/money";
import { simplifyBalances } from "@nihalgonsalves/expenses-shared/simplify-balances";
import type { NotificationPayload } from "@nihalgonsalves/expenses-shared/types/notification";
import type {
  GroupSheetWithParticipants,
  Sheet,
} from "@nihalgonsalves/expenses-shared/types/sheet";
import type {
  TransactionSummaryResponse,
  CreateGroupSheetTransactionInput,
  CreateGroupSheetSettlementInput,
  CreatePersonalSheetTransactionInput,
  GroupSheetParticipantItem,
  CreatePersonalSheetTransactionScheduleInput,
  UpdatePersonalSheetTransactionInput,
  BalanceSimplificationResponse,
  ReplaceGroupSheetTransactionInput,
} from "@nihalgonsalves/expenses-shared/types/transaction";
import type { User } from "@nihalgonsalves/expenses-shared/types/user";

import type {
  DbWithModels,
  OrmModels,
  PrismaClientType,
} from "../../create-prisma.ts";
import {
  TransactionType,
  type TransactionClient,
  type TransactionEntry,
  type TransactionEntryCreateWithoutTransactionInput,
  type User as PrismaUser,
} from "../../prisma-types.ts";
import { generateId } from "../../utils/nanoid.ts";
import { AppError } from "../../utils/errors.ts";
import type { INotificationDispatchWorker } from "../notification/notification-dispatch-worker.ts";
import type { TransactionDraftService } from "../transaction-draft/transaction-draft-service.ts";

import {
  transactionToNotificationPayload,
  transferToNotificationPayload,
} from "./notification-mappers.ts";
import {
  mapInputToCreatePersonalTransaction,
  mapInputToCreatePersonalTransactionEntry,
  mapInputToCreatePersonalTransactionSchedule,
} from "./prisma-mappers.ts";

class TransactionServiceError extends AppError {}

// Postgres allows at most 65,535 bind parameters per statement
const ROWS_PER_INSERT = 1000;

const sumTransactions = (
  currencyCode: string,
  transactions: TransactionEntry[],
): Money =>
  sumMoney(
    transactions.map((txn) => ({
      currencyCode,
      amount: txn.amount,
      scale: txn.scale,
    })),
    currencyCode,
  );

const verifyAmountIsAbsolute = (money: Money) => {
  if (money.amount < 0) {
    throw new TransactionServiceError({
      code: "BAD_REQUEST",
      message: "Amount must be absolute",
    });
  }
};

const verifyOriginalMoney = (
  sheetCurrencyCode: string,
  originalMoney: Money | undefined,
) => {
  if (!originalMoney) return;

  if (originalMoney.currencyCode === sheetCurrencyCode) {
    throw new TransactionServiceError({
      code: "BAD_REQUEST",
      message: "Original currency must differ from sheet currency",
    });
  }

  verifyAmountIsAbsolute(originalMoney);
};

export const calculateBalances = (
  groupSheet: Sheet,
  type: TransactionType,
  transactions: (TransactionEntry & { user: Pick<PrismaUser, "name"> })[],
): GroupSheetParticipantItem[] => {
  const participants = new Map(
    transactions.map(({ userId, user: { name } }) => [
      userId,
      { id: userId, name },
    ]),
  ).values();

  return [...participants]
    .map(({ id, name }): GroupSheetParticipantItem => {
      const userTransactions = transactions.filter(
        ({ userId }) => userId === id,
      );

      const positiveTransactions = userTransactions.filter(
        ({ amount }) => 0 < amount,
      );

      const negativeTransactions = userTransactions.filter(
        ({ amount }) => amount < 0,
      );

      if (type === "TRANSFER") {
        const balance = sumTransactions(
          groupSheet.currencyCode,
          userTransactions,
        );

        return {
          id,
          type: balance.amount < 0 ? "transfer_from" : "transfer_to",
          name,
          balance: {
            actual: balance,
            share: balance,
          },
        };
      }

      return {
        id,
        type: "participant",
        name,
        balance: {
          actual: sumTransactions(
            groupSheet.currencyCode,
            type === "EXPENSE" ? positiveTransactions : negativeTransactions,
          ),
          share: sumTransactions(
            groupSheet.currencyCode,
            type === "EXPENSE" ? negativeTransactions : positiveTransactions,
          ),
        },
      };
    })
    .filter(
      ({ balance: { actual, share } }) =>
        actual.amount !== 0 || share.amount !== 0,
    )
    .toSorted((a, b) => a.balance.share.amount - b.balance.share.amount);
};

const verifyCurrencies = (
  sheetCurrencyCode: string,
  ...inputCurrencyCodes: string[]
) => {
  const allCodes = new Set([sheetCurrencyCode, ...inputCurrencyCodes]);
  if (allCodes.size !== 1 || !allCodes.has(sheetCurrencyCode)) {
    throw new TransactionServiceError({
      code: "BAD_REQUEST",
      message: "Currencies do not match",
    });
  }
};

type TransactionServiceDb = DbWithModels<
  | "Transaction"
  | "TransactionSchedule"
  | "TransactionEntry"
  | "SheetMemberships"
  | "User"
> &
  Pick<PrismaClientType, "transaction">;

const withEntries = (transactions: OrmModels["Transaction"]) =>
  transactions.include("transactionEntries", (e) =>
    e.include("user").orderBy((entry) => entry.id.asc()),
  );

export class TransactionService {
  private prismaClient: TransactionServiceDb;
  private notificationDispatchWorker: INotificationDispatchWorker;
  private transactionDraftService: Pick<TransactionDraftService, "deleteDraft">;

  constructor(
    prismaClient: TransactionServiceDb,
    notificationDispatchWorker: INotificationDispatchWorker,
    transactionDraftService: Pick<TransactionDraftService, "deleteDraft">,
  ) {
    this.prismaClient = prismaClient;
    this.notificationDispatchWorker = notificationDispatchWorker;
    this.transactionDraftService = transactionDraftService;
  }

  /**
   * Deleting the draft in the same transaction as the create ensures that a
   * draft can only be turned into a transaction once
   */
  private async deleteDraftIfPresent(
    user: User,
    draftId: string | undefined,
    txClient: TransactionClient,
  ) {
    if (draftId) {
      await this.transactionDraftService.deleteDraft(user, draftId, txClient);
    }
  }

  async getAllUserTransactions(
    user: User,
    {
      from,
      to,
    }: {
      from: Temporal.Instant;
      to: Temporal.Instant;
    },
  ) {
    const data = await this.prismaClient.orm.public.Transaction.where((t) =>
      t.sheet.some((s) => s.participants.some({ participantId: user.id })),
    )
      .where((t) => t.spentAt.gte(from))
      .where((t) => t.spentAt.lte(to))
      .with(withEntries)
      .include("sheet")
      .orderBy((t) => t.spentAt.desc())
      .all();

    return data.map(({ amount: _amount, scale: _scale, ...transaction }) => ({
      ...transaction,
      money: sumTransactions(
        transaction.sheet.currencyCode,
        transaction.transactionEntries.filter(({ amount, userId }) => {
          switch (transaction.type) {
            case "EXPENSE":
              return amount < 0 && userId === user.id;
            case "INCOME":
              return amount > 0 && userId === user.id;
            case "TRANSFER":
            default:
              return false;
          }
        }),
      ),
    }));
  }

  async getFutureTransactions(user: User) {
    return this.prismaClient.orm.public.Transaction.where((t) =>
      t.sheet.some((s) => s.participants.some({ participantId: user.id })),
    )
      .where((t) => t.spentAt.gte(Temporal.Now.instant()))
      .aggregate((a) => ({ count: a.count(), last: a.max("spentAt") }));
  }

  async getPersonalSheetTransactions({
    personalSheet,
    limit,
  }: {
    personalSheet: Sheet;
    limit?: number | undefined;
  }) {
    return this.getTransactions({ sheetId: personalSheet.id, limit });
  }

  async getGroupSheetTransaction({
    groupSheet,
    limit,
  }: {
    groupSheet: Sheet;
    limit?: number | undefined;
  }) {
    const { transactions, total } = await this.getTransactions({
      sheetId: groupSheet.id,
      limit,
    });

    return {
      transactions,
      total,
    };
  }

  async getTransactionSchedules({ sheetId }: { sheetId: string }) {
    return this.prismaClient.orm.public.TransactionSchedule.where({ sheetId })
      .include("transactions")
      .orderBy((s) => s.nextOccurrenceAt.asc())
      .all();
  }

  private async getTransactions({
    sheetId,
    limit,
  }: {
    sheetId: string;
    limit?: number | undefined;
  }) {
    const base = this.prismaClient.orm.public.Transaction.where({ sheetId })
      .with(withEntries)
      .orderBy((t) => t.spentAt.desc());

    const transactions = await (limit != null ? base.limit(limit) : base).all();
    const totalResult = await this.prismaClient.orm.public.Transaction.where({
      sheetId,
    }).aggregate((a) => ({ count: a.count() }));

    return {
      transactions,
      total: totalResult.count,
    };
  }

  async createPersonalSheetTransaction(
    user: User,
    input: Omit<CreatePersonalSheetTransactionInput, "personalSheetId">,
    personalSheet: Sheet,
  ) {
    verifyCurrencies(personalSheet.currencyCode, input.money.currencyCode);
    verifyAmountIsAbsolute(input.money);
    verifyOriginalMoney(personalSheet.currencyCode, input.originalMoney);

    return this.prismaClient.transaction(async (txClient) => {
      await this.deleteDraftIfPresent(user, input.draftId, txClient);

      return txClient.orm.public.Transaction.with(withEntries).create({
        ...mapInputToCreatePersonalTransaction(input, personalSheet),
        transactionEntries: (entries) =>
          entries.create([
            mapInputToCreatePersonalTransactionEntry(input, user),
          ]),
      });
    });
  }

  async updatePersonalSheetTransaction(
    user: User,
    input: Omit<UpdatePersonalSheetTransactionInput, "personalSheetId">,
    personalSheet: Sheet,
  ) {
    verifyCurrencies(personalSheet.currencyCode, input.money.currencyCode);
    verifyAmountIsAbsolute(input.money);
    verifyOriginalMoney(personalSheet.currencyCode, input.originalMoney);

    return this.prismaClient.transaction(async (txClient) => {
      const deletedTransaction = await txClient.orm.public.Transaction.where({
        id: input.id,
        sheetId: personalSheet.id,
      }).deleteFirst();

      if (deletedTransaction === null) {
        throw new TransactionServiceError({
          code: "NOT_FOUND",
          message: "Transaction not found",
        });
      }

      return txClient.orm.public.Transaction.with(withEntries).create({
        ...mapInputToCreatePersonalTransaction(
          input,
          personalSheet,
          deletedTransaction.id,
        ),
        createdAt: deletedTransaction.createdAt,
        transactionEntries: (entries) =>
          entries.create([
            mapInputToCreatePersonalTransactionEntry(input, user),
          ]),
      });
    });
  }

  async createPersonalSheetTransactionSchedule(
    input: Omit<CreatePersonalSheetTransactionScheduleInput, "personalSheetId">,
    personalSheet: Sheet,
  ) {
    verifyCurrencies(personalSheet.currencyCode, input.money.currencyCode);
    verifyAmountIsAbsolute(input.money);

    return this.prismaClient.orm.public.TransactionSchedule.create(
      mapInputToCreatePersonalTransactionSchedule(input, personalSheet),
    );
  }

  async batchCreatePersonalSheetTransactions(
    user: User,
    input: Omit<CreatePersonalSheetTransactionInput, "personalSheetId">[],
    personalSheet: Sheet,
  ) {
    verifyCurrencies(
      personalSheet.currencyCode,
      ...input.map((txn) => txn.money.currencyCode),
    );

    input.forEach((txn) => {
      verifyAmountIsAbsolute(txn.money);
      verifyOriginalMoney(personalSheet.currencyCode, txn.originalMoney);
    });

    const inputWithIds = input.map((item) => ({ id: generateId(), item }));

    await this.prismaClient.transaction(async (txClient) => {
      for (
        let start = 0;
        start < inputWithIds.length;
        start += ROWS_PER_INSERT
      ) {
        const batch = inputWithIds.slice(start, start + ROWS_PER_INSERT);

        // oxlint-disable-next-line no-await-in-loop -- one connection, so inserts are sequential
        await txClient.orm.public.Transaction.createAll(
          batch.map(({ id, item }) =>
            mapInputToCreatePersonalTransaction(item, personalSheet, id),
          ),
        );

        // oxlint-disable-next-line no-await-in-loop -- one connection, so inserts are sequential
        await txClient.orm.public.TransactionEntry.createAll(
          batch.map(({ id, item }) => ({
            ...mapInputToCreatePersonalTransactionEntry(item, user),
            transactionId: id,
          })),
        );
      }
    });

    return undefined;
  }

  async createGroupSheetTransaction(
    user: User,
    input: Omit<CreateGroupSheetTransactionInput, "groupSheetId">,
    groupSheet: Sheet,
  ) {
    const transaction = await this.prismaClient.transaction(async (txClient) =>
      this.insertGroupSheetTransaction(txClient, user, input, groupSheet),
    );

    await this.sendGroupSheetTransactionNotifications(
      user,
      transaction,
      input.type,
      groupSheet,
      "created",
    );

    return transaction;
  }

  private async insertGroupSheetTransaction(
    txClient: TransactionClient,
    user: User,
    input: Omit<CreateGroupSheetTransactionInput, "groupSheetId">,
    groupSheet: Sheet,
    existingTransactionId: string | null = null,
  ) {
    const transactionId = existingTransactionId ?? generateId();

    verifyCurrencies(
      groupSheet.currencyCode,
      input.money.currencyCode,
      ...input.splits.map(({ share }) => share.currencyCode),
    );

    verifyAmountIsAbsolute(input.money);
    verifyOriginalMoney(groupSheet.currencyCode, input.originalMoney);

    const splitTotal = sumMoney(
      input.splits.map(({ share }) => share),
      groupSheet.currencyCode,
    );

    if (!equalMoney(input.money, splitTotal)) {
      throw new TransactionServiceError({
        code: "BAD_REQUEST",
        message: "Invalid splits",
      });
    }

    await this.deleteDraftIfPresent(user, input.draftId, txClient);

    const entries = input.splits
      .filter(({ share }) => share.amount !== 0)
      .flatMap(
        (
          split,
        ): [
          TransactionEntryCreateWithoutTransactionInput,
          TransactionEntryCreateWithoutTransactionInput,
        ] => [
          {
            id: generateId(),
            userId: input.paidOrReceivedById,
            amount:
              input.type === "EXPENSE"
                ? split.share.amount
                : -split.share.amount,
            scale: split.share.scale,
          },
          {
            id: generateId(),
            userId: split.participantId,
            amount:
              input.type === "EXPENSE"
                ? -split.share.amount
                : split.share.amount,
            scale: split.share.scale,
          },
        ],
      );

    return txClient.orm.public.Transaction.with(withEntries).create({
      id: transactionId,
      sheetId: groupSheet.id,
      amount: input.money.amount,
      scale: input.money.scale,
      ...(input.originalMoney
        ? {
            originalAmount: input.originalMoney.amount,
            originalScale: input.originalMoney.scale,
            originalCurrencyCode: input.originalMoney.currencyCode,
          }
        : {}),
      type: input.type,
      category: input.category,
      description: input.description,
      spentAt: input.spentAt.toInstant(),
      // Prisma rejects an empty nested create
      ...(entries.length > 0
        ? { transactionEntries: (e) => e.create(entries) }
        : {}),
    });
  }

  /**
   * Only called once the transaction is committed, so a failure must not fail
   * the request: the client would retry and create a duplicate
   */
  private async trySendNotifications(
    messagesByUserId: Record<string, NotificationPayload>,
  ) {
    try {
      await this.notificationDispatchWorker.sendNotifications(messagesByUserId);
    } catch (error) {
      console.error("Error sending transaction notifications", error);
    }
  }

  private async sendGroupSheetTransactionNotifications(
    user: User,
    transaction: Awaited<
      ReturnType<TransactionService["insertGroupSheetTransaction"]>
    >,
    type: CreateGroupSheetTransactionInput["type"],
    groupSheet: Sheet,
    action: "created" | "updated",
  ) {
    const balances = calculateBalances(
      groupSheet,
      transaction.type,
      transaction.transactionEntries,
    );

    await this.trySendNotifications(
      Object.fromEntries(
        balances
          .filter(({ id }) => id !== user.id)
          .map(({ id, balance }): [string, NotificationPayload] => [
            id,
            transactionToNotificationPayload(
              { ...transaction, type },
              groupSheet,
              balance.share,
              action,
            ),
          ]),
      ),
    );
  }

  async replaceGroupSheetTransaction(
    user: User,
    input: Omit<ReplaceGroupSheetTransactionInput, "groupSheetId">,
    groupSheet: Sheet,
  ) {
    const transaction = await this.prismaClient.transaction(
      async (txClient) => {
        await this.deleteTransaction(input.transactionId, groupSheet, txClient);

        return this.insertGroupSheetTransaction(
          txClient,
          user,
          input,
          groupSheet,
          input.transactionId,
        );
      },
    );

    await this.sendGroupSheetTransactionNotifications(
      user,
      transaction,
      input.type,
      groupSheet,
      "updated",
    );

    return transaction;
  }

  async createSettlement(
    user: User,
    input: Omit<CreateGroupSheetSettlementInput, "groupSheetId">,
    groupSheet: GroupSheetWithParticipants,
  ) {
    verifyCurrencies(groupSheet.currencyCode, input.money.currencyCode);
    verifyAmountIsAbsolute(input.money);

    const transaction = await this.prismaClient.orm.public.Transaction.create({
      id: generateId(),
      sheetId: groupSheet.id,
      amount: input.money.amount,
      scale: input.money.scale,
      type: TransactionType.TRANSFER,
      category: "transfer",
      description: "",
      spentAt: Temporal.Now.instant(),
      transactionEntries: (entries) =>
        entries.create([
          {
            id: generateId(),
            userId: input.fromId,
            amount: input.money.amount,
            scale: input.money.scale,
          },
          {
            id: generateId(),
            userId: input.toId,
            amount: -input.money.amount,
            scale: input.money.scale,
          },
        ]),
    });

    const messages: Record<string, NotificationPayload> = {};
    for (const [id, direction] of [
      [input.fromId, "sent"],
      [input.toId, "received"],
    ] as const) {
      if (id !== user.id && groupSheet.participants.some((p) => p.id === id)) {
        messages[id] = transferToNotificationPayload(
          { ...transaction, type: "TRANSFER" },
          groupSheet,
          direction,
        );
      }
    }

    await this.trySendNotifications(messages);

    return transaction;
  }

  async getTransaction(id: string, sheet: Sheet) {
    return this.prismaClient.orm.public.Transaction.where({
      id,
      sheetId: sheet.id,
    })
      .with(withEntries)
      .include("sheet")
      .first();
  }

  async deleteTransaction(
    id: string,
    groupSheet: Sheet,
    prismaClient: DbWithModels<"Transaction"> = this.prismaClient,
  ) {
    const deleted = await prismaClient.orm.public.Transaction.where({
      id,
      sheetId: groupSheet.id,
    }).deleteFirst();

    if (deleted === null) {
      throw new TransactionServiceError({
        code: "NOT_FOUND",
        message: "Transaction not found",
      });
    }
  }

  async deleteTransactionSchedule(id: string, groupSheet: Sheet) {
    const deleted =
      await this.prismaClient.orm.public.TransactionSchedule.where({
        id,
        sheetId: groupSheet.id,
      }).deleteFirst();

    if (deleted === null) {
      throw new TransactionServiceError({
        code: "NOT_FOUND",
        message: "Transaction schedule not found",
      });
    }
  }

  /**
   * Values with different scales can't easily be summed up on the db side, so
   * the db sums per scale (in most cases just one) and the rest is added up here
   */
  private async getBalancesByUserId({ id: sheetId, currencyCode }: Sheet) {
    const sums = await this.prismaClient.orm.public.TransactionEntry.where(
      (e) => e.transaction.some({ sheetId }),
    )
      .groupBy("userId", "scale")
      .aggregate((a) => ({ sum: a.sum("amount") }));

    const balances: Record<string, Money> = {};
    for (const { userId, scale, sum } of sums) {
      balances[userId] = addMoney(balances[userId] ?? zeroMoney(currencyCode), {
        amount: sum ?? 0,
        scale,
        currencyCode,
      });
    }
    return balances;
  }

  /**
   * Includes people who left or were removed, for as long as their balance isn't
   * settled. This can also happen after they leave, if an old transaction changes.
   */
  private async getBalanceParticipants(groupSheet: Sheet) {
    const [balances, memberships] = await Promise.all([
      this.getBalancesByUserId(groupSheet),
      // TODO: access via sheetService
      this.prismaClient.orm.public.SheetMemberships.where({
        sheetId: groupSheet.id,
      })
        .include("participant")
        .all(),
    ]);

    const members = memberships.map(({ participant }) => participant);
    const memberIds = new Set(members.map(({ id }) => id));
    const formerMemberIds = Object.entries(balances)
      .filter(([id, { amount }]) => amount !== 0 && !memberIds.has(id))
      .map(([id]) => id);

    const formerMembers =
      formerMemberIds.length > 0
        ? await this.prismaClient.orm.public.User.where((u) =>
            u.id.in(formerMemberIds),
          ).all()
        : [];

    return [...members, ...formerMembers].map(({ id, name }) => ({
      id,
      name,
      hasLeft: !memberIds.has(id),
      balance: balances[id] ?? zeroMoney(groupSheet.currencyCode),
    }));
  }

  async getParticipantSummaries(
    groupSheet: Sheet,
  ): Promise<TransactionSummaryResponse> {
    const participants = await this.getBalanceParticipants(groupSheet);

    return participants.map(({ balance, ...participant }) => ({
      ...participant,
      // we negate this because the transaction amounts are stored flipped so that expenses
      // are stored negative and the owed payer balance is positive. to calculate who owes
      // (has a negative balance) or vice versa, it needs to be flipped back.
      balance: negateMoney(balance),
    }));
  }

  async simplifyBalances(
    groupSheet: Sheet,
  ): Promise<BalanceSimplificationResponse> {
    const participants = await this.getBalanceParticipants(groupSheet);
    const participantById = Object.fromEntries(
      participants.map((participant) => [participant.id, participant]),
    );

    return simplifyBalances(
      groupSheet.currencyCode,
      Object.fromEntries(participants.map(({ id, balance }) => [id, balance])),
    ).map(({ from, to, money }) => ({
      // oxlint-disable-next-line typescript/no-non-null-assertion
      from: participantById[from]!,
      // oxlint-disable-next-line typescript/no-non-null-assertion
      to: participantById[to]!,
      money,
    }));
  }

  async getParticipantBalance(groupSheet: Sheet, userId: string) {
    const balances = await this.getBalancesByUserId(groupSheet);

    return balances[userId] ?? zeroMoney(groupSheet.currencyCode);
  }

  async getCategories(user: User) {
    const data = await this.prismaClient.orm.public.Transaction.where((t) =>
      t.sheet.some((s) => s.participants.some({ participantId: user.id })),
    )
      .select("category")
      .distinct("category")
      .all();

    return data.map(({ category }) => category);
  }
}
