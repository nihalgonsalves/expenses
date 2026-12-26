import { z } from "zod";

import { ZMoney, ZMoneyInput } from "../money.ts";
import { ZCategory, ZCategoryInput, ZDescription } from "../text.ts";

import { ZParticipant, ZSheet, type SheetType } from "./sheet.ts";

export const MAX_BATCH_TRANSACTIONS = 10_000;
const MAX_SPLITS = 1000;

export const ZCreateSheetTransactionInput = z.object({
  type: z.enum(["EXPENSE", "INCOME"]),
  money: ZMoneyInput,
  originalMoney: ZMoneyInput.optional(),
  spentAt: z.string().min(1, { error: "Required" }),
  description: ZDescription,
  category: ZCategoryInput,
});

export type CreateSheetTransactionInput = z.infer<
  typeof ZCreateSheetTransactionInput
>;

export const ZCreatePersonalSheetTransactionInput =
  ZCreateSheetTransactionInput.extend({
    personalSheetId: z.string().min(1),
    /** deleted atomically when the transaction is created */
    draftId: z.string().min(1).optional(),
  });

export type CreatePersonalSheetTransactionInput = z.infer<
  typeof ZCreatePersonalSheetTransactionInput
>;

export const ZUpdatePersonalSheetTransactionInput =
  ZCreatePersonalSheetTransactionInput.omit({ draftId: true }).extend({
    id: z.string().min(1),
  });

export type UpdatePersonalSheetTransactionInput = z.infer<
  typeof ZUpdatePersonalSheetTransactionInput
>;

export const ZRecurrenceFrequency = z.enum(["WEEKLY", "MONTHLY"]);

export type RecurrenceFrequency = z.infer<typeof ZRecurrenceFrequency>;

export const ZRecurrenceRule = z.object({
  freq: ZRecurrenceFrequency,
});

export type RecurrenceRule = z.infer<typeof ZRecurrenceRule>;

export const ZFirstOccurrenceAt = z.string().refine(
  (value) => {
    try {
      return (
        Temporal.ZonedDateTime.compare(
          value,
          Temporal.Now.zonedDateTimeISO().subtract({ years: 1 }),
        ) >= 0
      );
    } catch {
      return false;
    }
  },
  { error: "The first occurrence can be at most one year in the past" },
);

// TODO: Support a source currency on schedules by converting each occurrence
// at its own date, with retry and failure handling in the schedule worker.
export const ZCreatePersonalSheetTransactionScheduleInput =
  ZCreatePersonalSheetTransactionInput.omit({
    spentAt: true,
    originalMoney: true,
    draftId: true,
  })
    .extend({
      firstOccurrenceAt: ZFirstOccurrenceAt,
      recurrenceRule: ZRecurrenceRule,
    })
    .strict();

export type CreatePersonalSheetTransactionScheduleInput = z.infer<
  typeof ZCreatePersonalSheetTransactionScheduleInput
>;

export const ZBatchCreatePersonalSheetTransactionInput = z.object({
  personalSheetId: z.string().min(1),
  transactions: z
    .array(ZCreateSheetTransactionInput)
    .max(MAX_BATCH_TRANSACTIONS),
});

export const ZCreateGroupSheetTransactionInput =
  ZCreateSheetTransactionInput.extend({
    paidOrReceivedById: z.string().min(1),
    groupSheetId: z.string().min(1),
    /** deleted atomically when the transaction is created */
    draftId: z.string().min(1).optional(),
    splits: z
      .array(
        z.object({
          participantId: z.string(),
          share: ZMoneyInput,
        }),
      )
      .max(MAX_SPLITS)
      .refine(
        (splits) =>
          new Set(splits.map(({ participantId }) => participantId)).size ===
          splits.length,
        { error: "Participants must be unique" },
      ),
  });

export type CreateGroupSheetTransactionInput = z.infer<
  typeof ZCreateGroupSheetTransactionInput
>;

export const ZReplaceGroupSheetTransactionInput =
  ZCreateGroupSheetTransactionInput.omit({ draftId: true }).extend({
    transactionId: z.string().min(1),
  });

export type ReplaceGroupSheetTransactionInput = z.infer<
  typeof ZReplaceGroupSheetTransactionInput
