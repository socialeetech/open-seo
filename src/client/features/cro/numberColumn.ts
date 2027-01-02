import type { GridColumn } from "@/client/components/optic";

/** The shared parts of a right-aligned number column. */
export const number = (
  id: string,
  header: string,
  width = "96px",
): Omit<GridColumn<never>, "cell"> => ({ id, header, width, align: "end" });
