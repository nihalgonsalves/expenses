import { exec } from "child_process";
import { promisify } from "util";

import { Pool } from "pg";
import { beforeEach, inject } from "vitest";

import { createPrisma } from "../src/create-prisma.ts";

const ensureDatabaseExists = async (databaseName: string) => {
  const adminUri = new URL(inject("postgresConnectionUri"));
  adminUri.pathname = "/postgres";
  const adminPool = new Pool({ connectionString: adminUri.toString() });
  const existing = await adminPool.query<{ exists: boolean }>(
    "SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname = $1) AS exists",
    [databaseName],
  );
  if (!existing.rows[0]?.exists) {
    await adminPool.query(`CREATE DATABASE "${databaseName}"`);
  }
  await adminPool.end();
};

export const getPrisma = async () => {
  const postgresConnectionUri = new URL(inject("postgresConnectionUri"));
  const databaseName = `expenses-${process.env["VITEST_WORKER_ID"]}`;
  postgresConnectionUri.pathname = `/${databaseName}`;

  await ensureDatabaseExists(databaseName);

  await promisify(exec)(`pnpm prisma db update --no-advance-ref`, {
    cwd: new URL("../", import.meta.url),
    env: {
      ...process.env,
      DATABASE_URL: postgresConnectionUri.toString(),
    },
  });

  const prisma = createPrisma(postgresConnectionUri.toString());
  const pool = new Pool({ connectionString: postgresConnectionUri.toString() });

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
