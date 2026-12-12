import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { projects } from "./app.schema";

// Timestamps are stored as *text* (same column shape as the SQLite schema); see
// the note in pg/app.schema.ts.
const isoNow = sql`to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

// SEO Lab: change log and pre-registered experiments. See ../seo-lab.schema.ts
// for what each column means.

export const projectChangeLog = pgTable(
  "project_change_log",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    changeDate: text("change_date").notNull(),
    url: text("url"),
    category: text("category", {
      enum: ["content", "technical", "links", "tracking", "other"],
    }).notNull(),
    summary: text("summary").notNull(),
    createdBy: text("created_by", { enum: ["user", "sam", "mcp"] }).notNull(),
    createdAt: text("created_at").notNull().default(isoNow),
  },
  (table) => [
    index("project_change_log_project_date_idx").on(
      table.projectId,
      table.changeDate,
    ),
  ],
);

export const projectExperiments = pgTable(
  "project_experiments",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    hypothesis: text("hypothesis").notNull(),
    change: text("change").notNull(),
    metric: text("metric", {
      enum: ["clicks", "impressions", "position"],
    }).notNull(),
    windowDays: integer("window_days").notNull(),
    decisionRule: text("decision_rule").notNull(),
    startDate: text("start_date"),
    status: text("status", {
      enum: ["proposed", "running", "concluded"],
    }).notNull(),
    result: text("result"),
    createdBy: text("created_by", { enum: ["user", "sam", "mcp"] }).notNull(),
    createdAt: text("created_at").notNull().default(isoNow),
    updatedAt: text("updated_at").notNull().default(isoNow),
  },
  (table) => [
    uniqueIndex("project_experiments_project_code_idx").on(
      table.projectId,
      table.code,
    ),
  ],
);

export const projectExperimentPages = pgTable(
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
