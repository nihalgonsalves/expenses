import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";

import { config } from "./config.ts";
import type { Contract } from "./prisma/contract.d.ts";
import contractJson from "./prisma/contract.json" with { type: "json" };

export const contract = contractFromJson<Contract>(contractJson);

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
