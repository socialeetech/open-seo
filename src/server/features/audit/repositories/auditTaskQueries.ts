import { and, desc, eq, lt } from "drizzle-orm";
import { db } from "@/db";
import {
  auditIssues,
  auditLighthouseResults,
  auditPages,
  audits,
} from "@/db/schema";
import { AuditStatus } from "@/shared/audit-status";
import type { AuditInputs } from "@/shared/seo-tasks/types";

// What the rank tasks need from the last finished audit: every finding and
// the pages that scored badly on speed. Bounded, since it's one request.
const MAX_ISSUES = 2_000;
const MAX_SPEED_ROWS = 200;
const SLOW_SCORE = 70;
const SEVERITIES = new Set(["critical", "warning", "info"]);

function isSeverity(value: string): value is "critical" | "warning" | "info" {
  return SEVERITIES.has(value);
}

export async function latestAuditForTasks(
  projectId: string,
): Promise<AuditInputs | null> {
  const [audit] = await db
    .select({ id: audits.id, completedAt: audits.completedAt })
    .from(audits)
    .where(
      and(
        eq(audits.projectId, projectId),
        eq(audits.status, AuditStatus.Completed),
      ),
    )
    .orderBy(desc(audits.startedAt))
    .limit(1);
  if (!audit) return null;

  const [issues, speed] = await Promise.all([
    db
      .select({
        type: auditIssues.issueType,
        severity: auditIssues.severity,
        url: auditIssues.pageUrl,
      })
      .from(auditIssues)
      .where(eq(auditIssues.auditId, audit.id))
      .limit(MAX_ISSUES),
    db
      .select({
        url: auditPages.url,
        strategy: auditLighthouseResults.strategy,
        performance: auditLighthouseResults.performanceScore,
        lcpMs: auditLighthouseResults.lcpMs,
        cls: auditLighthouseResults.cls,
        inpMs: auditLighthouseResults.inpMs,
      })
      .from(auditLighthouseResults)
      .innerJoin(auditPages, eq(auditPages.id, auditLighthouseResults.pageId))
      .where(
        and(
          eq(auditLighthouseResults.auditId, audit.id),
          eq(auditLighthouseResults.strategy, "mobile"),
          lt(auditLighthouseResults.performanceScore, SLOW_SCORE),
        ),
      )
      .limit(MAX_SPEED_ROWS),
  ]);

  return {
    completedAt: audit.completedAt,
    issues: issues.flatMap((row) =>
      isSeverity(row.severity)
        ? [
            {
              type: row.type,
              severity: row.severity,
              url: row.url,
              detail: null,
            },
          ]
        : [],
    ),
    speed,
  };
}
