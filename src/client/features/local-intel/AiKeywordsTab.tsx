import { useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Panel, PanelHead, Spinner } from "@/client/components/optic";
import { CopyButton } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { updateLocalKeywords } from "@/serverFunctions/local-seo";
import { napMismatches } from "@/shared/local-intel/citations";
import {
  keywordIdeas,
  servicesFromKeywords,
} from "@/shared/local-intel/keywords";
import {
  localPrompts,
  PROMPT_KIND_LABEL,
  type PromptKind,
} from "@/shared/local-intel/prompts";
import {
  aiReadiness,
  type ReadinessStatus,
} from "@/shared/local-intel/readiness";
import { MAX_LOCAL_KEYWORDS } from "@/types/schemas/local-seo";
import type { LocalExtras } from "./useLocalExtras";
import type { LocalIntelState } from "./useLocalIntel";
import { localIntelQuery } from "./useLocalIntel";
import { localSetupQuery } from "./useLocalSetup";

const KIND_ORDER: PromptKind[] = [
  "discover",
  "service",
  "price",
  "compare",
  "trust",
];
const MAX_RIVALS = 2;

const DOT: Record<ReadinessStatus, string> = {
  ok: "bg-[#15803d]",
  todo: "bg-[#dc2626]",
  unknown: "bg-[var(--o-ink-3)]",
};

