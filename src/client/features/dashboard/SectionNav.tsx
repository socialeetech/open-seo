/** Jump links for the overview: one row that scrolls sideways on a phone. */
export function SectionNav({
  items,
}: {
  items: { id: string; label: string }[];
}) {
  return (
    <nav className="o-di-nav" aria-label="Dashboard sections">
      {items.map((item) => (
        <a key={item.id} href={`#${item.id}`}>
          {item.label}
        </a>
      ))}
    </nav>
  );
}
