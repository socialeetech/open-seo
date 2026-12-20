import { sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { projects } from "./app.schema";
import { LocalPointStatus, LocalScanStatus } from "@/shared/local-seo";

export const localRankTrackers = pgTable(
  "local_rank_trackers",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    address: text("address"),
    cid: text("cid"),
    placeId: text("place_id"),
    // The grid's center: the listing's point unless the user moved it.
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    gridSize: integer("grid_size").notNull(),
    spacingKm: doublePrecision("spacing_km").notNull(),
    languageCode: text("language_code").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("local_rank_trackers_project_idx").on(t.projectId)],
);

export const localRankKeywords = pgTable(
  "local_rank_keywords",
  {
    id: text("id").primaryKey(),
    trackerId: text("tracker_id")
      .notNull()
      .references(() => localRankTrackers.id, { onDelete: "cascade" }),
    keyword: text("keyword").notNull(),
    archivedAt: text("archived_at"),
  },
  (t) => [
    uniqueIndex("local_rank_keywords_tracker_keyword_idx").on(
      t.trackerId,
      t.keyword,
    ),
  ],
);

export const localRankChecks = pgTable(
  "local_rank_checks",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    trackerId: text("tracker_id")
      .notNull()
      .references(() => localRankTrackers.id, { onDelete: "cascade" }),
    status: text("status", {
      enum: [
        LocalScanStatus.Queued,
        LocalScanStatus.Running,
        LocalScanStatus.Completed,
        LocalScanStatus.Partial,
        LocalScanStatus.Failed,
      ],
    }).notNull(),
    error: text("error"),
    createdAt: text("created_at").notNull(),
    completedAt: text("completed_at"),
  },
  (t) => [
    index("local_rank_checks_tracker_created_idx").on(t.trackerId, t.createdAt),
    uniqueIndex("local_rank_checks_one_active_idx")
      .on(t.trackerId)
      .where(sql`${t.status} IN ('queued', 'running')`),
  ],
);

export const localRankScans = pgTable(
  "local_rank_scans",
  {
    id: text("id").primaryKey(),
    checkId: text("check_id")
      .notNull()
      .references(() => localRankChecks.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    trackerId: text("tracker_id")
      .notNull()
      .references(() => localRankTrackers.id, { onDelete: "cascade" }),
    keywordId: text("keyword_id")
      .notNull()
      .references(() => localRankKeywords.id, { onDelete: "cascade" }),
    status: text("status", {
      enum: [
        LocalScanStatus.Queued,
        LocalScanStatus.Running,
        LocalScanStatus.Completed,
        LocalScanStatus.Partial,
        LocalScanStatus.Failed,
      ],
    }).notNull(),
    error: text("error"),
    createdAt: text("created_at").notNull(),
    completedAt: text("completed_at"),
  },
  (t) => [
    index("local_rank_scans_tracker_created_idx").on(t.trackerId, t.createdAt),
    index("local_rank_scans_project_idx").on(t.projectId),
    uniqueIndex("local_rank_scans_check_keyword_idx").on(
      t.checkId,
      t.keywordId,
    ),
  ],
);

export const localRankPoints = pgTable(
  "local_rank_points",
  {
    id: text("id").primaryKey(),
    scanId: text("scan_id")
      .notNull()
      .references(() => localRankScans.id, { onDelete: "cascade" }),
    row: integer("row").notNull(),
    col: integer("col").notNull(),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    status: text("status", {
      enum: [
        LocalPointStatus.Pending,
        LocalPointStatus.Completed,
        LocalPointStatus.Failed,
      ],
    }).notNull(),
    rank: integer("rank"),
    resultsCount: integer("results_count"),
    error: text("error"),
    collectedAt: text("collected_at"),
  },
  (t) => [
    uniqueIndex("local_rank_points_scan_position_idx").on(
      t.scanId,
      t.row,
      t.col,
    ),
  ],
);

export const localRankBusinesses = pgTable(
  "local_rank_businesses",
  {
    id: text("id").primaryKey(),
    scanId: text("scan_id")
      .notNull()
      .references(() => localRankScans.id, { onDelete: "cascade" }),
    identity: text("identity").notNull(),
    title: text("title").notNull(),
    cid: text("cid"),
    placeId: text("place_id"),
    address: text("address"),
    rating: doublePrecision("rating"),
    reviews: integer("reviews"),
  },
  (t) => [
    uniqueIndex("local_rank_businesses_scan_identity_idx").on(
      t.scanId,
      t.identity,
    ),
  ],
);

export const localRankResults = pgTable(
  "local_rank_results",
  {
    id: text("id").primaryKey(),
    pointId: text("point_id")
      .notNull()
      .references(() => localRankPoints.id, { onDelete: "cascade" }),
    businessId: text("business_id")
      .notNull()
      .references(() => localRankBusinesses.id, { onDelete: "cascade" }),
    rank: integer("rank").notNull(),
  },
  (t) => [
    uniqueIndex("local_rank_results_point_business_idx").on(
      t.pointId,
      t.businessId,
    ),
    // Deleting a scan's businesses cascades through this column.
    index("local_rank_results_business_idx").on(t.businessId),
  ],
);

// Keep this definition structurally identical to ../local-seo.schema.ts.
export const gbpLinks = pgTable(
  "gbp_links",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    trackerId: text("tracker_id")
      .notNull()
      .references(() => localRankTrackers.id, { onDelete: "cascade" }),
    connectedByUserId: text("connected_by_user_id").notNull(),
    googleAccountId: text("google_account_id").notNull(),
    accountName: text("account_name").notNull(),
    locationName: text("location_name").notNull(),
    title: text("title").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(
        sql`to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
      ),
  },
  (t) => [
    uniqueIndex("gbp_links_tracker_idx").on(t.trackerId),
    index("gbp_links_project_idx").on(t.projectId),
  ],
);

// Keep this definition structurally identical to ../local-seo.schema.ts.
export const gbpExtraLocations = pgTable(
  "gbp_extra_locations",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    connectedByUserId: text("connected_by_user_id").notNull(),
    googleAccountId: text("google_account_id").notNull(),
    accountName: text("account_name").notNull(),
    locationName: text("location_name").notNull(),
    title: text("title").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(
        sql`to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
      ),
  },
  (t) => [
    uniqueIndex("gbp_extra_locations_project_location_idx").on(
      t.projectId,
      t.locationName,
    ),
  ],
);

