import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { projects } from "./app.schema";

// ============================================================================
// SEO Lab: what changed on a site and which tests were run because of it.
// Search data alone can't explain a step in the graph; the change log can.
// Experiments are pre-registered (pages, control pages, metric, window,
// decision rule) so a result is judged against what was decided up front.
// ============================================================================

export const projectChangeLog = sqliteTable(
  "project_change_log",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // Calendar day the change went live (YYYY-MM-DD), supplied by the person
    // logging it: the change usually shipped before it was written down.
    changeDate: text("change_date").notNull(),
    // null = a site-wide change (theme, redirect rules, tracking).
    url: text("url"),
    category: text("category", {
      enum: ["content", "technical", "links", "tracking", "other"],
    }).notNull(),
    summary: text("summary").notNull(),
    createdBy: text("created_by", { enum: ["user", "sam", "mcp"] }).notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  },
  (table) => [
    index("project_change_log_project_date_idx").on(
      table.projectId,
      table.changeDate,
    ),
  ],
);

export const projectExperiments = sqliteTable(
  "project_experiments",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // Short label the team uses to refer to it, e.g. "E1".
    code: text("code").notNull(),
    hypothesis: text("hypothesis").notNull(),
    change: text("change").notNull(),
    metric: text("metric", {
      enum: ["clicks", "impressions", "position"],
    }).notNull(),
    windowDays: integer("window_days").notNull(),
    // Decided before the change ships, e.g. "test improves 3+ positions with
    // no 20% click loss on the control".
    decisionRule: text("decision_rule").notNull(),
    // null until the change ships and the clock starts.
    startDate: text("start_date"),
    status: text("status", {
      enum: ["proposed", "running", "concluded"],
    }).notNull(),
    // Written when concluded, including failures.
    result: text("result"),
    createdBy: text("created_by", { enum: ["user", "sam", "mcp"] }).notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  },
  (table) => [
    uniqueIndex("project_experiments_project_code_idx").on(
      table.projectId,
      table.code,
    ),
  ],
);

export const projectExperimentPages = sqliteTable(
  "project_experiment_pages",
  {
    id: text("id").primaryKey(),
    experimentId: text("experiment_id")
      .notNull()
      .references(() => projectExperiments.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    role: text("role", { enum: ["test", "control"] }).notNull(),
  },
  (table) => [
    uniqueIndex("project_experiment_pages_experiment_url_idx").on(
      table.experimentId,
      table.url,
    ),
  ],
);
