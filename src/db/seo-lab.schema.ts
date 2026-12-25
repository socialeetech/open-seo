/* eslint-disable max-lines -- table definitions for one feature area */
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { CHANNEL_IDS, CHANNEL_STATUSES } from "@/shared/channels/channels";
import {
  TASK_APPROVALS,
  TASK_CATEGORIES,
  TASK_SOURCES,
} from "@/shared/seo-tasks/types";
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
      enum: [
        "clicks",
        "impressions",
        "position",
        "conversion_rate",
        "engagement_rate",
      ],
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
    // Pre-registered smallest change worth acting on: percent for clicks,
    // impressions and rates, positions for position. null = the tool's default.
    targetEffect: real("target_effect"),
    // What one key event (lead, sale) is worth, so a lift can be read in money.
    valuePerConversion: real("value_per_conversion"),
    // Numbers frozen the day the clock started (JSON), so later restatements
    // of the data can't move the starting line.
    baselineJson: text("baseline_json"),
    // The latest automatic reading (JSON) and when it was taken.
    readoutJson: text("readout_json"),
    readoutAt: text("readout_at"),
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
    // Pages the site lists that haven't been read yet. A big store is read in
    // stretches; the scheduled tick keeps going while this is above zero.
    unreadPages: integer("unread_pages").notNull().default(0),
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

// ============================================================================
// Rank tasks: one row per thing to fix, kept across runs so the list is a
// worklist rather than a report. `key` identifies a problem (for example
// "links:orphan:site.com/page") so a re-run updates the row instead of adding
// another. Lists (steps, evidence) and the baseline are JSON text.
// ============================================================================

export const seoTasks = sqliteTable(
  "seo_tasks",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    category: text("category", {
      enum: TASK_CATEGORIES,
    }).notNull(),
    type: text("type").notNull(),
    source: text("source", { enum: TASK_SOURCES }).notNull(),
    title: text("title").notNull(),
    detail: text("detail").notNull(),
    steps: text("steps").notNull().default("[]"),
    evidence: text("evidence").notNull().default("[]"),
    expect: text("expect").notNull().default(""),
    url: text("url"),
    query: text("query"),
    priority: integer("priority").notNull().default(0),
    estClicks: integer("est_clicks"),
    status: text("status", { enum: ["open", "doing", "done", "dismissed"] })
      .notNull()
      .default("open"),
    // 1 when a re-run found the problem gone without anyone ticking it off.
    autoResolved: integer("auto_resolved").notNull().default(0),
    // Search numbers for the page on the day it was marked done (JSON).
    baseline: text("baseline"),
    // Who is doing it: a teammate, a freelancer or an agent. A name, since not
    // everyone who does the work has an account here.
    assignee: text("assignee"),
    /** YYYY-MM-DD. */
    dueDate: text("due_date"),
    // The change someone wants to make, and where a person's answer stands.
    // Null when nobody has asked.
    proposal: text("proposal"),
    approval: text("approval", { enum: TASK_APPROVALS }),
    // The unpublished page to review, in WordPress, Shopify or a document.
    draftUrl: text("draft_url"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    lastSeenAt: text("last_seen_at").notNull(),
    doneAt: text("done_at"),
  },
  (table) => [
    uniqueIndex("seo_tasks_project_key_uq").on(table.projectId, table.key),
    index("seo_tasks_project_status_idx").on(table.projectId, table.status),
  ],
);

// One row per project per day, written on each sync, so progress can be
// charted: how many tasks were open, how many done, and the search numbers.
export const seoTaskSnapshots = sqliteTable(
  "seo_task_snapshots",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    open: integer("open").notNull(),
    doing: integer("doing").notNull(),
    done: integer("done").notNull(),
    potentialClicks: integer("potential_clicks").notNull().default(0),
    byCategory: text("by_category").notNull().default("{}"),
    gscClicks: integer("gsc_clicks"),
    gscImpressions: integer("gsc_impressions"),
    gscPosition: text("gsc_position"),
  },
  (table) => [
    uniqueIndex("seo_task_snapshots_project_day_uq").on(
      table.projectId,
      table.day,
    ),
  ],
);

