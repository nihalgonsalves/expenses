import { definePrismaConfig } from "@prisma/cli-engine";

// Symlink to packages/backend/prisma/ (copied in infra/Dockerfile)
import { createOrmConfig } from "./prisma/orm.config.ts";

export default definePrismaConfig({
  orm: createOrmConfig(),
});
