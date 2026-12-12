import { useState } from "react";
import { GlobeIcon } from "@phosphor-icons/react";
import { Panel, PanelHead, Spinner } from "@/client/components/optic";
import { FindingList } from "@/client/features/local-seo/LocalAuditPanel";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { placesFromAddress } from "@/shared/local-intel/keywords";
import type { LocalExtras } from "./useLocalExtras";
import { useLocalSetupActions } from "./useLocalSetup";

const splitAreas = (text: string) => [
  ...new Set(
    text
      .split(/[\n,]/)
      .map((p) => p.trim())
      .filter(Boolean),
  ),
];

const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

function Form({
  projectId,
  trackerId,
  extras,
}: {
  projectId: string;
  trackerId: string;
  extras: LocalExtras;
}) {
  const { setup, tracker, location } = extras;
  const { saveSettings } = useLocalSetupActions(projectId, trackerId);
  const initial = setup?.settings;
  const [type, setType] = useState(initial?.businessType ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [website, setWebsite] = useState(initial?.website ?? "");
  const [areas, setAreas] = useState((initial?.serviceAreas ?? []).join("\n"));
  const guessed = placesFromAddress(
    tracker?.address ?? location?.address ?? null,
  );
  return (
    <Panel>
      <PanelHead title="About this business" />
      <p className="o-hint mb-3">
        Things Google doesn't tell us. They feed the keyword ideas, the AI
        prompts, the directory check and the searches counted as local. Anything
        left empty is guessed from the Business Profile where possible.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-[13px]">
          What kind of business is it?
          <input
            className="o-input"
            placeholder={location?.primaryCategory?.name ?? "dental clinic"}
            value={type}
            onChange={(e) => setType(e.target.value)}
          />
        </label>
        <label className="grid gap-1 text-[13px]">
          Phone number customers call
          <input
            className="o-input"
            placeholder={location?.phone ?? "+91 98250 12345"}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
        <label className="grid gap-1 text-[13px]">
          Website
          <input
            className="o-input"
            placeholder={location?.website ?? "https://example.com"}
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </label>
        <label className="grid gap-1 text-[13px]">
          Places it serves (one per line)
          <textarea
            className="o-input min-h-[88px]"
            placeholder={guessed.join("\n")}
            value={areas}
            onChange={(e) => setAreas(e.target.value)}
          />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="o-btn o-sm o-btn-primary"
          disabled={saveSettings.isPending}
          onClick={() =>
            saveSettings.mutate({
              businessType: orNull(type),
              phone: orNull(phone),
              website: orNull(website),
              serviceAreas: splitAreas(areas),
            })
          }
        >
          {saveSettings.isPending ? <Spinner /> : "Save"}
        </button>
        {guessed.length > 0 && areas.trim() === "" ? (
          <button
            type="button"
            className="o-btn o-sm o-btn-secondary"
            onClick={() => setAreas(guessed.join("\n"))}
          >
            Use {guessed.join(" and ")} from the address
          </button>
        ) : null}
        {saveSettings.isSuccess ? <span className="o-hint">Saved.</span> : null}
        {saveSettings.isError ? (
          <span className="o-status-error">
            {getStandardErrorMessage(saveSettings.error)}
          </span>
        ) : null}
      </div>
    </Panel>
  );
}

function WebsiteCheck({ extras }: { extras: LocalExtras }) {
  const { siteCheck, site, website } = extras;
  return (
    <Panel>
      <PanelHead title="Website check" />
      <p className="o-hint mb-2">
        Reads the homepage once (free) and checks it names the business, the
        address and the services, and has the markup Google reads for local
        businesses. Its findings become tasks.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="o-btn o-sm o-btn-secondary"
          disabled={siteCheck.isPending}
          onClick={() => siteCheck.mutate(website ?? undefined)}
        >
          {siteCheck.isPending ? <Spinner /> : <GlobeIcon size={14} />}
          {site ? "Check again" : "Check the website"}
        </button>
        <span className="o-hint">
          {website ?? "Uses the project's domain."}
        </span>
      </div>
      {siteCheck.isError ? (
        <p className="o-status-error mt-2">
          {getStandardErrorMessage(siteCheck.error)}
        </p>
      ) : null}
      {site ? (
        site.findings.length === 0 ? (
          <p className="o-hint mt-2">Nothing to fix on {site.website}.</p>
        ) : (
          <div className="mt-2">
            <FindingList findings={site.findings} />
          </div>
        )
      ) : null}
    </Panel>
  );
}

/** What the team knows that Google doesn't, plus the website check. */
export function SetupTab({
  projectId,
  trackerId,
  extras,
}: {
  projectId: string;
  trackerId: string;
  extras: LocalExtras;
}) {
  if (!extras.setup) return <p className="o-hint">Loading...</p>;
  return (
    <div className="grid gap-4">
      <Form projectId={projectId} trackerId={trackerId} extras={extras} />
      <WebsiteCheck extras={extras} />
    </div>
  );
}
