#!/usr/bin/env -S node
import { Migration, MigrationCLI, sql } from "@prisma/orm-postgres/migration";

import type { Contract as End } from "../../snapshots/1fbe8338b5f6619aa742e6350b80e355ec8f1d99c1670fb8ef1fe852388d3d39/contract";
import endContract from "../../snapshots/1fbe8338b5f6619aa742e6350b80e355ec8f1d99c1670fb8ef1fe852388d3d39/contract.json" with { type: "json" };
import type { Contract as Start } from "../../snapshots/dea03d3f3a8f5958766970701a33b61f2f761fd88be787a37887d118aae7f6f6/contract";
import startContract from "../../snapshots/dea03d3f3a8f5958766970701a33b61f2f761fd88be787a37887d118aae7f6f6/contract.json" with { type: "json" };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.setNotNull({
        schema: "public",
        table: "category_groups",
        column: "categories",
      }),
      this.addCheckConstraint({
        schema: "public",
        table: "category_groups",
        constraint: "category_groups_categories_elem_not_null_959d4498",
        expression: sql`array_position("categories", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: "public",
        table: "transactions",
        constraint: "transactions_original_money_all_or_none",
        expression: sql`(((original_amount IS NULL) AND (original_scale IS NULL) AND (original_currency_code IS NULL)) OR ((original_amount IS NOT NULL) AND (original_scale IS NOT NULL) AND (original_currency_code IS NOT NULL)))`,
      }),
      this.createIndex({
        schema: "public",
        table: "notification_subscriptions",
        index: "notification_subscriptions_user_id_idx_6c952402",
        columns: ["user_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "sheet_memberships",
        index: "sheet_memberships_sheet_id_idx_b7489a7c",
        columns: ["sheet_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "transaction_entries",
        index: "transaction_entries_transaction_id_idx_d55c89e2",
        columns: ["transaction_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "transaction_entries",
        index: "transaction_entries_user_id_idx_6c952402",
        columns: ["user_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "transaction_schedule",
        index: "transaction_schedule_sheet_id_idx_b7489a7c",
        columns: ["sheet_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "transactions",
        index: "transactions_sheet_id_spent_at_idx",
        columns: ["sheet_id", "spent_at"],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
