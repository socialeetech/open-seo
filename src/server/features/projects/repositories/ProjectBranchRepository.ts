import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { projectBranches, projects } from "@/db/schema";

/** Every branch link in an organization, live branches only. */
async function listForOrganization(organizationId: string) {
  return db
    .select({
      projectId: projectBranches.projectId,
      parentProjectId: projectBranches.parentProjectId,
    })
    .from(projectBranches)
    .innerJoin(projects, eq(projects.id, projectBranches.projectId))
    .where(
      and(
        eq(projects.organizationId, organizationId),
        isNull(projects.archivedAt),
      ),
    );
}

async function setParent(projectId: string, parentProjectId: string) {
  await db
    .insert(projectBranches)
    .values({ projectId, parentProjectId })
    .onConflictDoUpdate({
      target: projectBranches.projectId,
      set: { parentProjectId },
    });
}

async function clearParent(projectId: string) {
  await db
    .delete(projectBranches)
    .where(eq(projectBranches.projectId, projectId));
}

export const ProjectBranchRepository = {
  listForOrganization,
  setParent,
  clearParent,
} as const;
