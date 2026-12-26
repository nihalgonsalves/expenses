import { param } from "@prisma/orm-postgres/runtime";

// `param` accepts list codecs, but its inline type only declares `codecId`
const textArrayCodec = {
  codecId: "pg/text@1",
  many: { elementNullable: false },
} as const;

export const textArrayParam = (values: string[]) =>
  param(values, textArrayCodec);
