import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Btn, btnClass, Panel, PanelHead } from "@/client/components/optic";
import { saveCroSettings } from "@/serverFunctions/cro";
import { int } from "@/shared/cro/stats";
import { croSiteKey, type CroSearch, type ReadySite } from "./queries";

/** Whose visits these numbers are, before any of them is read. */
export function WhoPanel({ site }: { site: ReadySite }) {
  const { audience, unit, view } = site;
  const kept = audience.countries.filter((c) => c.kept);
  return (
    <Panel labelledBy="cro-who">
      <PanelHead id="cro-who" title="Whose visits these are" />
      <div className="grid gap-2 px-[var(--o-pad)] pb-[var(--o-pad)] text-[13px]">
        <p className="text-[15px]">
          {int(site.steps[0]?.total ?? 0)} visits
          {view.source ? ` from ${view.source}` : ""}, out of{" "}
          {int(audience.recorded)} recorded.
        </p>
        <p className="text-[var(--o-ink-2)]">
          {view.audience === "all"
            ? "Everything Analytics recorded, bots included. Rates can be far off."
            : `Counted: ${kept
                .slice(0, 4)
                .map((c) => c.name)
                .join(
                  ", ",
                )}${kept.length > 4 ? ` and ${kept.length - 4} more` : ""}.${audience.team > 0 ? ` ${int(audience.team)} visits by your own team are left out.` : ""}`}
        </p>
        {unit.tooFew ? (
          <p className="text-[var(--o-ink-2)]">
            There are only {int(site.steps.at(-1)?.total ?? 0)}{" "}
            {site.siteType === "ecommerce" ? "orders" : "leads"}, too few to
            compare pages by. Pages are judged by {unit.many} instead.
            {view.days === 28 ? " Try 90 days for a firmer answer." : ""}
          </p>
        ) : null}
      </div>
    </Panel>
  );
}

export function OpenPage({
  projectId,
  domain,
  search,
}: {
  projectId: string;
  domain: string;
  search: CroSearch;
}) {
  const navigate = useNavigate();
  const [typed, setTyped] = useState("");
  return (
    <Panel labelledBy="cro-open">
      <PanelHead id="cro-open" title="Look closely at one page" />
      <form
        className="flex flex-wrap gap-2 px-[var(--o-pad)] pb-[var(--o-pad)]"
        onSubmit={(event) => {
          event.preventDefault();
          const page = typed.trim();
          if (page)
            void navigate({
              to: "/p/$projectId/conversions",
              params: { projectId },
              search: { ...search, page },
            });
        }}
      >
        <input
          className="o-input min-w-[200px] flex-1"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder={`https://${domain}/your-page`}
          aria-label="Page address"
        />
        <Btn type="submit" variant="primary" disabled={typed.trim() === ""}>
          Diagnose
        </Btn>
      </form>
    </Panel>
  );
}

export function GoalPanel({
  projectId,
  site,
}: {
  projectId: string;
  site: ReadySite;
}) {
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (goalEvent: string | null) =>
      saveCroSettings({ data: { projectId, goalEvent } }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: croSiteKey(projectId) }),
  });
  return (
    <Panel labelledBy="cro-goal">
      <PanelHead id="cro-goal" title="What counts as a conversion" />
      <div className="grid gap-2 px-[var(--o-pad)] pb-[var(--o-pad)] text-[13px]">
        <p>
          Counting visits with:{" "}
          <b className="font-medium">
            {site.goals.join(", ") || "nothing yet"}
          </b>
        </p>
        <select
          className="o-input max-w-[320px]"
          aria-label="Conversion event"
          value={site.setup.goalEvent ?? ""}
          disabled={save.isPending}
          onChange={(event) => save.mutate(event.target.value || null)}
        >
          <option value="">
            {site.siteType === "ecommerce"
              ? "Purchases"
              : "Key events from Analytics"}
          </option>
          {site.events.map((event) => (
            <option key={event} value={event}>
              {event}
            </option>
          ))}
        </select>
      </div>
    </Panel>
  );
}

/** Sources that would make the diagnosis sharper and aren't there yet. */
export function Missing({
  projectId,
  site,
}: {
  projectId: string;
  site: ReadySite;
}) {
  const gaps = [
    ...(!site.setup.clarity.connected
      ? [
          "Microsoft Clarity: dead clicks, angry clicks, scroll depth and errors.",
        ]
      : site.setup.clarity.error
        ? [`Microsoft Clarity: ${site.setup.clarity.error}`]
        : []),
    ...(!site.seen.sections
      ? [
          "The section script: which section people stop at, which buttons they press and the form field they give up on.",
        ]
      : []),
    ...(!site.seen.adQueries
      ? [
          "Google Ads linked to Analytics: which paid searches land on the wrong page.",
        ]
      : []),
    ...(site.siteType === "ecommerce" && !site.seen.marketPrices
      ? [
          "Market prices: Google shows them in Merchant Center for products with a GTIN.",
        ]
      : []),
  ];
  if (gaps.length === 0) return null;
  return (
    <Panel labelledBy="cro-missing">
      <PanelHead id="cro-missing" title="What we can't see yet" />
      <div className="grid gap-3 px-[var(--o-pad)] pb-[var(--o-pad)] text-[13px]">
        <ul className="grid gap-1 text-[var(--o-ink-2)]">
          {gaps.map((gap) => (
            <li key={gap}>- {gap}</li>
          ))}
        </ul>
        <div>
          <Link
            to="/p/$projectId/settings/integrations"
            params={{ projectId }}
            className={btnClass("secondary", "sm")}
          >
            Set these up
          </Link>
        </div>
      </div>
    </Panel>
  );
}
