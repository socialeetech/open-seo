import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ConversionsPage } from "@/client/features/cro/ConversionsPage";
import { PageDiagnosis } from "@/client/features/cro/PageDiagnosis";
import { pageHead } from "@/client/lib/pageHead";

const searchSchema = z.object({
  /** One page's diagnosis instead of the whole site's. */
  page: z.string().max(600).optional().catch(undefined),
});

export const Route = createFileRoute("/_app/p/$projectId/conversions")({
  head: () => pageHead("Conversions"),
  validateSearch: searchSchema,
  component: ConversionsRoute,
});

function ConversionsRoute() {
  const { projectId } = Route.useParams();
  const { page } = Route.useSearch();
  return page ? (
    <PageDiagnosis
      key={`${projectId}:${page}`}
      projectId={projectId}
      page={page}
    />
  ) : (
    <ConversionsPage key={projectId} projectId={projectId} />
  );
}
