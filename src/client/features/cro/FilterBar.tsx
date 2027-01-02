import { useNavigate } from "@tanstack/react-router";
import type { CroSearch } from "./queries";

// A choice from the address may not be among the options that loaded.
const withChosen = (options: string[], chosen: string | undefined) =>
  chosen && !options.includes(chosen) ? [chosen, ...options] : options;

/** Whose visits, from where and how far back. Kept in the address, so a
 *  filtered view can be shared and the page detail opens with the same one. */
export function FilterBar({
  projectId,
  search,
  countries,
  sources,
}: {
  projectId: string;
  search: CroSearch;
  /** Countries to offer on their own, biggest first. */
  countries: string[];
  sources: string[];
}) {
  const navigate = useNavigate();
  const set = (patch: Partial<CroSearch>) =>
    void navigate({
      to: "/p/$projectId/conversions",
      params: { projectId },
      search: { ...search, ...patch },
      replace: true,
    });
  const visitors = search.visitors ?? "people";
  const named = visitors !== "people" && visitors !== "all";
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      <label className="grid min-w-0 gap-1 text-[12px] text-[var(--o-ink-2)]">
        Visitors
        <select
          className="o-input w-full"
          value={visitors}
          onChange={(event) =>
            set({
              visitors:
                event.target.value === "people"
                  ? undefined
                  : event.target.value,
            })
          }
        >
          <option value="people">Real people (bots and your team out)</option>
          <option value="all">Everything recorded, bots included</option>
          {withChosen(countries, named ? visitors : undefined).map((c) => (
            <option key={c} value={c}>
              Only {c}
            </option>
          ))}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-[12px] text-[var(--o-ink-2)]">
        Source
        <select
          className="o-input w-full"
          value={search.source ?? ""}
          onChange={(event) => set({ source: event.target.value || undefined })}
        >
          <option value="">All sources</option>
          {withChosen(sources, search.source).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-[12px] text-[var(--o-ink-2)]">
        Period
        <select
          className="o-input w-full"
          value={search.days ?? 28}
          onChange={(event) =>
            set({ days: event.target.value === "90" ? 90 : undefined })
          }
        >
          <option value={28}>Last 28 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </label>
    </div>
  );
}
