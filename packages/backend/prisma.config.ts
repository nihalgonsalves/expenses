import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

import { definePrismaConfig } from "prisma/config";

import { createOrmConfig } from "./prisma/orm.config.ts";

if (existsSync(new URL("../../.env.app", import.meta.url))) {
  loadEnvFile(new URL("../../.env.app", import.meta.url));
}

export default definePrismaConfig({
  orm: createOrmConfig(),
});
