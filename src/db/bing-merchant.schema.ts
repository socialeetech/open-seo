import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { projects } from "./app.schema";
import { organization } from "./better-auth-schema";

// The Bing Merchant Center store a project reads. The refresh token is stored
// encrypted (Better Auth's symmetric key), and is only ever sent to Microsoft.
export const bingMerchantConnections = sqliteTable(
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
    createdAt: text("created_at")
      .notNull()
      .default(sql`(current_timestamp)`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(current_timestamp)`),
  },
  (table) => [
    uniqueIndex("bing_merchant_connections_project_idx").on(table.projectId),
    index("bing_merchant_connections_organization_idx").on(
      table.organizationId,
    ),
    index("bing_merchant_connections_synced_idx").on(table.lastSyncedAt),
  ],
);
