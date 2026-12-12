import { describe, expect, it } from "vitest";
import { layoutGraph, MAP_HEIGHT, MAP_WIDTH } from "./forceLayout";

type Spot = { x: number; y: number } | undefined;
const dist = (a: Spot, b: Spot) =>
  Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0));

describe("layoutGraph", () => {
  const nodes = Array.from({ length: 30 }, (_, i) => ({
    id: `p${i}`,
    group: i < 15 ? "a" : "b",
  }));
  const edges = nodes.slice(1, 15).map((n) => ({ from: "p0", to: n.id }));

  it("puts every page inside the canvas, the same way each time", () => {
    const first = layoutGraph(nodes, edges, 60);
    const second = layoutGraph(nodes, edges, 60);
    expect(first.size).toBe(30);
    for (const [id, point] of first) {
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThanOrEqual(MAP_WIDTH);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(MAP_HEIGHT);
      expect(second.get(id)).toEqual(point);
    }
  });

  it("keeps a hub nearer its pages than the other section", () => {
    const layout = layoutGraph(nodes, edges, 120);
    const hub = layout.get("p0");
    const near = layout.get("p5");
    const far = layout.get("p25");
    expect(dist(hub, near)).toBeLessThan(dist(hub, far));
  });
});
