// @vitest-environment happy-dom

import { describe, it, expect } from "vitest";

import { formatDraftMoney, moneyToString } from "./money";

describe("formatDraftMoney", () => {
  it("formats with the currency if it is supported", () => {
    expect(
      formatDraftMoney({ amount: 1234, scale: 2, currencyCode: "EUR" }),
    ).toMatch(/12[.,]34/);
    expect(
      formatDraftMoney({ amount: 1234, scale: 2, currencyCode: "EUR" }),
    ).toContain("€");
  });

  it("falls back to the plain amount without a currency", () => {
    expect(
      formatDraftMoney({ amount: 1234, scale: 2, currencyCode: null }),
    ).toBe("12.34");
  });

  it("appends an unsupported currency code", () => {
    expect(
      formatDraftMoney({ amount: 1250, scale: 2, currencyCode: "XYZ" }),
    ).toBe("12.50 XYZ");
  });
});

describe("moneyToString", () => {
  it.each([
    { amount: 1005, scale: 2, expected: "10.05" },
    { amount: 1050, scale: 2, expected: "10.50" },
    { amount: 1000, scale: 2, expected: "10.00" },
    { amount: 5, scale: 2, expected: "0.05" },
    { amount: -5, scale: 2, expected: "-0.05" },
    { amount: -1005, scale: 2, expected: "-10.05" },
    { amount: 0, scale: 2, expected: "0.00" },
    { amount: 1000, scale: 0, expected: "1000" },
    { amount: 1005, scale: 3, expected: "1.005" },
    { amount: 2_147_483_647, scale: 4, expected: "214748.3647" },
  ])(
    "formats $amount with scale $scale as $expected",
    ({ amount, scale, expected }) => {
      expect(moneyToString({ amount, scale })).toBe(expected);
    },
  );
});