function Readiness({ extras }: { extras: LocalExtras }) {
  const { profile, reviewStats, setup, truth, siteFindings, organic } = extras;
  const items = aiReadiness({
    highProfileFindings: profile.findings
      ? profile.findings.filter((f) => f.severity === "high").length
      : null,
    reviews: reviewStats,
    listings:
      setup && truth
        ? {
            present: setup.citations.filter(
              (c) => c.status === "listed" || c.status === "claimed",
            ).length,
            mismatches: napMismatches(truth, setup.citations).length,
          }
        : null,
    highSiteFindings: siteFindings
      ? siteFindings.filter((f) => f.severity === "high").length
      : null,
    localQueries: organic ? organic.queries.length : null,
  });
  return (
    <Panel>
      <PanelHead title="Would an AI assistant trust this business?" />
      <p className="o-hint mb-2">
        Assistants lean on what people lean on: a full profile, recent reviews
        that get answered, the same details everywhere, and a site that says
        what the business does and where. There's no switch or file for this
        that Google or the others have documented, so this is the groundwork.
      </p>
      <ul className="grid gap-1.5 text-[13px]">
        {items.map((i) => (
          <li key={i.id} className="flex gap-2">
            <span
              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[i.status]}`}
              aria-hidden
            />
            <span>
              <span className="font-medium">{i.label}.</span>{" "}
              <span className="text-[var(--o-ink-2)]">{i.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Prompts({ prompts }: { prompts: ReturnType<typeof localPrompts> }) {
  return (
    <Panel>
      <PanelHead
        title="Questions to ask AI assistants"
        count={prompts.length}
        actions={
          <CopyButton
            value={prompts.map((p) => p.prompt).join("\n")}
            label="Copy all"
            successMessage="Prompts copied."
          />
        }
      />
      <p className="o-hint mb-2">
        Put these to ChatGPT, Gemini, Perplexity and Google's AI mode, and note
        whether the business is named, and who is named instead. Every few weeks
        is enough: answers shift. To track them over time, add them to the AI
        visibility tracker.
      </p>
      {KIND_ORDER.map((kind) => {
        const list = prompts.filter((p) => p.kind === kind);
        if (list.length === 0) return null;
        return (
          <div key={kind} className="mb-3">
            <h3 className="mb-1 text-[12px] font-medium text-[var(--o-ink-2)]">
              {PROMPT_KIND_LABEL[kind]}
            </h3>
            <ul className="divide-y divide-[var(--o-line)]">
              {list.map((p) => (
                <li
                  key={p.prompt}
                  className="flex items-center gap-2 py-1.5 text-[13px]"
                >
                  <span className="flex-1">{p.prompt}</span>
                  <CopyButton
                    value={p.prompt}
                    label="Copy"
                    iconOnly
                    ariaLabel={`Copy: ${p.prompt}`}
                    successMessage="Copied."
                  />
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </Panel>
  );
}

function Ideas({
  projectId,
  trackerId,
  extras,
  gridSize,
  services,
}: {
  projectId: string;
  trackerId: string;
  extras: LocalExtras;
  gridSize: number;
  services: string[];
}) {
  const queryClient = useQueryClient();
  const existing = useMemo(() => extras.setup?.keywords ?? [], [extras.setup]);
  const ideas = useMemo(
    () =>
      keywordIdeas({
        category: extras.category,
        services,
        places: extras.places,
        existing,
      }),
    [extras.category, services, extras.places, existing],
  );
  const add = useMutation({
    mutationFn: (keyword: string) =>
      updateLocalKeywords({
        data: { projectId, trackerId, keywords: [...existing, keyword] },
      }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: localSetupQuery(projectId, trackerId).queryKey,
        }),
        queryClient.invalidateQueries({
          queryKey: localIntelQuery(projectId, trackerId).queryKey,
        }),
      ]),
  });
  const full = existing.length >= MAX_LOCAL_KEYWORDS;
  return (
    <Panel>
      <PanelHead
        title="Keywords worth tracking on the map"
        count={ideas.length}
      />
      <p className="o-hint mb-2">
        Built from the business type, the services in the keywords you already
        track and the places it serves. Adding one costs nothing now, but every
        keyword adds {gridSize * gridSize} map searches to each future check, so
        the next check costs more. Tracking {existing.length} of{" "}
        {MAX_LOCAL_KEYWORDS}.
      </p>
      {ideas.length === 0 ? (
        <p className="o-hint">
          Nothing to suggest yet. Add the business type and places in Setup.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--o-line)]">
          {ideas.map((idea) => (
            <li
              key={idea.keyword}
              className="flex flex-wrap items-center gap-2 py-1.5 text-[13px]"
            >
              <span className="font-medium">{idea.keyword}</span>
              <span className="flex-1 text-[var(--o-ink-3)]">
                {idea.reason}
              </span>
              <button
                type="button"
                className="o-btn o-sm o-btn-secondary"
                disabled={full || add.isPending}
                onClick={() => add.mutate(idea.keyword)}
              >
                {add.isPending && add.variables === idea.keyword ? (
                  <Spinner />
                ) : (
                  "Track it"
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {add.isError ? (
        <p className="o-status-error mt-2">
          {getStandardErrorMessage(add.error)}
        </p>
      ) : null}
    </Panel>
  );
}

/** How ready the business is for AI answers, what to ask them, and what to track. */
export function AiKeywordsTab({
  projectId,
  trackerId,
  extras,
  state,
}: {
  projectId: string;
  trackerId: string;
  extras: LocalExtras;
  state: LocalIntelState;
}) {
  const services = useMemo(
    () =>
      servicesFromKeywords({
        keywords: extras.setup?.keywords ?? [],
        places: extras.places,
        category: extras.category,
      }),
    [extras.setup, extras.places, extras.category],
  );
  const rivals = (state.analysis?.league.rivals ?? [])
    .slice(0, MAX_RIVALS)
    .map((r) => r.title);
  const prompts = localPrompts({
    brand: extras.tracker?.title ?? "the business",
    category: extras.category,
    services,
    places: extras.places,
    rivals,
  });
  return (
    <div className="grid gap-4">
      <Readiness extras={extras} />
      <Prompts prompts={prompts} />
      <Ideas
        projectId={projectId}
        trackerId={trackerId}
        extras={extras}
        gridSize={extras.tracker?.gridSize ?? 3}
        services={services}
      />
    </div>
  );
}
