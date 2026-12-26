import { defineConfig } from "@prisma/orm-postgres/config";

// Shared by packages/backend/prisma.config.ts and packages/migrate/prisma.config.mjs
// (via the packages/migrate/prisma symlink).
// Paths are relative to the working directory of the `prisma` CLI.
// A function so that DATABASE_URL is read after the caller has loaded its env.
export const createOrmConfig = () =>
  defineConfig({
    contract: "prisma/schema/*.prisma",
    output: "./src/prisma/",
    db: process.env["DATABASE_URL"]
      ? { connection: process.env["DATABASE_URL"] }
      : {},
  });
