import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { projects } from "./app.schema";

// Daily history of Search Console and Analytics numbers per page. See
// ../seo-lab.schema.ts.

export const gscHistoryPages = pgTable(
  "gsc_history_pages",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    page: text("page").notNull(),
    clicks: integer("clicks").notNull(),
    impressions: integer("impressions").notNull(),
    position: doublePrecision("position").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.day, table.page] }),
    index("gsc_history_pages_page_idx").on(
      table.projectId,
      table.page,
      table.day,
    ),
  ],
);

export const gscHistoryQueries = pgTable(
  "gsc_history_queries",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    query: text("query").notNull(),
    clicks: integer("clicks").notNull(),
    impressions: integer("impressions").notNull(),
    position: doublePrecision("position").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.day, table.query] }),
  ],
);

export const ga4HistoryPages = pgTable(
  "ga4_history_pages",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    page: text("page").notNull(),
    sessions: integer("sessions").notNull(),
    engagedSessions: integer("engaged_sessions").notNull(),
    keyEvents: integer("key_events").notNull(),
    engagementSeconds: doublePrecision("engagement_seconds").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.day, table.page] }),
    index("ga4_history_pages_page_idx").on(
      table.projectId,
      table.page,
      table.day,
    ),
  ],
);

export const historySyncState = pgTable(
  "history_sync_state",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    source: text("source", { enum: ["gsc", "ga4"] }).notNull(),
    oldestDay: text("oldest_day"),
    newestDay: text("newest_day"),
    lastRunAt: text("last_run_at"),
    lastError: text("last_error"),
    dropsCheckedDay: text("drops_checked_day"),
  },
  (table) => [primaryKey({ columns: [table.projectId, table.source] })],
);

// One score per page per day. See ../seo-history.schema.ts.
export const pageScoreSnapshots = pgTable(
  "page_score_snapshots",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    page: text("page").notNull(),
    url: text("url").notNull(),
    title: text("title").notNull(),
    score: integer("score").notNull(),
    checks: text("checks").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.day, table.page] }),
    index("page_score_snapshots_page_idx").on(
      table.projectId,
      table.page,
      table.day,
    ),
  ],
);

export const pageScoreSchedules = pgTable("page_score_schedules", {
  projectId: text("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  frequency: text("frequency").notNull(),
  cycleKey: text("cycle_key"),
  done: boolean("done").notNull().default(false),
});
