import { useMemo } from "react";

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
  const groups = useMemo(() => {
    const out: { label: string; items: ExtraOption[] }[] = [];
    for (const option of options) {
      const found = out.find((g) => g.label === option.group);
      if (found) found.items.push(option);
      else out.push({ label: option.group, items: [option] });
    }
    return out;
  }, [options]);
  if (options.length === 0) return null;
  const full = chosen.length >= max;
  const toggle = (key: string, on: boolean) =>
    onChange(on ? [...chosen, key] : chosen.filter((k) => k !== key));
  return (
    <fieldset className="o-ws-extra">
      <legend className="mb-1 text-sm font-medium">
        {title} <span className="o-hint">(optional)</span>
      </legend>
      {hint ? <p className="o-hint mb-2">{hint}</p> : null}
      <div className="o-ws-extra-list">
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
