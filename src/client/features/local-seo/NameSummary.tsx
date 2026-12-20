const SHOWN = 3;

/** A few names, then "and 97 more" that opens the full list. Brands with
 *  hundreds of stores would otherwise get a wall of text. */
export function NameSummary({
  names,
  label,
}: {
  names: string[];
  label: string;
}) {
  if (names.length === 0) return null;
  if (names.length <= SHOWN)
    return (
      <p>
        {label} <b>{names.join(", ")}</b>
      </p>
    );
  return (
    <details>
      <summary className="cursor-pointer">
        {label} <b>{names.length} profiles</b>, including{" "}
        {names.slice(0, SHOWN).join(", ")}
      </summary>
      <ul className="o-ws-extra-list mt-1 list-disc pl-6">
        {names.map((name, index) => (
          <li key={`${index}-${name}`}>{name}</li>
        ))}
      </ul>
    </details>
  );
}
