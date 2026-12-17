import { createFileRoute } from "@tanstack/react-router";
import { PageSpeedPage } from "@/client/features/seo-lab/PageSpeedPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/page-speed")({
  head: () => pageHead("Page speed"),
  component: PageSpeedRoute,
});

function PageSpeedRoute() {
  const { projectId } = Route.useParams();
  return <PageSpeedPage key={projectId} projectId={projectId} />;
}