// Keep this definition structurally identical to ../local-seo.schema.ts.
// One score per Business Profile per day, so the dashboard can show how the
// profile is moving month on month. Written each time a scorecard is read.
export const gbpScoreSnapshots = pgTable(
  "gbp_score_snapshots",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    locationName: text("location_name").notNull(),
    title: text("title").notNull(),
    day: text("day").notNull(),
    score: integer("score").notNull(),
    // The 0-100 result of each check, as JSON, to see which one moved.
    checks: text("checks").notNull(),
    // The whole scorecard as JSON, kept for each profile's latest score so it
    // can be reopened without reading Google again.
    detail: text("detail"),
  },
  (t) => [
    uniqueIndex("gbp_score_snapshots_location_day_idx").on(
      t.projectId,
      t.locationName,
      t.day,
    ),
  ],
);

// How often a project's Business Profiles are re-scored on their own. A
// project with no row uses the default (monthly). The cursor and cycle key
// remember how far the current round has got, since a big brand takes many
// cron ticks to read.
export const gbpScoreSchedules = pgTable("gbp_score_schedules", {
  projectId: text("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  frequency: text("frequency").notNull(),
  cycleKey: text("cycle_key"),
  cursor: integer("cursor").notNull().default(0),
  done: boolean("done").notNull().default(false),
});

// What we know about a location that Google doesn't tell us: the phone and
// website the business really uses, the places it serves, and what it is.
// These feed the keyword ideas, the AI prompts and the citation check.
export const localIntelSettings = pgTable("local_intel_settings", {
  trackerId: text("tracker_id")
    .primaryKey()
    .references(() => localRankTrackers.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  businessType: text("business_type"),
  phone: text("phone"),
  website: text("website"),
  // JSON array of place names the business serves.
  serviceAreas: text("service_areas").notNull().default("[]"),
  updatedAt: text("updated_at").notNull(),
});

// One row per directory the business is (or should be) listed in. Filled in by
// hand: checking directories automatically isn't something we can do reliably.
export const localCitations = pgTable(
  "local_citations",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    trackerId: text("tracker_id")
      .notNull()
      .references(() => localRankTrackers.id, { onDelete: "cascade" }),
    directory: text("directory").notNull(),
    status: text("status", {
      enum: ["unknown", "listed", "missing", "claimed"],
    }).notNull(),
    listingUrl: text("listing_url"),
    nameShown: text("name_shown"),
    addressShown: text("address_shown"),
    phoneShown: text("phone_shown"),
    notes: text("notes"),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("local_citations_tracker_directory_idx").on(
      t.trackerId,
      t.directory,
    ),
    index("local_citations_project_idx").on(t.projectId),
  ],
);
