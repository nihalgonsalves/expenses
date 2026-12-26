import { randomUUID } from "node:crypto";

import { Client } from "pg";
import { inject } from "vitest";

const copyTemplateDatabase = async () => {
  const uri = new URL(inject("templateDatabaseUri"));
  const templateName = uri.pathname.slice(1);
  const databaseName = `test-${randomUUID()}`;

  // Postgres can't copy a database while anything is connected to it
  uri.pathname = "/postgres";
  const client = new Client({ connectionString: uri.toString() });
  await client.connect();
  try {
    await client.query(
      `CREATE DATABASE "${databaseName}" TEMPLATE "${templateName}"`,
    );
  } finally {
    await client.end();
  }

  uri.pathname = `/${databaseName}`;
  return uri.toString();
};

/** A database for the current test file, as Vitest loads modules once per file */
export const testDatabaseUri = await copyTemplateDatabase();
