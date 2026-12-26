/* oxlint-disable import/no-default-export */
import { fileURLToPath } from "node:url";

import { createPostgresControlClient } from "@prisma/orm-postgres/control";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import type { TestProject } from "vitest/node";

import { contract } from "../src/contract.ts";
import { createBullMQPool, migrateBullMQ } from "../src/postgres.ts";

const initDatabase = async (connection: string) => {
  const client = createPostgresControlClient({ connection });
  try {
    const result = await client.dbInit({
      contract,
      mode: "apply",
      migrationsDir: fileURLToPath(new URL("../migrations", import.meta.url)),
      // only used to suggest CLI commands in error messages
      invocation: {
        cwd: process.cwd(),
        configPath: undefined,
        dbGiven: true,
      },
    });

    if (!result.ok) {
      throw new Error("Failed to create the test database schema", {
        cause: result.failure,
      });
    }
  } finally {
    await client.close();
  }

  const pool = createBullMQPool(connection);
  try {
    await migrateBullMQ(pool);
  } finally {
    await pool.end();
  }
};

export default async function setup(project: TestProject) {
  const postgresContainer = await new PostgreSqlContainer("postgres:18-alpine")
    .withName(`vitest-expenses-backend-postgres`)
    .withReuse()
    .start();

  await initDatabase(postgresContainer.getConnectionUri());

  project.provide("templateDatabaseUri", postgresContainer.getConnectionUri());

  return async () => {
    await postgresContainer.stop();
  };
}

declare module "vitest" {
  // oxlint-disable typescript/consistent-type-definitions
  export interface ProvidedContext {
    templateDatabaseUri: string;
  }
}
