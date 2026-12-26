import { describe, expect, it } from "vitest";

import {
  CURRENCY_CODES,
  getCurrency,
  MAX_AMOUNT,
  MAX_SCALE,
  ZCurrencyCode,
  ZMoney,
  ZMoneyInput,
} from "../money.ts";
import {
  toDescription,
  ZCategory,
  ZCategoryInput,
  ZDescription,
  ZName,
} from "../text.ts";

import {
  ZCreateGroupSheetTransactionInput,
  ZFirstOccurrenceAt,
} from "./transaction.ts";

const money = { amount: 1_00, scale: 2, currencyCode: "EUR" };

const isValid = (
  schema: { safeParse: (value: unknown) => { success: boolean } },
  value: unknown,
) => schema.safeParse(value).success;

describe("money", () => {
  it.each([
    ["EUR", true],
    // BGN is retired. If a dinero.js upgrade drops such a code, money.ts has to
    // define it itself, or existing sheets that use it become unreadable
    ["BGN", true],
    ["ZZZ", false],
  ])("currency %s => %s", (code, expected) => {
    expect(isValid(ZCurrencyCode, code)).toBe(expected);
  });

  it("allows the scale of every currency", () => {
    expect(
      CURRENCY_CODES.filter((code) => getCurrency(code).exponent > MAX_SCALE),
    ).toEqual([]);
  });

  it("bounds amounts only for inputs", () => {
    for (const amount of [-1, MAX_AMOUNT + 1]) {
      expect(isValid(ZMoneyInput, { ...money, amount })).toBe(false);
      expect(isValid(ZMoney, { ...money, amount })).toBe(true);
    }
  });
});

describe("text", () => {
  it("rejects control characters", () => {
    expect(isValid(ZName, "a\nb")).toBe(false);
  });

  it("trims categories only for inputs", () => {
    expect(ZCategoryInput.parse("food ")).toBe("food");
    expect(ZCategory.parse("food ")).toBe("food ");
  });

  it("converts external text to a valid description", () => {
    expect(toDescription(" a\r\nb\tc ")).toBe("a b c");
    expect(isValid(ZDescription, toDescription("a\n".repeat(1000)))).toBe(true);
  });
});

describe("ZCreateGroupSheetTransactionInput", () => {
  it.each([
    ["accepts", "distinct participants", ["1", "2"], 0, true],
    ["rejects", "duplicate participants", ["1", "1"], 0, false],
    ["rejects", "negative shares", ["1", "2"], -1, false],
  ])("%s %s", (_verb, _case, participantIds, amount, expected) => {
    expect(
      isValid(ZCreateGroupSheetTransactionInput, {
        type: "EXPENSE",
        money,
        spentAt: "2026-01-01T00:00:00+00:00[UTC]",
        description: "",
        category: "other",
        groupSheetId: "1",
        paidOrReceivedById: "1",
        splits: participantIds.map((participantId) => ({
          participantId,
          share: { ...money, amount },
        })),
      }),
    ).toBe(expected);
  });
});

describe("ZFirstOccurrenceAt", () => {
  const now = Temporal.Now.zonedDateTimeISO("Europe/Berlin");

  it.each([
    ["in a year", now.add({ years: 1 }).toString(), true],
    ["11 months ago", now.subtract({ months: 11 }).toString(), true],
    ["13 months ago", now.subtract({ months: 13 }).toString(), false],
    ["without a timezone", now.toInstant().toString(), false],
  ])("%s", (_case, value, expected) => {
    expect(isValid(ZFirstOccurrenceAt, value)).toBe(expected);
  });
});
