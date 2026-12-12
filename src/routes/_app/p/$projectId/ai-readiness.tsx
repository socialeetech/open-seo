import { createFileRoute } from "@tanstack/react-router";
import { AeoReadinessPage } from "@/client/features/seo-lab/AeoReadinessPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/ai-readiness")({
  head: () => pageHead("AI readiness"),
  component: AiReadinessRoute,
});

function AiReadinessRoute() {
  const { projectId } = Route.useParams();
  return <AeoReadinessPage key={projectId} projectId={projectId} />;
}
