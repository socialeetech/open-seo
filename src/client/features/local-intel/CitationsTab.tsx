import { useState } from "react";
import { Panel, PanelHead, Spinner } from "@/client/components/optic";
import {
  BING_PLACES_STEPS,
  CITATION_STATUSES,
  directoriesFor,
  napMismatches,
  type Citation,
  type CitationStatus,
  type Directory,
  type Nap,
} from "@/shared/local-intel/citations";
import type { LocalExtras } from "./useLocalExtras";
import { useLocalSetupActions, type CitationForm } from "./useLocalSetup";

const STATUS_LABEL: Record<CitationStatus, string> = {
  unknown: "Not checked",
  listed: "Listed",
  claimed: "Listed and claimed",
  missing: "Not listed",
};

const blank = (v: string) => (v.trim() === "" ? null : v.trim());

function Row({
  directory,
  saved,
  truth,
  onSave,
  saving,
}: {
  directory: Directory;
  saved: Citation | null;
  truth: Nap;
  onSave: (form: CitationForm) => void;
  saving: boolean;
}) {
  const [status, setStatus] = useState<CitationStatus>(
    saved?.status ?? "unknown",
  );
  const [url, setUrl] = useState(saved?.listingUrl ?? "");
  const [name, setName] = useState(saved?.nameShown ?? "");
  const [address, setAddress] = useState(saved?.addressShown ?? "");
  const [phone, setPhone] = useState(saved?.phoneShown ?? "");
  const present = status === "listed" || status === "claimed";
  const mismatches = saved ? napMismatches(truth, [saved]) : [];
  const dirty =
    status !== (saved?.status ?? "unknown") ||
    url !== (saved?.listingUrl ?? "") ||
    name !== (saved?.nameShown ?? "") ||
    address !== (saved?.addressShown ?? "") ||
    phone !== (saved?.phoneShown ?? "");
  return (
    <li className="py-3 text-[13px]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{directory.name}</span>
        <span className="text-[var(--o-ink-3)]">{directory.note}</span>
        {mismatches.length > 0 ? (
          <span className="o-chip" title="Details differ from the profile">
            {mismatches.map((m) => m.field).join(", ")} differ
          </span>
        ) : null}
        <span className="flex-1" />
        <select
          className="o-input"
          aria-label={`Status on ${directory.name}`}
          value={status}
          onChange={(e) => {
            const next = e.target.value;
            if (
              next === "unknown" ||
              next === "listed" ||
              next === "claimed" ||
              next === "missing"
            )
              setStatus(next);
          }}
        >
          {CITATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="o-btn o-sm o-btn-secondary"
          disabled={!dirty || saving}
          onClick={() =>
            onSave({
              directory: directory.id,
              status,
              listingUrl: present ? blank(url) : null,
              nameShown: present ? blank(name) : null,
              addressShown: present ? blank(address) : null,
              phoneShown: present ? blank(phone) : null,
              notes: null,
            })
          }
        >
          {saving ? <Spinner /> : "Save"}
        </button>
      </div>
      {present ? (
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          <input
            className="o-input"
            placeholder="Link to the listing"
            aria-label={`${directory.name} listing link`}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <input
            className="o-input"
            placeholder="Name it shows"
            aria-label={`${directory.name} name shown`}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className="o-input"
            placeholder="Address it shows"
            aria-label={`${directory.name} address shown`}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <input
            className="o-input"
            placeholder="Phone it shows"
            aria-label={`${directory.name} phone shown`}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
      ) : null}
    </li>
  );
}

/** Where the business is listed, by hand, with a check that the details agree. */
export function CitationsTab({
  projectId,
  trackerId,
  extras,
}: {
  projectId: string;
  trackerId: string;
  extras: LocalExtras;
}) {
  const { setup, truth, category } = extras;
  const { saveCitation } = useLocalSetupActions(projectId, trackerId);
  if (!setup || !truth) return <p className="o-hint">Loading...</p>;
  const byDirectory = new Map(setup.citations.map((c) => [c.directory, c]));
  const directories = directoriesFor(category);
  const present = setup.citations.filter(
    (c) => c.status === "listed" || c.status === "claimed",
  ).length;
  return (
    <div className="grid gap-4">
      <Panel>
        <PanelHead title="What every listing should say" />
        <dl className="grid gap-1 text-[13px]">
          <div className="flex gap-2">
            <dt className="w-16 text-[var(--o-ink-3)]">Name</dt>
            <dd>{truth.name}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-16 text-[var(--o-ink-3)]">Address</dt>
            <dd>{truth.address ?? "Not known"}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-16 text-[var(--o-ink-3)]">Phone</dt>
            <dd>{truth.phone ?? "Add it in Setup"}</dd>
          </div>
        </dl>
        <p className="o-hint mt-2">
          Google compares what other sites say about the business with its own
          record. When they agree it trusts the address more. We can't read
          directories for you, so check each one yourself and mark it here. If
          the details differ, the Tasks tab says what to fix. {present} of{" "}
          {directories.length} marked present.
        </p>
      </Panel>
      <Panel>
        <PanelHead
          title="Bing Places"
          count={STATUS_LABEL[byDirectory.get("bing")?.status ?? "unknown"]}
        />
        <p className="o-hint mb-2">
          Feeds Bing, Copilot and other apps that use Bing's data. Few
          businesses claim it, so it's an easy gap to close. Bing has no way for
          us to read the listing, so do it by hand and mark it in the list
          below.
        </p>
        <ol className="grid list-decimal gap-1 pl-5 text-[13px]">
          {BING_PLACES_STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </Panel>
      <Panel>
        <PanelHead title="Directories" count={directories.length} />
        <ul className="divide-y divide-[var(--o-line)]">
          {directories.map((d) => (
            <Row
              key={`${d.id}:${byDirectory.get(d.id)?.status ?? "unknown"}`}
              directory={d}
              saved={byDirectory.get(d.id) ?? null}
              truth={truth}
              saving={
                saveCitation.isPending &&
                saveCitation.variables?.directory === d.id
              }
              onSave={(form) => saveCitation.mutate(form)}
            />
          ))}
        </ul>
        {saveCitation.isError ? (
          <p className="o-status-error mt-2">Couldn't save that. Try again.</p>
        ) : null}
      </Panel>
    </div>
  );
}
