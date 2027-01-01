import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { z } from "zod";
import { CroRepository } from "@/server/features/cro/CroRepository";
import { AppError, describeError } from "@/server/lib/errors";
import { getRequiredEnvValue } from "@/server/lib/runtime-env";
import type { Behaviour } from "@/shared/cro/types";
import { addDays } from "@/shared/experiments/windows";
import { pageKey } from "@/shared/page-key";

// Microsoft Clarity's Data Export API: free, ten requests per project a day,
// and only the last one to three days. One request a day, split by page and
// device, is stored here so a month can be read.

const ENDPOINT =
  "https://www.clarity.ms/export-data/api/v1/project-live-insights";
const TIMEOUT_MS = 20_000;
const WINDOW_DAYS = 28;
const today = () => new Date().toISOString().slice(0, 10);

// Numbers come as text in some fields and as numbers in others.
const number = z.coerce.number().catch(0);
const rowSchema = z.looseObject({
  Url: z.string().nullish(),
  URL: z.string().nullish(),
  Device: z.string().nullish(),
});
const answerSchema = z.array(
  z.object({ metricName: z.string(), information: z.array(rowSchema) }),
);

class ClarityError extends Error {}

async function readClarity(token: string, days: 1 | 3) {
  const response = await fetch(
    `${ENDPOINT}?numOfDays=${days}&dimension1=URL&dimension2=Device`,
    {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  );
  if (response.status === 401 || response.status === 403)
    throw new ClarityError(
      "Clarity didn't accept the token. Create a new one in Clarity under Settings, Data Export.",
    );
  if (response.status === 429)
    throw new ClarityError(
      "Clarity allows ten reads a day and they are used up. It will be tried again tomorrow.",
    );
  if (!response.ok)
    throw new ClarityError(
      `Clarity answered with an error (${response.status}).`,
    );
  const parsed = answerSchema.safeParse(await response.json());
  if (!parsed.success)
    throw new ClarityError("Clarity's answer had a shape we can't read.");
  return parsed.data;
}

type Day = Omit<
  Parameters<typeof CroRepository.saveClarityDay>[2][number],
  "projectId" | "day"
>;

/** One row per page and device, whatever query strings the addresses carry. */
export function clarityRows(answer: z.infer<typeof answerSchema>): Day[] {
  const rows = new Map<string, Day>();
  const metric = (name: string) =>
    answer.find((m) => m.metricName.replace(/\s/g, "") === name)?.information ??
    [];
  const spot = (row: z.infer<typeof rowSchema>) => {
    const url = row.Url ?? row.URL ?? "";
    return {
      page: pageKey(url),
      device: row.Device ?? "Other",
      id: `${url}\n${row.Device ?? "Other"}`,
    };
  };
  const visits = new Map<string, number>();
  for (const row of metric("Traffic")) {
    const { page, device, id } = spot(row);
    const sessions = Math.round(number.parse(row["totalSessionCount"]));
    if (!page || sessions <= 0) continue;
    visits.set(id, sessions);
    const key = `${page}\n${device}`;
    const day = rows.get(key) ?? {
      page,
      device,
      sessions: 0,
      dead: 0,
      rage: 0,
      quickBack: 0,
      scriptError: 0,
      scrollDepth: null,
    };
    day.sessions += sessions;
    rows.set(key, day);
  }
  const each = (
    name: string,
    apply: (day: Day, row: z.infer<typeof rowSchema>, sessions: number) => void,
  ) => {
    for (const row of metric(name)) {
      const { page, device, id } = spot(row);
      const day = rows.get(`${page}\n${device}`);
      const sessions = visits.get(id);
      if (day && sessions) apply(day, row, sessions);
    }
  };
  // Given as the percentage of visits that had at least one.
  for (const [name, field] of [
    ["DeadClickCount", "dead"],
    ["RageClickCount", "rage"],
    ["QuickbackClick", "quickBack"],
    ["ScriptErrorCount", "scriptError"],
  ] as const)
    each(name, (day, row, sessions) => {
      day[field] +=
        (number.parse(row["sessionsWithMetricPercentage"]) / 100) * sessions;
    });
  each("ScrollDepth", (day, row, sessions) => {
    day.scrollDepth =
      (day.scrollDepth ?? 0) +
      ((number.parse(row["averageScrollDepth"]) / 100) * sessions) /
        day.sessions;
  });
  return [...rows.values()];
}

async function store(projectId: string, token: string, days: 1 | 3) {
  const rows = clarityRows(await readClarity(token, days));
  const day = today();
  await CroRepository.saveClarityDay(
    projectId,
    day,
    rows.map((row) => ({ ...row, projectId, day })),
  );
  return rows.length;
}

/** Checks the token by reading the last three days with it. */
async function connect(projectId: string, token: string) {
  const key = await getRequiredEnvValue("BETTER_AUTH_SECRET");
  let pages: number;
  try {
    pages = await store(projectId, token, 3);
  } catch (error) {
    throw new AppError(
      "VALIDATION_ERROR",
      error instanceof ClarityError
        ? error.message
        : "Clarity couldn't be reached. Try again in a minute.",
    );
  }
  await CroRepository.saveSettings(projectId, {
    clarityToken: await symmetricEncrypt({ key, data: token }),
    claritySyncedDay: today(),
    clarityError: null,
  });
  return { pages };
}

async function disconnect(projectId: string) {
  await CroRepository.saveSettings(projectId, {
    clarityToken: null,
    claritySyncedDay: null,
    clarityError: null,
  });
}

/** One project per scheduled run. The day is marked first, so a token that
 *  stopped working costs one request a day. */
async function syncDue() {
  const due = await CroRepository.nextClarityDue(today());
  if (!due?.token) return;
  await CroRepository.saveSettings(due.projectId, {
    claritySyncedDay: today(),
  });
  try {
    const key = await getRequiredEnvValue("BETTER_AUTH_SECRET");
    await store(
      due.projectId,
      await symmetricDecrypt({ key, data: due.token }),
      1,
    );
    await CroRepository.saveSettings(due.projectId, { clarityError: null });
  } catch (error) {
    console.error("[cro] Clarity read failed:", describeError(error));
    await CroRepository.saveSettings(due.projectId, {
      clarityError:
        error instanceof ClarityError
          ? error.message
          : "Clarity couldn't be read today.",
    });
  }
}

/** What Clarity saw over the last four weeks, for the site or one page. */
async function getBehaviour(
  projectId: string,
  page?: string,
): Promise<Behaviour[]> {
  const rows = await CroRepository.clarityPages(
    projectId,
    addDays(today(), -WINDOW_DAYS),
    page,
  );
  return rows.flatMap((r) => {
    const sessions = Number(r.sessions);
    if (sessions <= 0) return [];
    return [
      {
        page: r.page,
        sessions,
        dead: Number(r.dead) / sessions,
        rage: Number(r.rage) / sessions,
        quickBack: Number(r.quickBack) / sessions,
        scriptError: Number(r.scriptError) / sessions,
        scrollDepth:
          r.scrollWeight === null ? null : Number(r.scrollWeight) / sessions,
      },
    ];
  });
}

export const ClarityService = { connect, disconnect, syncDue, getBehaviour };
