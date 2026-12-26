import { beforeEach, describe, expect, it, vi } from "vitest";
import type { executeInBatches } from "@/db/runBatch";
import { addDays } from "@/shared/experiments/windows";
import { SeoTaskRepository } from "@/server/features/seo-lab/repositories/SeoTaskRepository";
import { SeoTaskService } from "@/server/features/seo-lab/services/SeoTaskService";
import { DropWatchService } from "./DropWatchService";
import { lastSettledDay } from "./HistoryService";

const mocks = vi.hoisted(() => ({
  getPerformance: vi.fn(),
  inspectUrls: vi.fn(),
  publicFetch: vi.fn(),
  readSerps: vi.fn(),
}));
const testDb = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return createAiVisibilityTestDb();
});
vi.mock("cloudflare:workers", () => ({ env: {}, waitUntil: vi.fn() }));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/db/runBatch", () => ({
  DB_BATCH_SIZE: 50,
  runBatch: testDb.runBatch,
  executeInBatches: (
    items: unknown[],
    build: Parameters<typeof executeInBatches<unknown>>[1],
  ) => testDb.runBatch((tx) => items.map((item) => build(tx, item))),
}));
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: {
    getPerformance: mocks.getPerformance,
    inspectUrls: mocks.inspectUrls,
  },
}));
vi.mock("@/server/lib/public-fetch", () => ({
  publicFetch: mocks.publicFetch,
}));
vi.mock("@/server/features/keywords/services/research/serpReads", () => ({
  readSerps: mocks.readSerps,
}));

const PAGE = "https://www.openseo.so/sleeves/";
const last = lastSettledDay();
const first = addDays(last, -2);

type Day = {
  day: string;
  clicks: number;
  impressions: number;
  position: number;
};
const days = (bad: Partial<Day>): Day[] =>
  Array.from({ length: 31 }, (_, i) => ({
    day: addDays(last, i - 30),
    clicks: 20,
    impressions: 400,
    position: 4,
    ...(i >= 28 ? bad : {}),
  }));

/** Stored history plus Google's own answer, for one search on one page. */
async function searchFell(rows: Day[]) {
  // The page also gets steady clicks from elsewhere, so only the search fell.
  await testDb.client.batch([
    ...rows.map((r) => ({
      sql: "INSERT INTO gsc_history_queries (project_id, day, query, clicks, impressions, position) VALUES ('project', ?, 'sleeves', ?, ?, ?)",
      args: [r.day, r.clicks, r.impressions, r.position],
    })),
    ...rows.map((r) => ({
      sql: "INSERT INTO gsc_history_pages (project_id, day, page, clicks, impressions, position) VALUES ('project', ?, 'openseo.so/sleeves', 200, 4000, 4)",
      args: [r.day],
    })),
    {
      sql: "INSERT INTO history_sync_state (project_id, source, oldest_day, newest_day) VALUES ('project', 'gsc', ?, ?)",
      args: [addDays(last, -40), last],
    },
  ]);
  googleSays(rows.map((r) => ({ keys: [r.day, PAGE], ...r })));
}

type GscRow = { keys: string[]; clicks: number; impressions: number };
/** Google's answers: by page or search, and to the check for spam searches. */
const googleSays = (rows: GscRow[], spam: GscRow[] = [], byQuery = rows) =>
  mocks.getPerformance.mockImplementation(
    async (input: {
      dimensions: string[];
      filters: Array<{ operator: string }>;
    }) => ({
      rows:
        input.filters[0]?.operator === "includingRegex"
          ? spam
          : input.dimensions[1] === "query"
            ? byQuery
            : rows,
    }),
  );

const html = (head: string) =>
  new Response(
    `<html><head>${head}</head><body><main><img src="/a.jpg"></main></body></html>`,
  );

const drops = async () =>
  (await SeoTaskRepository.list("project")).filter(
    (t) => t.type === "search_drop",
  );

beforeEach(async () => {
  await testDb.seedProject();
  mocks.inspectUrls.mockResolvedValue({
    results: [{ result: { indexStatusResult: { verdict: "PASS" } } }],
  });
  mocks.publicFetch.mockImplementation(async () =>
    html("<title>Sleeves</title>"),
  );
});

