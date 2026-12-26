import { afterAll } from "vitest";

import { createBullMQPool } from "../src/postgres.ts";

import { testDatabaseUri } from "./test-database-uri.ts";

export const getBullMQPool = () => {
  const pool = createBullMQPool(testDatabaseUri);
  afterAll(async () => pool.end());
  return pool;
};
