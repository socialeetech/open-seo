import { createFileRoute } from "@tanstack/react-router";
import { PageScoresPage } from "@/client/features/page-score/PageScoresPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/page-scores")({
  head: () => pageHead("Page scores"),
  component: PageScoresRoute,
});

function PageScoresRoute() {
  const { projectId } = Route.useParams();
  return <PageScoresPage key={projectId} projectId={projectId} />;
}
