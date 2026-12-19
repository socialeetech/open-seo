import type { Verdict } from "./verdict";

// A concluded experiment as a block of text for the SEO Hypothesis Ledger.
// Failures go in too: a clean "no" saves the next person a month.

export function ledgerEntry(input: {
  code: string;
  hypothesis: string;
  change: string;
  metricLabel: string;
  decisionRule: string;
  startDate: string;
  windowDays: number;
  testPages: string[];
  controlPages: string[];
  verdict: Verdict;
  concludedOn: string;
}): string {
  const v = input.verdict;
  const lines = [
    `### ${input.code}: ${input.hypothesis}`,
    `- Change: ${input.change}`,
    `- Metric: ${input.metricLabel}. Decision rule written beforehand: ${input.decisionRule}`,
    `- Ran: ${input.startDate}, ${input.windowDays} days. Test pages: ${input.testPages.length}. Control pages: ${input.controlPages.length}.`,
    `- Result: ${v.headline}. ${v.summary}`,
    `- Confidence: ${v.confidence}`,
  ];
  const caveats = v.caveats.slice(1, 4);
  if (caveats.length > 0) lines.push(`- Caveats: ${caveats.join(" ")}`);
  if (v.money) {
    lines.push(
      `- Worth about ${Math.round(v.money.perMonth).toLocaleString("en-IN")} a month (range ${Math.round(v.money.low).toLocaleString("en-IN")} to ${Math.round(v.money.high).toLocaleString("en-IN")}).`,
    );
  }
  lines.push(`- Next: ${v.actions[0] ?? "None."}`);
  lines.push(`- Concluded: ${input.concludedOn}`);
  return lines.join("\n");
}
