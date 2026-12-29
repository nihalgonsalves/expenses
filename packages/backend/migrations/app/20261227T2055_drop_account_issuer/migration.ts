#!/usr/bin/env -S node
import { Migration, MigrationCLI } from "@prisma/orm-postgres/migration";

import type { Contract as Start } from "../../snapshots/1fbe8338b5f6619aa742e6350b80e355ec8f1d99c1670fb8ef1fe852388d3d39/contract";
import startContract from "../../snapshots/1fbe8338b5f6619aa742e6350b80e355ec8f1d99c1670fb8ef1fe852388d3d39/contract.json" with { type: "json" };
import type { Contract as End } from "../../snapshots/a6550dd11607666d8aac6bd0e7e77f39962782f5f6a8c3e4da1414976aa7dbc4/contract";
import endContract from "../../snapshots/a6550dd11607666d8aac6bd0e7e77f39962782f5f6a8c3e4da1414976aa7dbc4/contract.json" with { type: "json" };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropIndex({
        schema: "public",
        table: "accounts",
        index: "accounts_issuer_account_id_key",
      }),
      this.dropColumn({
        schema: "public",
        table: "accounts",
        column: "issuer",
      }),
      this.createIndex({
        schema: "public",
        table: "accounts",
        index: "accounts_provider_id_account_id_key",
        columns: ["provider_id", "account_id"],
        extras: { unique: true },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
