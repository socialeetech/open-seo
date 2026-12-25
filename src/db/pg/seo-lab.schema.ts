import { sql } from "drizzle-orm";
import { CHANNEL_IDS, CHANNEL_STATUSES } from "@/shared/channels/channels";
import {
  TASK_APPROVALS,
  TASK_CATEGORIES,
  TASK_SOURCES,
} from "@/shared/seo-tasks/types";
import {
  doublePrecision,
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
      enum: [
        "clicks",
        "impressions",
        "position",
        "conversion_rate",
        "engagement_rate",
      ],
    }).notNull(),
    windowDays: integer("window_days").notNull(),
    decisionRule: text("decision_rule").notNull(),
    startDate: text("start_date"),
    status: text("status", {
      enum: ["proposed", "running", "concluded"],
    }).notNull(),
    result: text("result"),
    targetEffect: doublePrecision("target_effect"),
    valuePerConversion: doublePrecision("value_per_conversion"),
    baselineJson: text("baseline_json"),
    readoutJson: text("readout_json"),
    readoutAt: text("readout_at"),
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
    unreadPages: integer("unread_pages").notNull().default(0),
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

// Rank tasks and their daily snapshots. See ../seo-lab.schema.ts.
export const seoTasks = pgTable(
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
    autoResolved: integer("auto_resolved").notNull().default(0),
    baseline: text("baseline"),
    assignee: text("assignee"),
    dueDate: text("due_date"),
    proposal: text("proposal"),
    approval: text("approval", { enum: TASK_APPROVALS }),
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

export const seoTaskSnapshots = pgTable(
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

export const contentIdeaSignals = pgTable(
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
export const pagespeedRuns = pgTable(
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
export const chatgptHubEntries = pgTable(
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
export const seoTargets = pgTable(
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
export const channelProfiles = pgTable(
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

export const channelMetrics = pgTable(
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
