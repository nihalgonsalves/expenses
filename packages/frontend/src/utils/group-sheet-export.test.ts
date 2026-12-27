import { describe, expect, it } from "vitest";

import type { GroupSheetTransactionListItem } from "@nihalgonsalves/expenses-shared/types/transaction";

import { getGroupSheetExport } from "./group-sheet-export";

const eur = (amount: number) => ({ amount, scale: 2, currencyCode: "EUR" });

const transaction = (
  participants: { id: string; name: string; share: number }[],
): GroupSheetTransactionListItem => ({
  id: "t1",
  type: "EXPENSE",
  category: "food",
  description: "Lunch",
  spentAt: "2026-01-01T00:00:00Z",
  money: eur(10_00),
  participants: participants.map(({ id, name, share }) => ({
    id,
    name,
    type: "participant",
    balance: { share: eur(share), actual: eur(0) },
  })),
});

describe("getGroupSheetExport", () => {
  it.each([
    [
      "the same first name",
      ["Ana Silva", "Ana Costa"],
      { ana_silva_share: "-1.00", ana_costa_share: "-2.00" },
    ],
    [
      "the same full name",
      ["Ana", "Ana", "Ana 2"],
      { ana_share: "-1.00", ana_2_share: "-2.00", ana_2_2_share: "-3.00" },
    ],
  ])("keeps participants with %s apart", (_case, names, shares) => {
    const participants = names.map((name, i) => ({ id: `${i}`, name }));
    const { columns, rows } = getGroupSheetExport(participants, [
      transaction(
        participants.map((p, i) => ({ ...p, share: -(i + 1) * 100 })),
      ),
    ]);

    expect(columns.filter((c) => c.endsWith("_share"))).toStrictEqual(
      Object.keys(shares),
    );
    expect(rows[0]).toMatchObject(shares);
  });

  it("includes participants who have left the group", () => {
    const { columns, rows } = getGroupSheetExport(
      [{ id: "1", name: "Ana" }],
      [transaction([{ id: "2", name: "Ben", share: -5_00 }])],
    );

    expect(columns).toContain("ana_share");
    expect(columns).toContain("ben_share");
    expect(rows[0]).toMatchObject({ ben_share: "-5.00" });
  });
});
