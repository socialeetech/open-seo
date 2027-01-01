import { sort } from "remeda";
import type { Cause } from "./types";

const WEIGHT = { strong: 3, likely: 2, check: 1 } as const;
/** What costs the most comes first; then what we are surest of. */
export const rankCauses = (causes: Cause[]) =>
  sort(
    causes,
    (a, b) =>
      // Nothing else can be trusted until conversions are measured.
      Number(b.stage === "measure") - Number(a.stage === "measure") ||
      (b.lost ?? 0) - (a.lost ?? 0) ||
      WEIGHT[b.confidence] - WEIGHT[a.confidence],
  );
