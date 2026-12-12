import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { localCitations, localIntelSettings } from "@/db/schema";

// What the team tells us about a location by hand: the business type, the
// places it serves, and where it is listed.

type SettingsInput = Omit<typeof localIntelSettings.$inferInsert, "updatedAt">;
type CitationInput = Omit<
  typeof localCitations.$inferInsert,
  "id" | "updatedAt"
>;

async function getSettings(projectId: string, trackerId: string) {
  const [row] = await db
    .select()
    .from(localIntelSettings)
    .where(
      and(
        eq(localIntelSettings.projectId, projectId),
        eq(localIntelSettings.trackerId, trackerId),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function saveSettings(input: SettingsInput) {
  const updatedAt = new Date().toISOString();
  const { trackerId, projectId, ...fields } = input;
  await db
    .insert(localIntelSettings)
    .values({ trackerId, projectId, ...fields, updatedAt })
    .onConflictDoUpdate({
      target: localIntelSettings.trackerId,
      set: { ...fields, updatedAt },
    });
}

async function listCitations(projectId: string, trackerId: string) {
  return db
    .select()
    .from(localCitations)
    .where(
      and(
        eq(localCitations.projectId, projectId),
        eq(localCitations.trackerId, trackerId),
      ),
    );
}

async function saveCitation(input: CitationInput) {
  const updatedAt = new Date().toISOString();
  const { projectId, trackerId, directory, ...fields } = input;
  await db
    .insert(localCitations)
    .values({
      id: crypto.randomUUID(),
      projectId,
      trackerId,
      directory,
      ...fields,
      updatedAt,
    })
    .onConflictDoUpdate({
      target: [localCitations.trackerId, localCitations.directory],
      set: { ...fields, updatedAt },
    });
}

async function deleteCitation(
  projectId: string,
  trackerId: string,
  directory: string,
) {
  await db
    .delete(localCitations)
    .where(
      and(
        eq(localCitations.projectId, projectId),
        eq(localCitations.trackerId, trackerId),
        eq(localCitations.directory, directory),
      ),
    );
}

export const LocalSetupRepository = {
  getSettings,
  saveSettings,
  listCitations,
  saveCitation,
  deleteCitation,
};