// ============================================================================
// Content ideas: raw signals (Google Trends related queries, People Also Ask)
// fetched on DataForSEO's standard queue. One row per project, seed keyword and
// source; `payload` is JSON text, parsed with Zod where it is read.
// ============================================================================

export const contentIdeaSignals = sqliteTable(
  "content_idea_signals",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    keyword: text("keyword").notNull(),
    source: text("source", { enum: ["trends", "paa"] }).notNull(),
    taskId: text("task_id"),
    status: text("status", { enum: ["pending", "done", "failed"] })
      .notNull()
      .default("pending"),
    payload: text("payload").notNull().default("{}"),
    requestedAt: text("requested_at").notNull(),
    collectedAt: text("collected_at"),
  },
  (table) => [
    uniqueIndex("content_idea_signals_project_keyword_source_idx").on(
      table.projectId,
      table.keyword,
      table.source,
    ),
    index("content_idea_signals_project_status_idx").on(
      table.projectId,
      table.status,
    ),
  ],
);

// One PageSpeed Insights reading of one page on one device. Lab numbers come
// from Lighthouse; field numbers (real Chrome users, 28 days) exist only for
// pages with enough traffic.
export const pagespeedRuns = sqliteTable(
  "pagespeed_runs",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    strategy: text("strategy", { enum: ["mobile", "desktop"] }).notNull(),
    // 0 to 100.
    score: integer("score"),
    lcpMs: integer("lcp_ms"),
    fcpMs: integer("fcp_ms"),
    tbtMs: integer("tbt_ms"),
    // Layout shift times 1000, so it fits an integer column.
    clsMilli: integer("cls_milli"),
    // Real-user 75th percentile, when Google has it.
    fieldLcpMs: integer("field_lcp_ms"),
    fieldInpMs: integer("field_inp_ms"),
    fieldClsMilli: integer("field_cls_milli"),
    // JSON: the three audits that would save the most time.
    opportunities: text("opportunities").notNull().default("[]"),
    checkedAt: text("checked_at").notNull(),
  },
  (table) => [
    index("pagespeed_runs_project_url_idx").on(
      table.projectId,
      table.url,
      table.strategy,
      table.checkedAt,
    ),
  ],
);

// ChatGPT's Business Hub has no export or API yet, so someone types in the
// weekly numbers from its dashboard. One row per project per week.
export const chatgptHubEntries = sqliteTable(
  "chatgpt_hub_entries",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // Monday of the week, YYYY-MM-DD.
    weekStart: text("week_start").notNull(),
    shown: integer("shown").notNull().default(0),
    clicks: integer("clicks").notNull().default(0),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("chatgpt_hub_entries_project_week_idx").on(
      table.projectId,
      table.weekStart,
    ),
  ],
);

// A traffic goal the team sets: a monthly figure for one metric, with an
// optional date. `start_value` is the 30-day figure on the day it was set, so
// progress is measured from where the site began, not from zero.
export const seoTargets = sqliteTable(
  "seo_targets",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    metric: text("metric", {
      enum: [
        "organic_clicks",
        "organic_visitors",
        "website_visits",
        "ai_visits",
      ],
    }).notNull(),
    target: integer("target").notNull(),
    startValue: integer("start_value"),
    dueDate: text("due_date"),
    createdOn: text("created_on").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("seo_targets_project_idx").on(table.projectId)],
);

// Free channels beyond Google search: what the team set up and each month's
// numbers, typed in by hand. See src/shared/channels/channels.ts.
export const channelProfiles = sqliteTable(
  "channel_profiles",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    channel: text("channel", {
      enum: CHANNEL_IDS,
    }).notNull(),
    status: text("status", {
      enum: CHANNEL_STATUSES,
    }).notNull(),
    account: text("account"),
    note: text("note"),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("channel_profiles_project_channel_idx").on(
      table.projectId,
      table.channel,
    ),
  ],
);

export const channelMetrics = sqliteTable(
  "channel_metrics",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    channel: text("channel", {
      enum: CHANNEL_IDS,
    }).notNull(),
    month: text("month").notNull(),
    views: integer("views"),
    clicks: integer("clicks"),
    items: integer("items"),
    issues: integer("issues"),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("channel_metrics_project_channel_month_idx").on(
      table.projectId,
      table.channel,
      table.month,
    ),
  ],
);
