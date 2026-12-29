#!/usr/bin/env -S node
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from "@prisma/orm-postgres/migration";

import type { Contract as End } from "../../snapshots/dea03d3f3a8f5958766970701a33b61f2f761fd88be787a37887d118aae7f6f6/contract";
import endContract from "../../snapshots/dea03d3f3a8f5958766970701a33b61f2f761fd88be787a37887d118aae7f6f6/contract.json" with { type: "json" };

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: "public" }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "sheet_participant_role",
        members: ["ADMIN", "MEMBER"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "sheet_type",
        members: ["PERSONAL", "GROUP"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "transaction_draft_source",
        members: ["APPLE_WALLET"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "transaction_type",
        members: ["EXPENSE", "TRANSFER", "INCOME"],
      }),
      this.createTable({
        schema: "public",
        table: "accounts",
        columns: [
          col("access_token", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("access_token_expires_at", "timestamptz", {
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("account_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("created_at", "timestamptz", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("id", "uuid", {
            notNull: true,
            default: fn(sql`uuidv7()`),
            codecRef: { codecId: "pg/uuid@1" },
          }),
          col("id_token", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("issuer", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("password", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("provider_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("refresh_token", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("refresh_token_expires_at", "timestamptz", {
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("scope", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("updated_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("user_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "apikey",
        columns: [
          col("configId", "text", {
            notNull: true,
            default: lit("default"),
            codecRef: { codecId: "pg/text@1" },
          }),
          col("createdAt", "timestamp(3)", {
            notNull: true,
            codecRef: {
              codecId: "pg/timestamp-date@1",
              typeParams: { precision: 3 },
            },
          }),
          col("enabled", "bool", {
            default: lit(true),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("expiresAt", "timestamp(3)", {
            codecRef: {
              codecId: "pg/timestamp-date@1",
              typeParams: { precision: 3 },
            },
          }),
          col("id", "uuid", {
            notNull: true,
            default: fn(sql`uuidv7()`),
            codecRef: { codecId: "pg/uuid@1" },
          }),
          col("key", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("lastRefillAt", "timestamp(3)", {
            codecRef: {
              codecId: "pg/timestamp-date@1",
              typeParams: { precision: 3 },
            },
          }),
          col("lastRequest", "timestamp(3)", {
            codecRef: {
              codecId: "pg/timestamp-date@1",
              typeParams: { precision: 3 },
            },
          }),
          col("metadata", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("name", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("permissions", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("prefix", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("rateLimitEnabled", "bool", {
            default: lit(true),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("rateLimitMax", "int4", {
            default: lit(10),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("rateLimitTimeWindow", "int4", {
            default: lit(86400000),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("referenceId", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("refillAmount", "int4", { codecRef: { codecId: "pg/int4@1" } }),
          col("refillInterval", "int4", { codecRef: { codecId: "pg/int4@1" } }),
          col("remaining", "int4", { codecRef: { codecId: "pg/int4@1" } }),
          col("requestCount", "int4", {
            default: lit(0),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("start", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("updatedAt", "timestamp(3)", {
            notNull: true,
            codecRef: {
              codecId: "pg/timestamp-date@1",
              typeParams: { precision: 3 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "categories",
        columns: [
          col("created_at", "timestamptz", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("emoji", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("updated_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("user_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
        ],
        constraints: [primaryKey(["id", "user_id"])],
      }),
      this.createTable({
        schema: "public",
        table: "category_groups",
        columns: [
          col("categories", "text[]", {
            codecRef: { codecId: "pg/text@1", many: true },
          }),
          col("created_at", "timestamptz", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("name", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("updated_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("user_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "notification_subscriptions",
        columns: [
          col("created_at", "timestamptz", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("description", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("endpoint", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("key_auth", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("key_p256dh", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("updated_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("user_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "passkey",
        columns: [
          col("aaguid", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("backed_up", "bool", {
            notNull: true,
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("counter", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("created_at", "timestamptz", {
            default: fn(sql`now()`),
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("credential_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("device_type", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("id", "uuid", {
            notNull: true,
            default: fn(sql`uuidv7()`),
            codecRef: { codecId: "pg/uuid@1" },
          }),
          col("name", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("public_key", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("transports", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("user_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "sessions",
        columns: [
          col("created_at", "timestamptz", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("expires_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("id", "uuid", {
            notNull: true,
            default: fn(sql`uuidv7()`),
            codecRef: { codecId: "pg/uuid@1" },
          }),
          col("impersonatedBy", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("ip_address", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("token", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("updated_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("user_agent", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("user_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "sheet_memberships",
        columns: [
          col("joined_at", "timestamptz", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("participant_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("role", '"sheet_participant_role"', {
            notNull: true,
            default: lit("MEMBER"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "sheet_participant_role" },
            },
          }),
          col("sheet_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
        ],
        constraints: [primaryKey(["participant_id", "sheet_id"])],
      }),
      this.createTable({
        schema: "public",
        table: "sheets",
        columns: [
          col("created_at", "timestamptz", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("currency_code", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("is_archived", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("name", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("type", '"sheet_type"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "sheet_type" },
            },
          }),
          col("updated_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "transaction_drafts",
        columns: [
          col("amount", "int4", { codecRef: { codecId: "pg/int4@1" } }),
          col("created_at", "timestamptz", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("currency_code", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("description", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("raw_input", "jsonb", {
            notNull: true,
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("scale", "int2", { codecRef: { codecId: "pg/int2@1" } }),
          col("source", '"transaction_draft_source"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "transaction_draft_source" },
            },
          }),
          col("spent_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("updated_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("user_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "transaction_entries",
        columns: [
          col("amount", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("scale", "int2", {
            notNull: true,
            codecRef: { codecId: "pg/int2@1" },
          }),
          col("transaction_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("user_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "transaction_schedule",
        columns: [
          col("amount", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("category", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("created_at", "timestamptz", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("description", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("next_occurrence_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("next_occurrence_tz_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("rrule_freq", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("scale", "int2", {
            notNull: true,
            codecRef: { codecId: "pg/int2@1" },
          }),
          col("sheet_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("type", '"transaction_type"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "transaction_type" },
            },
          }),
          col("updated_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "transactions",
        columns: [
          col("amount", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("category", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("created_at", "timestamptz", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("description", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("original_amount", "int4", {
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("original_currency_code", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("original_scale", "int2", { codecRef: { codecId: "pg/int2@1" } }),
          col("scale", "int2", {
            notNull: true,
            codecRef: { codecId: "pg/int2@1" },
          }),
          col("sheet_id", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("spent_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("transaction_schedule_id", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("type", '"transaction_type"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "transaction_type" },
            },
          }),
          col("updated_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "users",
        columns: [
          col("ban_expires", "timestamptz", {
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("ban_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("banned", "bool", {
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("created_at", "timestamptz", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("email", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("email_verified", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("id", "text", {
            notNull: true,
            default: fn(sql`uuidv7()`),
            codecRef: { codecId: "pg/text@1" },
          }),
          col("image", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("name", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("role", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("theme", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("updated_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "verifications",
        columns: [
          col("created_at", "timestamptz", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("expires_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("id", "text", {
            notNull: true,
            default: fn(sql`uuidv7()`),
            codecRef: { codecId: "pg/text@1" },
          }),
          col("identifier", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("updated_at", "timestamptz", {
            notNull: true,
            codecRef: { codecId: "pg/timestamptz-date@1" },
          }),
          col("value", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createIndex({
        schema: "public",
        table: "accounts",
        index: "accounts_issuer_account_id_key",
        columns: ["issuer", "account_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "accounts",
        index: "accounts_user_id_idx",
        columns: ["user_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "apikey",
        index: "apikey_configId_idx",
        columns: ["configId"],
      }),
      this.createIndex({
        schema: "public",
        table: "apikey",
        index: "apikey_key_idx",
        columns: ["key"],
      }),
      this.createIndex({
        schema: "public",
        table: "apikey",
        index: "apikey_referenceId_idx",
        columns: ["referenceId"],
      }),
      this.createIndex({
        schema: "public",
        table: "categories",
        index: "categories_user_id_idx",
        columns: ["user_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "category_groups",
        index: "category_groups_user_id_idx",
        columns: ["user_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "notification_subscriptions",
        index: "notification_subscriptions_endpoint_key",
        columns: ["endpoint"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "passkey",
        index: "passkey_credential_id_idx",
        columns: ["credential_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "passkey",
        index: "passkey_user_id_idx",
        columns: ["user_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "sessions",
        index: "sessions_token_key",
        columns: ["token"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "sessions",
        index: "sessions_user_id_idx",
        columns: ["user_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "transaction_drafts",
        index: "transaction_drafts_user_id_idx",
        columns: ["user_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "transactions",
        index: "transactions_transaction_schedule_id_spent_at_key",
        columns: ["transaction_schedule_id", "spent_at"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "users",
        index: "users_email_key",
        columns: ["email"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "verifications",
        index: "verifications_identifier_idx",
        columns: ["identifier"],
      }),
      this.addForeignKey({
        schema: "public",
        table: "accounts",
        foreignKey: {
          name: "accounts_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "cascade",
          onUpdate: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "categories",
        foreignKey: {
          name: "categories_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
          onUpdate: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "category_groups",
        foreignKey: {
          name: "category_groups_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "cascade",
          onUpdate: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "notification_subscriptions",
        foreignKey: {
          name: "notification_subscriptions_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
          onUpdate: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "passkey",
        foreignKey: {
          name: "passkey_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "cascade",
          onUpdate: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "sessions",
        foreignKey: {
          name: "sessions_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "cascade",
          onUpdate: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "sheet_memberships",
        foreignKey: {
          name: "sheet_memberships_sheet_id_fkey",
          columns: ["sheet_id"],
          references: { schema: "public", table: "sheets", columns: ["id"] },
          onDelete: "cascade",
          onUpdate: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "sheet_memberships",
        foreignKey: {
          name: "sheet_memberships_participant_id_fkey",
          columns: ["participant_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
          onUpdate: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "transaction_drafts",
        foreignKey: {
          name: "transaction_drafts_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "cascade",
          onUpdate: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "transaction_entries",
        foreignKey: {
          name: "transaction_entries_transaction_id_fkey",
          columns: ["transaction_id"],
          references: {
            schema: "public",
            table: "transactions",
            columns: ["id"],
          },
          onDelete: "cascade",
          onUpdate: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "transaction_entries",
        foreignKey: {
          name: "transaction_entries_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
          onUpdate: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "transaction_schedule",
        foreignKey: {
          name: "transaction_schedule_sheet_id_fkey",
          columns: ["sheet_id"],
          references: { schema: "public", table: "sheets", columns: ["id"] },
          onDelete: "cascade",
          onUpdate: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "transactions",
        foreignKey: {
          name: "transactions_transaction_schedule_id_fkey",
          columns: ["transaction_schedule_id"],
          references: {
            schema: "public",
            table: "transaction_schedule",
            columns: ["id"],
          },
          onDelete: "setNull",
          onUpdate: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "transactions",
        foreignKey: {
          name: "transactions_sheet_id_fkey",
          columns: ["sheet_id"],
          references: { schema: "public", table: "sheets", columns: ["id"] },
          onDelete: "cascade",
          onUpdate: "cascade",
        },
      }),
      // Not in the contract, because a Prisma 7 schema cannot declare a CHECK.
      this.addCheckConstraint({
        schema: "public",
        table: "transactions",
        constraint: "transactions_original_money_all_or_none",
        expression: sql`("original_amount" IS NULL AND "original_scale" IS NULL AND "original_currency_code" IS NULL) OR ("original_amount" IS NOT NULL AND "original_scale" IS NOT NULL AND "original_currency_code" IS NOT NULL)`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
