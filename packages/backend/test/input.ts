import { faker } from "@faker-js/faker";

import type { z } from "zod";

import type {
  ZCreatePersonalSheetTransactionInput,
  ZCreateGroupSheetTransactionInput,
  ZCreatePersonalSheetTransactionScheduleInput,
} from "@nihalgonsalves/expenses-shared/types/transaction";

export const createPersonalSheetTransactionInput = (
  personalSheetId: string,
  currencyCode: string,
  type: "EXPENSE" | "INCOME",
  amount = 100_00,
): z.input<typeof ZCreatePersonalSheetTransactionInput> => ({
  personalSheetId,
  type,
  description: `test personal ${type.toLowerCase()}`,
  category: "other",
  money: { amount, scale: 2, currencyCode },
  spentAt: Temporal.Now.zonedDateTimeISO().toString(),
});

export const createPersonalSheetTransactionScheduleInput = (
  personalSheetId: string,
  currencyCode: string,
  type: "EXPENSE" | "INCOME",
  amount = 100_00,
  firstOccurrenceAt = Temporal.Now.zonedDateTimeISO(faker.location.timeZone()),
): z.input<typeof ZCreatePersonalSheetTransactionScheduleInput> => ({
  personalSheetId,
  type,
  description: `test personal ${type.toLowerCase()}`,
  category: "other",
  money: { amount, scale: 2, currencyCode },
  firstOccurrenceAt: firstOccurrenceAt.toString(),
  recurrenceRule: {
    freq: "MONTHLY",
  },
});

export const createGroupSheetTransactionInput = (
  type: "EXPENSE" | "INCOME",
  groupSheetId: string,
  currencyCode: string,
  paidOrReceivedById: string,
  otherId: string,
  amount = 100_00,
  split1 = 25_00,
  split2 = 75_00,
): z.input<typeof ZCreateGroupSheetTransactionInput> => ({
  type,
  groupSheetId,
  description: `test group ${type.toLowerCase()}`,
  category: "other",
  money: { amount, scale: 2, currencyCode },
  paidOrReceivedById,
  spentAt: Temporal.Now.zonedDateTimeISO().toString(),
  // a participant can only have a single split
  splits:
    paidOrReceivedById === otherId
      ? [
          {
            participantId: paidOrReceivedById,
            share: { amount: split1 + split2, scale: 2, currencyCode },
          },
        ]
      : [
          {
            participantId: paidOrReceivedById,
            share: { amount: split1, scale: 2, currencyCode },
          },
          {
            participantId: otherId,
            share: { amount: split2, scale: 2, currencyCode },
          },
        ],
});
