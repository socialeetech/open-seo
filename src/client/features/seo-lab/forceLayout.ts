// A small force layout for the link map: pages repel, linked pages pull
// together, and each section is drawn toward its own corner of the canvas.
// Deterministic (no random numbers) so the picture is the same every visit.

type Point = { x: number; y: number };
type LayoutNode = { id: string; group: string };
type LayoutEdge = { from: string; to: string };

export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 680;
const PADDING = 40;

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export function layoutGraph(
  nodes: LayoutNode[],
  edges: LayoutEdge[],
  iterations = 200,
): Map<string, Point> {
  const n = nodes.length;
  const groups = [...new Set(nodes.map((node) => node.group))];
  const centers = new Map<string, Point>(
    groups.map((group, i) => {
      const angle = (i / Math.max(groups.length, 1)) * Math.PI * 2;
      return [
        group,
        {
          x: MAP_WIDTH / 2 + Math.cos(angle) * MAP_WIDTH * 0.28,
          y: MAP_HEIGHT / 2 + Math.sin(angle) * MAP_HEIGHT * 0.28,
        },
      ];
    }),
  );
  const index = new Map(nodes.map((node, i) => [node.id, i]));
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  nodes.forEach((node, i) => {
    const c = centers.get(node.group) ?? {
      x: MAP_WIDTH / 2,
      y: MAP_HEIGHT / 2,
    };
    xs[i] = c.x + (hash(`${node.id}x`) - 0.5) * 120;
    ys[i] = c.y + (hash(`${node.id}y`) - 0.5) * 120;
  });
  const links = edges.flatMap((edge) => {
    const a = index.get(edge.from);
    const b = index.get(edge.to);
    return a === undefined || b === undefined ? [] : [[a, b] as const];
  });

  const area = MAP_WIDTH * MAP_HEIGHT;
  const k = Math.sqrt(area / Math.max(n, 1)) * 0.6;
  for (let step = 0; step < iterations; step++) {
    const temperature = 1 - step / iterations;
    const dx = new Float64Array(n);
    const dy = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let ex = (xs[i] ?? 0) - (xs[j] ?? 0);
        let ey = (ys[i] ?? 0) - (ys[j] ?? 0);
        let d2 = ex * ex + ey * ey;
        if (d2 < 0.01) {
          ex = hash(`${i}-${j}`) - 0.5;
          ey = hash(`${j}-${i}`) - 0.5;
          d2 = 0.5;
        }
        if (d2 > k * k * 16) continue;
        const force = (k * k) / d2;
        dx[i] = (dx[i] ?? 0) + ex * force;
        dy[i] = (dy[i] ?? 0) + ey * force;
        dx[j] = (dx[j] ?? 0) - ex * force;
        dy[j] = (dy[j] ?? 0) - ey * force;
      }
    }
    for (const [a, b] of links) {
      const ex = (xs[a] ?? 0) - (xs[b] ?? 0);
      const ey = (ys[a] ?? 0) - (ys[b] ?? 0);
      const d = Math.sqrt(ex * ex + ey * ey) || 1;
      const pull = (d * d) / k / d;
      dx[a] = (dx[a] ?? 0) - ex * pull * 0.04;
      dy[a] = (dy[a] ?? 0) - ey * pull * 0.04;
      dx[b] = (dx[b] ?? 0) + ex * pull * 0.04;
      dy[b] = (dy[b] ?? 0) + ey * pull * 0.04;
    }
    nodes.forEach((node, i) => {
      const c = centers.get(node.group);
      if (c) {
        dx[i] = (dx[i] ?? 0) + (c.x - (xs[i] ?? 0)) * 0.08;
        dy[i] = (dy[i] ?? 0) + (c.y - (ys[i] ?? 0)) * 0.08;
      }
    });
    const limit = 30 * temperature + 1;
    for (let i = 0; i < n; i++) {
      const mx = dx[i] ?? 0;
      const my = dy[i] ?? 0;
      const len = Math.sqrt(mx * mx + my * my) || 1;
      const move = Math.min(len, limit) / len;
      xs[i] = (xs[i] ?? 0) + mx * move;
      ys[i] = (ys[i] ?? 0) + my * move;
    }
  }

  // Fit to the canvas.
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    minX = Math.min(minX, xs[i] ?? 0);
    maxX = Math.max(maxX, xs[i] ?? 0);
    minY = Math.min(minY, ys[i] ?? 0);
    maxY = Math.max(maxY, ys[i] ?? 0);
  }
  const scaleX = (MAP_WIDTH - PADDING * 2) / Math.max(maxX - minX, 1);
  const scaleY = (MAP_HEIGHT - PADDING * 2) / Math.max(maxY - minY, 1);
  return new Map(
    nodes.map((node, i) => [
      node.id,
      {
        x: PADDING + ((xs[i] ?? 0) - minX) * scaleX,
        y: PADDING + ((ys[i] ?? 0) - minY) * scaleY,
      },
    ]),
  );
}
