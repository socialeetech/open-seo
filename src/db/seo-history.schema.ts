import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { projects } from "./app.schema";

// ============================================================================
// Daily history of Search Console and Analytics numbers per page, kept here so
// before/after readings never depend on what Google still serves, and so a
// quiet period can be measured to learn how much a page normally swings.
// `page` is the normalized key (host without www + path, no trailing slash).
// ============================================================================

export const gscHistoryPages = sqliteTable(
  "gsc_history_pages",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    page: text("page").notNull(),
    clicks: integer("clicks").notNull(),
    impressions: integer("impressions").notNull(),
    position: real("position").notNull(),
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

export const gscHistoryQueries = sqliteTable(
  "gsc_history_queries",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    query: text("query").notNull(),
    clicks: integer("clicks").notNull(),
    impressions: integer("impressions").notNull(),
    position: real("position").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.day, table.query] }),
  ],
);

export const ga4HistoryPages = sqliteTable(
  "ga4_history_pages",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    // Landing page: where the visit started.
    page: text("page").notNull(),
    sessions: integer("sessions").notNull(),
    engagedSessions: integer("engaged_sessions").notNull(),
    keyEvents: integer("key_events").notNull(),
    engagementSeconds: real("engagement_seconds").notNull(),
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

// Where each history fill has got to, per project and source.
export const historySyncState = sqliteTable(
  "history_sync_state",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    source: text("source", { enum: ["gsc", "ga4"] }).notNull(),
    // Earliest and latest day held. null until the first chunk lands.
    oldestDay: text("oldest_day"),
    newestDay: text("newest_day"),
    lastRunAt: text("last_run_at"),
    lastError: text("last_error"),
    // The newest day already searched for sudden drops.
    dropsCheckedDay: text("drops_checked_day"),
  },
  (table) => [primaryKey({ columns: [table.projectId, table.source] })],
);

// One score per page per day, so the dashboard can show how pages are moving
// month on month. `checks` is each check's 0-100 result as JSON (null where it
// couldn't be read), to see which one moved. The full scorecard is rebuilt from
// stored numbers when a page is opened, so it isn't kept here.
export const pageScoreSnapshots = sqliteTable(
  "page_score_snapshots",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    // The normalized page key, as in the history tables above.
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

// How often a project's pages are scored on their own, and how far this
// round has got. Same shape as gbp_score_schedules.
export const pageScoreSchedules = sqliteTable("page_score_schedules", {
  projectId: text("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  frequency: text("frequency").notNull(),
  cycleKey: text("cycle_key"),
  done: integer("done", { mode: "boolean" }).notNull().default(false),
});
