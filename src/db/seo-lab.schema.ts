import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { projects, rankTrackingConfigs } from "./app.schema";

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
    createdBy: text("created_by", {
      enum: ["user", "sam", "mcp", "wordpress"],
    }).notNull(),
    // Set for entries written by a sync, so running the sync twice can't log
    // the same edit twice. null for entries a person wrote.
    externalId: text("external_id"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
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

// ============================================================================
// WordPress sync: the site whose edits are logged automatically, and the last
// state seen of each page so a later sync can say what changed (title, body
// length, meta) and not only that something did.
// ============================================================================

export const projectWordpressSources = sqliteTable(
  "project_wordpress_sources",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // Origin only, e.g. https://ecommerce.socialee.in
    siteUrl: text("site_url").notNull(),
    // null until the baseline sync has run.
    lastSyncedAt: text("last_synced_at"),
    lastError: text("last_error"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  },
  (table) => [
    uniqueIndex("project_wordpress_sources_project_uq").on(table.projectId),
  ],
);

export const projectWordpressPages = sqliteTable(
  "project_wordpress_pages",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // REST route name: posts, pages or product.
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
    // The site's own "modified" stamp for this version, as WordPress reports it.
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

// The top 10 organic results for each tracked keyword and device, as of the
// latest check. Replaced on every check, so the table stays one SERP deep per
// keyword instead of growing with each run. Domains that keep showing up here
// are the site's real search competitors.
export const rankSerpResults = sqliteTable(
  "rank_serp_results",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    configId: text("config_id")
      .notNull()
      .references(() => rankTrackingConfigs.id, { onDelete: "cascade" }),
    trackingKeywordId: text("tracking_keyword_id").notNull(),
    device: text("device", { enum: ["desktop", "mobile"] }).notNull(),
    // Position among organic results (1 = top).
    rank: integer("rank").notNull(),
    domain: text("domain").notNull(),
    url: text("url").notNull(),
    title: text("title"),
    checkedAt: text("checked_at")
      .notNull()
      .default(sql`(current_timestamp)`),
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

// Per-project knobs for the Action plan. Priority terms lift searches that are
// close to the business; ignore terms (usually the brand name) leave searches
// out. Both are lists stored as JSON text.
export const seoPlanSettings = sqliteTable("seo_plan_settings", {
  projectId: text("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  priorityTerms: text("priority_terms").notNull().default("[]"),
  ignoreTerms: text("ignore_terms").notNull().default("[]"),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
});