>;

export const ZCreateSheetTransactionResponse = z.object({
  id: z.string().min(1),
  description: ZDescription,
});

export const ZCreateGroupSheetSettlementInput = z.object({
  groupSheetId: z.string().min(1),
  fromId: z.string().min(1, { error: "Sender is required" }),
  toId: z.string().min(1, { error: "Recipient is required" }),
  money: ZMoneyInput,
});

export type CreateGroupSheetSettlementInput = z.infer<
  typeof ZCreateGroupSheetSettlementInput
>;

export const ZCreateGroupSheetSettlementResponse = z.object({
  id: z.string().min(1),
});

export const ZTransactionType = z.enum(["EXPENSE", "INCOME", "TRANSFER"]);

export type TransactionType = z.infer<typeof ZTransactionType>;

export const ZTransactionListItem = z.object({
  id: z.string().min(1),
  money: ZMoney,
  originalMoney: ZMoney.optional(),
  spentAt: z.string().min(1),
  description: ZDescription,
  category: ZCategory,
  type: ZTransactionType,
});

export type TransactionListItem = z.infer<typeof ZTransactionListItem>;

export const ZTransactionScheduleListItem = ZTransactionListItem.omit({
  spentAt: true,
  originalMoney: true,
}).extend({
  nextOccurrenceAt: z.string(),
  recurrenceRule: ZRecurrenceRule,
});

export type TransactionScheduleListItem = z.infer<
  typeof ZTransactionScheduleListItem
>;

export const ZGetPersonalSheetTransactionsResponse = z.object({
  transactions: z.array(ZTransactionListItem),
  total: z.number().nonnegative(),
});

export type GetPersonalSheetTransactionsResponse = z.infer<
  typeof ZGetPersonalSheetTransactionsResponse
>;

export const ZBalance = z.object({
  actual: ZMoney,
  share: ZMoney,
});

const ZTransactionParticipantType = z.enum([
  "participant",
  "transfer_from",
  "transfer_to",
]);

const ZGroupSheetParticipantItem = ZParticipant.extend({
  balance: ZBalance,
  type: ZTransactionParticipantType,
});

export type GroupSheetParticipantItem = z.infer<
  typeof ZGroupSheetParticipantItem
>;

const ZGroupSheetTransactionListItem = ZTransactionListItem.extend({
  participants: z.array(ZGroupSheetParticipantItem),
  yourBalance: ZBalance.optional(),
});

export type GroupSheetTransactionListItem = z.infer<
  typeof ZGroupSheetTransactionListItem
>;

export const ZGetGroupSheetTransactionsResponse = z.object({
  transactions: z.array(ZGroupSheetTransactionListItem),
  total: z.number().nonnegative(),
});

export const ZTransactionWithSheet = z.discriminatedUnion("sheetType", [
  ZTransactionListItem.extend({
    sheetType: z.literal("PERSONAL" satisfies SheetType),
    sheet: ZSheet,
  }),
  ZGroupSheetTransactionListItem.extend({
    sheetType: z.literal("GROUP" satisfies SheetType),
    sheet: ZSheet,
  }),
]);
export type TransactionWithSheet = z.infer<typeof ZTransactionWithSheet>;

export const ZGetAllUserTransactionsInput = z.object({
  fromTimestamp: z.iso.datetime(),
  toTimestamp: z.iso.datetime(),
});
export type GetAllUserTransactionsInput = z.infer<
  typeof ZGetAllUserTransactionsInput
>;

export const ZGetAllUserTransactionsResponse = z.array(ZTransactionWithSheet);

export type GetAllUserTransactionsResponse = z.infer<
  typeof ZGetAllUserTransactionsResponse
>;

const ZParticipantBalance = ZParticipant.extend({
  balance: ZMoney,
});

export const ZTransactionSummaryResponse = z.array(ZParticipantBalance);

export type TransactionSummaryResponse = z.infer<
  typeof ZTransactionSummaryResponse
>;

export const ZBalanceSimplificationResponse = z.array(
  z.object({
    from: ZParticipant,
    to: ZParticipant,
    money: ZMoney,
  }),
);

export type BalanceSimplificationResponse = z.infer<
  typeof ZBalanceSimplificationResponse
>;
