import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ConversionsPage } from "@/client/features/cro/ConversionsPage";
import { PageDiagnosis } from "@/client/features/cro/PageDiagnosis";
import { pageHead } from "@/client/lib/pageHead";

const searchSchema = z.object({
  /** One page's diagnosis instead of the whole site's. */
  page: z.string().max(600).optional().catch(undefined),
  visitors: z.string().min(1).max(80).optional().catch(undefined),
  source: z.string().min(1).max(40).optional().catch(undefined),
  days: z.literal(90).optional().catch(undefined),
});

export const Route = createFileRoute("/_app/p/$projectId/conversions")({
  head: () => pageHead("Conversions"),
  validateSearch: searchSchema,
  component: ConversionsRoute,
});

function ConversionsRoute() {
  const { projectId } = Route.useParams();
  const search = Route.useSearch();
  return search.page ? (
    <PageDiagnosis
      key={`${projectId}:${search.page}`}
      projectId={projectId}
      page={search.page}
      search={search}
    />
  ) : (
    <ConversionsPage key={projectId} projectId={projectId} search={search} />
  );
}
