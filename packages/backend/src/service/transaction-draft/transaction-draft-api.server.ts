import { z } from "zod";

import {
  type CreateAppleWalletDraftInput,
  type DeleteTransactionDraftInput,
  ZTransactionDraft,
} from "@nihalgonsalves/expenses-shared/types/transaction-draft";

import type { ContextObj } from "../../context.ts";
import type { TransactionDraft } from "../../prisma-types.ts";

import { toDraftMoney } from "./draft-mappers.ts";

type AuthenticatedContext = Pick<ContextObj, "transactionDraftService"> & {
  user: NonNullable<ContextObj["user"]>;
};

const mapDraft = ({
  amount,
  scale,
  currencyCode,
  rawInput,
  ...draft
}: TransactionDraft) =>
  z.encode(ZTransactionDraft, {
    ...draft,
    money: toDraftMoney({ amount, scale, currencyCode }),
    // Prisma's JSON type is readonly, Zod's isn't
    rawInput: ZTransactionDraft.shape.rawInput.parse(rawInput),
  });

export const createAppleWalletDraft = async (
  ctx: AuthenticatedContext,
  input: CreateAppleWalletDraftInput,
) =>
  mapDraft(
    await ctx.transactionDraftService.createFromAppleWallet(
      ctx.user,
      input,
      Temporal.Now.instant(),
    ),
  );

export const getTransactionDrafts = async (ctx: AuthenticatedContext) =>
  (await ctx.transactionDraftService.getDrafts(ctx.user)).map(mapDraft);

export const deleteTransactionDraft = async (
  ctx: AuthenticatedContext,
  input: DeleteTransactionDraftInput,
) => {
  await ctx.transactionDraftService.deleteDraft(ctx.user, input.id);
};
