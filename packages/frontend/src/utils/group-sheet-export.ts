import type { Money } from "@nihalgonsalves/expenses-shared/money";
import type { GroupSheetTransactionListItem } from "@nihalgonsalves/expenses-shared/types/transaction";

import { moneyToString } from "./money";

type Participant = { id: string; name: string };

const nonZeroMoneyToString = (money: Money) =>
  money.amount === 0 ? "" : moneyToString(money);

/** The full name in snake case, numbered if several participants share it */
const getLabelsById = (participants: Participant[]) => {
  const labelsById = new Map<string, string>();
  const usedLabels = new Set<string>();

  for (const { id, name } of participants) {
    if (labelsById.has(id)) continue;

    const baseLabel = name.toLowerCase().replaceAll(/\s+/g, "_");

    let label = baseLabel;
    for (let i = 2; usedLabels.has(label); i++) label = `${baseLabel}_${i}`;

    usedLabels.add(label);
    labelsById.set(id, label);
  }

  return labelsById;
};

export const getGroupSheetExport = (
  currentParticipants: Participant[],
  transactions: GroupSheetTransactionListItem[],
) => {
  // Transactions can also include participants who have left the group
  const labelsById = getLabelsById([
    ...currentParticipants,
    ...transactions.flatMap(({ participants }) => participants),
  ]);

  return {
    columns: [
      "id",
      "type",
      "category",
      "description",
      "spent_at",
      "currency_code",
      "amount",
      ...[...labelsById.values()].flatMap((label) => [
        `${label}_share`,
        `${label}_paid_or_received`,
      ]),
    ],
    rows: transactions.map((transaction) => ({
      id: transaction.id,
      type: transaction.type,
      category: transaction.category,
      description: transaction.description,
      spent_at: transaction.spentAt,
      currency_code: transaction.money.currencyCode,
      amount: moneyToString(transaction.money),
      ...Object.fromEntries(
        transaction.participants.flatMap(({ id, balance }) => {
          const label = labelsById.get(id);

          return [
            [`${label}_share`, nonZeroMoneyToString(balance.share)],
            [`${label}_paid_or_received`, nonZeroMoneyToString(balance.actual)],
          ];
        }),
      ),
    })),
  };
};
