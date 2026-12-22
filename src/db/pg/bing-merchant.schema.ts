import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { projects } from "./app.schema";
import { organization } from "./better-auth-schema";

const isoNow = sql`to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

// Keep this definition structurally identical to ../bing-merchant.schema.ts.
export const bingMerchantConnections = pgTable(
  "bing_merchant_connections",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    storeId: text("store_id").notNull(),
    customerId: text("customer_id"),
    accountId: text("account_id"),
    refreshToken: text("refresh_token").notNull(),
    connectedByUserId: text("connected_by_user_id").notNull(),
    approved: integer("approved"),
    pending: integer("pending"),
    expiring: integer("expiring"),
    rejected: integer("rejected"),
    lastSyncedAt: text("last_synced_at"),
    lastError: text("last_error"),
    createdAt: text("created_at").notNull().default(isoNow),
    updatedAt: text("updated_at").notNull().default(isoNow),
  },
  (table) => [
    uniqueIndex("bing_merchant_connections_project_idx").on(table.projectId),
    index("bing_merchant_connections_organization_idx").on(
      table.organizationId,
    ),
    index("bing_merchant_connections_synced_idx").on(table.lastSyncedAt),
  ],
);
