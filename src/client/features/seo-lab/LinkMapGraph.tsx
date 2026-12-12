import { useMemo } from "react";
import type { GraphEdge, GraphNode } from "@/shared/site-map/linkGraph";
import { layoutGraph, MAP_HEIGHT, MAP_WIDTH } from "./forceLayout";
import { ROLE_COLORS, ROLE_LABELS } from "./pageLabels";

/** The site as a picture: one dot per page, sized by how many pages link to
 *  it, one line per link. Click a dot to see what links in and out. */
export function LinkMapGraph({
  nodes,
  edges,
  selected,
  onSelect,
}: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selected: string | null;
  onSelect: (url: string | null) => void;
}) {
  const layout = useMemo(
    () =>
      layoutGraph(
        nodes.map((n) => ({ id: n.url, group: n.section })),
        edges.map((e) => ({ from: e.from, to: e.to })),
      ),
    [nodes, edges],
  );
  const labels = useMemo(() => {
    const sums = new Map<string, { x: number; y: number; count: number }>();
    for (const node of nodes) {
      const point = layout.get(node.url);
      if (!point) continue;
      const sum = sums.get(node.section) ?? { x: 0, y: 0, count: 0 };
      sums.set(node.section, {
        x: sum.x + point.x,
        y: sum.y + point.y,
        count: sum.count + 1,
      });
    }
    return [...sums]
      .filter(([, sum]) => sum.count >= 4)
      .map(([section, sum]) => ({
        section,
        x: sum.x / sum.count,
        y: sum.y / sum.count,
      }));
  }, [nodes, layout]);
  const neighbours = useMemo(() => {
    if (!selected) return null;
    const set = new Set<string>([selected]);
    for (const e of edges) {
      if (e.from === selected) set.add(e.to);
      if (e.to === selected) set.add(e.from);
    }
    return set;
  }, [selected, edges]);

  return (
    <svg
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      className="w-full rounded border border-[var(--o-line)] bg-[var(--o-bg)]"
      role="img"
      aria-label="Map of how the site's pages link to each other"
      onClick={() => onSelect(null)}
    >
      {labels.map((label) => (
        <text
          key={label.section}
          x={label.x}
          y={label.y}
          textAnchor="middle"
          fontSize="22"
          fill="currentColor"
          opacity="0.12"
          fontWeight="700"
        >
          {label.section}
        </text>
      ))}
      {edges.map((edge) => {
        const a = layout.get(edge.from);
        const b = layout.get(edge.to);
        if (!a || !b) return null;
        const touches = edge.from === selected || edge.to === selected;
        return (
          <line
            key={`${edge.from}>${edge.to}`}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={touches ? "#2563eb" : "#94a3b8"}
            strokeWidth={touches ? 1.4 : 0.5}
            opacity={selected ? (touches ? 0.9 : 0.05) : 0.22}
          />
        );
      })}
      {nodes.map((node) => {
        const point = layout.get(node.url);
        if (!point) return null;
        const dim = neighbours !== null && !neighbours.has(node.url);
        return (
          <circle
            key={node.url}
            cx={point.x}
            cy={point.y}
            r={3.5 + Math.sqrt(node.inbound) * 2.2}
            fill={ROLE_COLORS[node.role]}
            stroke={node.url === selected ? "#111827" : "#fff"}
            strokeWidth={node.url === selected ? 2.5 : 0.8}
            opacity={dim ? 0.15 : 1}
            className="cursor-pointer"
            onClick={(event) => {
              event.stopPropagation();
              onSelect(node.url);
            }}
          >
            <title>{`${node.title} (${ROLE_LABELS[node.role]}, ${node.inbound} in, ${node.outbound} out)`}</title>
          </circle>
        );
      })}
    </svg>
  );
}
