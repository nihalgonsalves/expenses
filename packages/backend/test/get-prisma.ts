import { Pool } from "pg";
import { beforeEach } from "vitest";

import { createPrisma } from "../src/create-prisma.ts";

import { testDatabaseUri } from "./test-database-uri.ts";

export const getPrisma = () => {
  const prisma = createPrisma(testDatabaseUri);
  const pool = new Pool({ connectionString: testDatabaseUri });

  beforeEach(async () => {
    const result = await pool.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname='public'",
    );

    const tables = result.rows
      .map(({ tablename }) => tablename)
      .filter((name) => name !== "_prisma_migrations")
      .map((name) => `"public"."${name}"`)
      .join(", ");

    if (tables.length > 0) {
      await pool.query(`TRUNCATE TABLE ${tables} CASCADE;`);
    }
  });

  return prisma;
};
