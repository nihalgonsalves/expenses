import { contractFromJson } from "@prisma/orm-postgres/static";

import type { Contract } from "./prisma/contract.d.ts";
import contractJson from "./prisma/contract.json" with { type: "json" };

export const contract = contractFromJson<Contract>(contractJson);
