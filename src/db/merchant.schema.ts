import { sql } from "drizzle-orm";
import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { projects } from "./app.schema";
import { organization } from "./better-auth-schema";

// The Merchant Center account a project reads. The OAuth grant itself stays in
// Better Auth's account table under the "google-merchant-center" provider,
// owned by connectedByUserId.
export const merchantConnections = sqliteTable(
  "merchant_connections",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    // Plain account number, such as "290165813".
    merchantId: text("merchant_id").notNull(),
    displayName: text("display_name"),
    connectedByUserId: text("connected_by_user_id").notNull(),
    googleAccountId: text("google_account_id").notNull(),
    connectedAccountEmail: text("connected_account_email"),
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
    uniqueIndex("merchant_connections_project_idx").on(table.projectId),
    index("merchant_connections_organization_idx").on(table.organizationId),
    index("merchant_connections_synced_idx").on(table.lastSyncedAt),
  ],
);
