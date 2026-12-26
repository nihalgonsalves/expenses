import { z } from "zod";

import { ZInstant } from "../temporal.ts";

const ZShortcutText = z.string().trim().max(256);

// Fields from the Shortcuts "Wallet" automation trigger,
// sent as a JSON body from "Get Contents of URL"
export const ZCreateAppleWalletDraftInput = z.strictObject({
  /** formatted text, e.g. "12,34 €" */
  amount: z.union([ZShortcutText.min(1), z.number().transform(String)]),
  merchant: ZShortcutText.optional(),
  transaction: ZShortcutText.optional(),
  card: ZShortcutText.optional(),
  name: ZShortcutText.optional(),
});

export type CreateAppleWalletDraftInput = z.output<
  typeof ZCreateAppleWalletDraftInput
>;

export const ZTransactionDraft = z.object({
  id: z.string(),
  source: z.enum(["APPLE_WALLET"]),
  description: z.string().nullable(),
  money: z
    .object({
      amount: z.number().int(),
      scale: z.number().int().nonnegative(),
      currencyCode: z.string().nullable(),
    })
    .nullable(),
  spentAt: ZInstant,
  rawInput: z.json(),
});

/** for the frontend, which keeps dates as strings */
export type TransactionDraft = z.input<typeof ZTransactionDraft>;

export const ZDeleteTransactionDraftInput = z.object({
  id: z.string().min(1),
});

export type DeleteTransactionDraftInput = z.infer<
  typeof ZDeleteTransactionDraftInput
>;
