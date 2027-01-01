import {
  integer,
  pgTable,
  primaryKey,
  doublePrecision,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { projects } from "./app.schema";

// Keep this definition structurally identical to ../cro.schema.ts.

// Conversion diagnosis: how the project counts a conversion, Clarity's daily
// numbers (its export only reaches back three days, so they are kept here), and
// the rival pages a page is compared with.

export const croSettings = pgTable("cro_settings", {
  projectId: text("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  /** null: worked out from Analytics. */
  siteType: text("site_type", { enum: ["ecommerce", "leads"] }),
  /** The event that counts as a conversion. null: Analytics' key events. */
  goalEvent: text("goal_event"),
  measurementId: text("measurement_id"),
  /** Encrypted. */
  clarityToken: text("clarity_token"),
  claritySyncedDay: text("clarity_synced_day"),
  clarityError: text("clarity_error"),
});

export const croClarityDays = pgTable(
  "cro_clarity_days",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    /** Host without www + path, like the other page tables. */
    page: text("page").notNull(),
    device: text("device").notNull(),
    sessions: integer("sessions").notNull(),
    // Visits with at least one of each.
    dead: doublePrecision("dead").notNull(),
    rage: doublePrecision("rage").notNull(),
    quickBack: doublePrecision("quick_back").notNull(),
    scriptError: doublePrecision("script_error").notNull(),
    /** 0 to 1, averaged over the visits. */
    scrollDepth: doublePrecision("scroll_depth"),
  },
  (table) => [
    primaryKey({
      columns: [table.projectId, table.day, table.page, table.device],
    }),
  ],
);

export const croRivalPages = pgTable(
  "cro_rival_pages",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** The project's page it is compared with, as a page key. */
    ownPage: text("own_page").notNull(),
    url: text("url").notNull(),
    /** What the page offered when last read (pageReadSchema), or null. */
    offer: text("offer"),
    error: text("error"),
    readAt: text("read_at").notNull(),
  },
  (table) => [
    uniqueIndex("cro_rival_pages_uq").on(
      table.projectId,
      table.ownPage,
      table.url,
    ),
  ],
);
