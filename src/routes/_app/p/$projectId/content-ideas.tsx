import { createFileRoute } from "@tanstack/react-router";
import { ContentIdeasPage } from "@/client/features/seo-lab/ContentIdeasPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/content-ideas")({
  head: () => pageHead("Content ideas"),
  component: ContentIdeasRoute,
});

function ContentIdeasRoute() {
  const { projectId } = Route.useParams();
  return <ContentIdeasPage key={projectId} projectId={projectId} />;
}
