import { createFileRoute } from "@tanstack/react-router";
import { ContentGapsPage } from "@/client/features/seo-lab/ContentGapsPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/content-gaps")({
  head: () => pageHead("Content gaps"),
  component: ContentGapsRoute,
});

function ContentGapsRoute() {
  const { projectId } = Route.useParams();
  return <ContentGapsPage key={projectId} projectId={projectId} />;
}
