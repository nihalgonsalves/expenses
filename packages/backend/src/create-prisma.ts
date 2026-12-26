import postgres from "@prisma/orm-postgres/runtime";

import { config } from "./config.ts";
import { contract } from "./contract.ts";

export const createPrisma = (connectionString = config.DATABASE_URL) =>
  postgres({
    contract,
    url: connectionString,
  });

export type PrismaClientType = ReturnType<typeof createPrisma>;

export type OrmModels = PrismaClientType["orm"]["public"];

export type DbWithModels<Models extends keyof OrmModels> = {
  orm: { public: Pick<OrmModels, Models> };
};
