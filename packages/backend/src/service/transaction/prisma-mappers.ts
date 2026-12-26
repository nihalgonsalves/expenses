import type { Sheet } from "@nihalgonsalves/expenses-shared/types/sheet";
import type {
  CreatePersonalSheetTransactionInput,
  CreatePersonalSheetTransactionScheduleInput,
} from "@nihalgonsalves/expenses-shared/types/transaction";
import type { User } from "@nihalgonsalves/expenses-shared/types/user";

import type {
  TransactionEntryCreateInput,
  TransactionScheduleCreateInput,
  TransactionCreateInput,
} from "../../prisma-types.ts";
import { generateId } from "../../utils/nanoid.ts";

const mapOriginalMoney = (
  input: Pick<CreatePersonalSheetTransactionInput, "originalMoney" | "type">,
) => {
  if (!input.originalMoney) return {};

  return {
    originalAmount:
      input.type === "EXPENSE"
        ? -input.originalMoney.amount
        : input.originalMoney.amount,
    originalScale: input.originalMoney.scale,
    originalCurrencyCode: input.originalMoney.currencyCode,
  };
};

export const mapInputToCreatePersonalTransaction = (
  input: Omit<
    CreatePersonalSheetTransactionInput,
    "personalSheetId" | "spentAt"
  > & {
    spentAt: string | Temporal.ZonedDateTime;
  },
  personalSheet: Sheet,
  id = generateId(),
): TransactionCreateInput => ({
  id,
  sheetId: personalSheet.id,
  amount: input.type === "EXPENSE" ? -input.money.amount : input.money.amount,
  scale: input.money.scale,
  type: input.type,
  category: input.category,
  description: input.description,
  spentAt: new Date(
    Temporal.ZonedDateTime.from(input.spentAt).toInstant().epochMilliseconds,
  ),
  ...mapOriginalMoney(input),
});

export const mapInputToCreatePersonalTransactionSchedule = (
  input: Omit<CreatePersonalSheetTransactionScheduleInput, "personalSheetId">,
  personalSheet: Sheet,
): TransactionScheduleCreateInput => {
  const firstOccurrenceAt = Temporal.ZonedDateTime.from(
    input.firstOccurrenceAt,
  );

  return {
    id: generateId(),
    sheetId: personalSheet.id,
    amount: input.type === "EXPENSE" ? -input.money.amount : input.money.amount,
    scale: input.money.scale,
    type: input.type,
    category: input.category,
    description: input.description,
    rruleFreq: input.recurrenceRule.freq,
    nextOccurrenceTzId: firstOccurrenceAt.timeZoneId,
    nextOccurrenceAt: new Date(firstOccurrenceAt.toInstant().epochMilliseconds),
  };
};

export const mapInputToCreatePersonalTransactionEntry = (
  input: Omit<CreatePersonalSheetTransactionInput, "personalSheetId">,
  user: User,
): Omit<TransactionEntryCreateInput, "transactionId"> => ({
  id: generateId(),
  userId: user.id,
  amount: input.type === "EXPENSE" ? -input.money.amount : input.money.amount,
  scale: input.money.scale,
});
