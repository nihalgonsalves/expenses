import * as Currencies from "dinero.js/currencies";
import {
  type Dinero,
  add as dineroAdd,
  dinero,
  toSnapshot,
  equal,
  compare,
} from "dinero.js";
import { z } from "zod";

// hack: avoid ESM/CJS compat things such as `default` and `module.exports`
export const CURRENCY_CODES = Object.keys(Currencies).filter(
  (code) => code.length === 3,
);

export const ZCurrencyCode = z
  .string()
  .refine((code) => CURRENCY_CODES.includes(code), {
    error: "Currency must be a supported ISO 4217 code",
  });

// The highest exponent of any currency in dinero.js
export const MAX_SCALE = 4;

// Amounts are stored as a Postgres `integer`
export const MAX_AMOUNT = 2_147_483_647;

export const ZMoney = z.object({
  amount: z.number().int(),
  scale: z.number().int().nonnegative().max(MAX_SCALE),
  currencyCode: ZCurrencyCode,
});

export type Money = z.infer<typeof ZMoney>;

/**
 * A single amount entered by a user. `ZMoney` is also used for balances, which
 * can be negative, and are sums that can exceed `MAX_AMOUNT`.
 */
export const ZMoneyInput = ZMoney.extend({
  amount: z
    .number()
    .int()
    .nonnegative({ error: "Amount must be absolute" })
    .max(MAX_AMOUNT, { error: "Amount is too large" }),
});

export type Currency = { code: string; base: number; exponent: number };

export const getCurrency = (code: string): Currency =>
  // @ts-expect-error no good way to strongly type the Currencies * import
  // oxlint-disable-next-line import/namespace, typescript/no-unsafe-type-assertion
  Currencies[code] as Currency;

export const moneyToDinero = ({ amount, scale, currencyCode }: Money) =>
  dinero({
    amount,
    scale,
    currency: getCurrency(currencyCode),
  });

export const dineroToMoney = (money: Dinero<number>): Money => {
  const { amount, scale, currency } = toSnapshot(money);

  return { amount, scale, currencyCode: currency.code };
};

export const zeroMoney = (currencyCode: string): Money => ({
  amount: 0,
  scale: 0,
  currencyCode,
});

export const addMoney = (a: Money, b: Money): Money =>
  dineroToMoney(dineroAdd(moneyToDinero(a), moneyToDinero(b)));

export const sumMoneyOrUndefined = ([firstValue, ...otherValues]: Money[]) => {
  if (!firstValue) {
    return undefined;
  }
  return dineroToMoney(
    otherValues.reduce(
      (total, val) => dineroAdd(total, moneyToDinero(val)),
      moneyToDinero(firstValue),
    ),
  );
};

export const sumMoney = (values: Money[], currencyCode: string): Money =>
  sumMoneyOrUndefined(values) ?? zeroMoney(currencyCode);

export const equalMoney = (a: Money, b: Money) =>
  equal(moneyToDinero(a), moneyToDinero(b));

export const negateMoney = ({ amount, scale, currencyCode }: Money): Money => ({
  amount: amount === 0 ? amount : -amount,
  scale,
  currencyCode,
});

export const compareMoney = (a: Money, b: Money) =>
  compare(moneyToDinero(a), moneyToDinero(b));
