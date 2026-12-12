import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  serial,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { projects, rankTrackingConfigs } from "./app.schema";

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
    createdBy: text("created_by", {
      enum: ["user", "sam", "mcp", "wordpress"],
    }).notNull(),
    externalId: text("external_id"),
    createdAt: text("created_at").notNull().default(isoNow),
  },
  (table) => [
    index("project_change_log_project_date_idx").on(
      table.projectId,
      table.changeDate,
    ),
    uniqueIndex("project_change_log_external_uq").on(
      table.projectId,
      table.externalId,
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

// WordPress sync. See ../seo-lab.schema.ts.

export const projectWordpressSources = pgTable(
  "project_wordpress_sources",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    siteUrl: text("site_url").notNull(),
    lastSyncedAt: text("last_synced_at"),
    lastError: text("last_error"),
    createdAt: text("created_at").notNull().default(isoNow),
  },
  (table) => [
    uniqueIndex("project_wordpress_sources_project_uq").on(table.projectId),
  ],
);

export const projectWordpressPages = pgTable(
  "project_wordpress_pages",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    wpType: text("wp_type").notNull(),
    wpId: integer("wp_id").notNull(),
    url: text("url").notNull(),
    title: text("title").notNull(),
    wordCount: integer("word_count").notNull(),
    contentHash: text("content_hash").notNull(),
    metaTitle: text("meta_title"),
    metaDescription: text("meta_description"),
    // JSON: canonical, robots, social tags, schema types, outline and link
    // counts read from the page. See pageDetails.ts. null before the first read.
    details: text("details"),
    // When this page's address was last sent to IndexNow after an edit. null if
    // never sent (or the key file wasn't on the site yet).
    indexnowSentAt: text("indexnow_sent_at"),
    modifiedAt: text("modified_at").notNull(),
  },
  (table) => [
    uniqueIndex("project_wordpress_pages_item_uq").on(
      table.projectId,
      table.wpType,
      table.wpId,
    ),
  ],
);

// See ../seo-lab.schema.ts: the latest top 10 per tracked keyword and device.
export const rankSerpResults = pgTable(
  "rank_serp_results",
  {
    id: serial("id").primaryKey(),
    configId: text("config_id")
      .notNull()
      .references(() => rankTrackingConfigs.id, { onDelete: "cascade" }),
    trackingKeywordId: text("tracking_keyword_id").notNull(),
    device: text("device", { enum: ["desktop", "mobile"] }).notNull(),
    rank: integer("rank").notNull(),
    domain: text("domain").notNull(),
    url: text("url").notNull(),
    title: text("title"),
    checkedAt: text("checked_at").notNull().default(isoNow),
  },
  (table) => [
    uniqueIndex("rank_serp_results_keyword_device_rank_idx").on(
      table.trackingKeywordId,
      table.device,
      table.rank,
    ),
    index("rank_serp_results_config_idx").on(table.configId),
  ],
);

// See ../seo-lab.schema.ts: per-project knobs for the Action plan.
export const seoPlanSettings = pgTable("seo_plan_settings", {
  projectId: text("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  priorityTerms: text("priority_terms").notNull().default("[]"),
  ignoreTerms: text("ignore_terms").notNull().default("[]"),
  updatedAt: text("updated_at").notNull().default(isoNow),
});
