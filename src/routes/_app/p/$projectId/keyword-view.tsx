import { createFileRoute } from "@tanstack/react-router";
import { KeywordViewPage } from "@/client/features/seo-lab/KeywordViewPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/keyword-view")({
  head: () => pageHead("Keyword view"),
  component: KeywordViewRoute,
});

function KeywordViewRoute() {
  const { projectId } = Route.useParams();
  return <KeywordViewPage key={projectId} projectId={projectId} />;
}
