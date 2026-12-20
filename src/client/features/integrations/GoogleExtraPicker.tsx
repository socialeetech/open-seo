import { useMemo, useState } from "react";

const MANY = 12;

export type ExtraOption = {
  /** Unique across every option. */
  key: string;
  /** What the option is listed under, usually the Google account. */
  group: string;
  name: string;
  detail?: string;
};

/**
 * "Also include": a checklist for adding more properties or profiles beside
 * the main one. Shared by Search Console, Analytics and Business Profile.
 */
export function GoogleExtraPicker({
  options,
  chosen,
  onChange,
  max,
  title = "Also include",
  hint,
}: {
  options: ExtraOption[];
  chosen: string[];
  onChange: (next: string[]) => void;
  max: number;
  title?: string;
  hint?: string;
}) {
  const [find, setFind] = useState("");
  const many = options.length > MANY;
  const shown = useMemo(() => {
    const needle = find.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((o) =>
      `${o.name} ${o.detail ?? ""}`.toLowerCase().includes(needle),
    );
  }, [options, find]);
  const groups = useMemo(() => {
    const out: { label: string; items: ExtraOption[] }[] = [];
    for (const option of shown) {
      const found = out.find((g) => g.label === option.group);
      if (found) found.items.push(option);
      else out.push({ label: option.group, items: [option] });
    }
    return out;
  }, [shown]);
  if (options.length === 0) return null;
  const full = chosen.length >= max;
  const toggle = (key: string, on: boolean) =>
    onChange(on ? [...chosen, key] : chosen.filter((k) => k !== key));
  // Brands with hundreds of stores: tick everything the search shows in one go.
  const addShown = () => {
    const room = max - chosen.length;
    const add = shown
      .map((o) => o.key)
      .filter((key) => !chosen.includes(key))
      .slice(0, room);
    onChange([...chosen, ...add]);
  };
  const clearShown = () => {
    const drop = new Set(shown.map((o) => o.key));
    onChange(chosen.filter((key) => !drop.has(key)));
  };
  return (
    <fieldset className="o-ws-extra">
      <legend className="mb-1 text-sm font-medium">
        {title} <span className="o-hint">(optional)</span>
      </legend>
      {hint ? <p className="o-hint mb-2">{hint}</p> : null}
      {many ? (
        <div className="o-ws-extra-tools">
          <input
            type="search"
            className="o-input"
            value={find}
            placeholder="Search by name or city"
            aria-label="Search the list"
            onChange={(event) => setFind(event.currentTarget.value)}
          />
          <button
            type="button"
            className="o-btn o-btn-quiet o-sm"
            disabled={full || shown.length === 0}
            onClick={addShown}
          >
            {find ? `Add the ${shown.length} shown` : "Add all"}
          </button>
          <button
            type="button"
            className="o-btn o-btn-quiet o-sm"
            disabled={chosen.length === 0}
            onClick={clearShown}
          >
            {find ? "Clear the shown" : "Clear all"}
          </button>
        </div>
      ) : null}
      <div
        className={many ? "o-ws-extra-list o-ws-extra-tall" : "o-ws-extra-list"}
      >
        {shown.length === 0 ? (
          <p className="o-hint p-2">Nothing matches that search.</p>
        ) : null}
        {groups.map((group) => (
          <div key={group.label}>
            {groups.length > 1 ? (
              <p className="o-ws-extra-group">{group.label}</p>
            ) : null}
            {group.items.map((item) => {
              const checked = chosen.includes(item.key);
              return (
                <label key={item.key} className="o-ws-pick">
                  <span className="o-cbx">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!checked && full}
                      onChange={(event) =>
                        toggle(item.key, event.currentTarget.checked)
                      }
                    />
                    <span />
                  </span>
                  <span className="min-w-0">
                    <span className="block break-words">{item.name}</span>
                    {item.detail ? (
                      <span className="block text-xs text-muted-foreground">
                        {item.detail}
                      </span>
                    ) : null}
                  </span>
                </label>
              );
            })}
          </div>
        ))}
      </div>
      <p className="o-hint mt-1">
        {chosen.length} of {max} added
        {full ? ". Untick one to add another." : ""}
      </p>
    </fieldset>
  );
}
