import type { Scalars } from "@prisma/orm-postgres/components/runtime";
import type { CreateInput } from "@prisma/orm-postgres/orm-client";
import postgresStatic from "@prisma/orm-postgres/static";

import { contract } from "./contract.ts";
import type { PrismaClientType } from "./create-prisma.ts";
import type { Contract, Models } from "./prisma/contract.d.ts";

export type User = Scalars<Models.public_User>;
export type Sheet = Scalars<Models.public_Sheet>;
export type Transaction = Scalars<Models.public_Transaction>;
export type TransactionEntry = Scalars<Models.public_TransactionEntry>;
export type TransactionSchedule = Scalars<Models.public_TransactionSchedule>;
export type TransactionDraft = Scalars<Models.public_TransactionDraft>;

const { nativeEnums } = postgresStatic({ contract });

export const TransactionType = nativeEnums.public.TransactionType.members;
export type TransactionType =
  (typeof TransactionType)[keyof typeof TransactionType];

export const SheetType = nativeEnums.public.SheetType.members;
export type SheetType = (typeof SheetType)[keyof typeof SheetType];

export const SheetParticipantRole =
  nativeEnums.public.SheetParticipantRole.members;
export type SheetParticipantRole =
  (typeof SheetParticipantRole)[keyof typeof SheetParticipantRole];

export const TransactionDraftSource =
  nativeEnums.public.TransactionDraftSource.members;
export type TransactionDraftSource =
  (typeof TransactionDraftSource)[keyof typeof TransactionDraftSource];

export type TransactionClient = Parameters<
  Parameters<PrismaClientType["transaction"]>[0]
>[0];

export type TransactionCreateInput = CreateInput<Contract, "Transaction">;
export type TransactionScheduleCreateInput = CreateInput<
  Contract,
  "TransactionSchedule"
>;
export type TransactionEntryCreateInput = CreateInput<
  Contract,
  "TransactionEntry"
>;
export type TransactionEntryCreateWithoutTransactionInput = Omit<
  CreateInput<Contract, "TransactionEntry">,
  "transaction" | "transactionId"
>;