describe("DropWatchService", () => {
  it("files one task with the cause it found, once per drop", async () => {
    await searchFell(days({ clicks: 5, position: 9 }));
    mocks.publicFetch.mockImplementation(async (url: string) =>
      url.endsWith(".jpg")
        ? new Response(null, { status: 404 })
        : html("<title>Home</title><meta name='robots' content='noindex'>"),
    );

    await DropWatchService.runDue();
    await testDb.client.execute(
      "UPDATE history_sync_state SET drops_checked_day = NULL",
    );
    await DropWatchService.runDue();

    const found = await drops();
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      query: "sleeves",
      url: PAGE,
      approval: null,
    });
    const text = found[0]?.evidence.join("\n");
    expect(text).toContain("noindex");
    expect(text).toContain("https://www.openseo.so/a.jpg");
    expect(text).toContain("doesn't mention");
    expect(mocks.readSerps).not.toHaveBeenCalled();
  });

  it("confirms only a few falls per run, to fit Workers Free", async () => {
    await searchFell(days({ clicks: 5, position: 9 }));
    for (const query of ["arm sleeves", "leg sleeves", "red sleeves", "caps"])
      await testDb.client.execute({
        sql: "INSERT INTO gsc_history_queries (project_id, day, query, clicks, impressions, position) SELECT project_id, day, ?, clicks, impressions, position FROM gsc_history_queries WHERE query = 'sleeves'",
        args: [query],
      });
    await DropWatchService.runDue();
    // Three falls, and one look for spam searches.
    expect(mocks.getPerformance).toHaveBeenCalledTimes(4);
    expect(await drops()).toHaveLength(3);
  });

  it("checks a day of history only once", async () => {
    await searchFell(days({ clicks: 5, position: 9 }));
    await DropWatchService.runDue();
    mocks.getPerformance.mockClear();
    await DropWatchService.runDue();
    expect(mocks.getPerformance).not.toHaveBeenCalled();
  });

  it("waits when Google hasn't reported one of the days yet", async () => {
    await searchFell(days({ clicks: 5, position: 9 }));
    await testDb.client.execute({
      sql: "DELETE FROM gsc_history_pages WHERE day = ?",
      args: [last],
    });
    await DropWatchService.runDue();
    expect(await drops()).toEqual([]);
  });

  it("names the page behind a fall of the whole site", async () => {
    const quiz = "https://www.openseo.so/quiz/";
    const rows = days({ clicks: 2, impressions: 80 });
    await searchFell(days({}));
    await testDb.client.batch([
      "UPDATE gsc_history_pages SET clicks = 5",
      ...rows.map((r) => ({
        sql: "INSERT INTO gsc_history_pages (project_id, day, page, clicks, impressions, position) VALUES ('project', ?, 'openseo.so/quiz', ?, ?, 4)",
        args: [r.day, r.clicks, r.impressions],
      })),
    ]);
    googleSays(
      rows.map((r) => ({ keys: [r.day, quiz], ...r })),
      [],
      rows.map((r) => ({
        keys: [r.day, "general quiz"],
        clicks: 0,
        impressions: r.day < first ? 300 : 0,
      })),
    );
    await DropWatchService.runDue();
    const found = await drops();
    expect(found).toHaveLength(1);
    // The address Google shows, not the project's bare domain.
    expect(found[0]).toMatchObject({ url: quiz, query: "general quiz" });
    expect(found[0]?.title).toContain("mostly on /quiz");
    expect(found[0]?.evidence).toContain(
      'Hardly shows any more for "general quiz".',
    );
  });

  it("warns once when Google shows the site for spam searches", async () => {
    await searchFell(days({}));
    googleSays(
      [],
      ["somatoto", "hokitogel"].map((query) => ({
        keys: [query, PAGE],
        clicks: 0,
        impressions: 400,
      })),
    );
    const warnings = async () =>
      (await SeoTaskRepository.list("project")).filter(
        (t) => t.type === "search_spam",
      );
    await DropWatchService.runDue();
    const [warning] = await warnings();
    expect(warning?.evidence).toContain('"somatoto": 400 views');

    // Dismissed means the site really covers this.
    await testDb.client.execute(
      "UPDATE seo_tasks SET status = 'dismissed' WHERE type = 'search_spam'",
    );
    await testDb.client.execute(
      "UPDATE history_sync_state SET drops_checked_day = NULL",
    );
    await DropWatchService.runDue();
    expect(await warnings()).toHaveLength(1);
  });

  it("closes the task by itself once the numbers are back", async () => {
    await searchFell(days({}));
    await SeoTaskRepository.applyPlan(
      "project",
      {
        insert: [
          {
            key: `drop:query:${addDays(first, -5)}:sleeves`,
            category: "onpage",
            type: "search_drop",
            source: "watch",
            title: "Fell",
            detail: "",
            steps: [],
            evidence: [],
            expect: "",
            url: PAGE,
            query: "sleeves",
            priority: 85,
            estClicks: null,
          },
        ],
        refresh: [],
        resolve: [],
        withdraw: [],
      },
      new Date().toISOString(),
    );
    await DropWatchService.runDue();
    expect((await drops())[0]).toMatchObject({
      status: "done",
      autoResolved: true,
    });
  });

  it("pays for Google's live results only after a person approves", async () => {
    await searchFell(days({ clicks: 5, position: 9 }));
    mocks.readSerps.mockResolvedValue([
      {
        status: "completed",
        items: [
          { type: "organic", rank_group: 1, domain: "rival.test", url: "x" },
          {
            type: "organic",
            rank_group: 2,
            domain: "www.openseo.so",
            url: PAGE,
          },
        ],
      },
    ]);
    await DropWatchService.runDue();
    await DropWatchService.runDue();
    const [asked] = await drops();
    expect(asked?.approval).toBe("requested");
    expect(mocks.readSerps).not.toHaveBeenCalled();

    await SeoTaskService.decide("project", asked?.id ?? "", "approved");
    await DropWatchService.runDue();
    await DropWatchService.runDue();
    expect(mocks.readSerps).toHaveBeenCalledTimes(1);
    const [looked] = await drops();
    expect(looked).toMatchObject({ approval: null, proposal: null });
    expect(looked?.evidence.join("\n")).toContain("1. rival.test");
    expect(looked?.evidence.join("\n")).toContain("You are at spot 2");
  });

  it("never pays for an approval of an agent's own proposal", async () => {
    await searchFell(days({ clicks: 5, position: 9 }));
    await DropWatchService.runDue();
    const [task] = await drops();
    const id = task?.id ?? "";
    await SeoTaskService.updateFromAgent({
      projectId: "project",
      id,
      details: { proposal: "New title: Arm sleeves" },
    });
    await SeoTaskService.decide("project", id, "approved");
    await DropWatchService.runDue();
    expect(mocks.readSerps).not.toHaveBeenCalled();
  });
});
