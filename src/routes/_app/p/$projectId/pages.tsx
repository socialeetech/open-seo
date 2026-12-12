import { createFileRoute } from "@tanstack/react-router";
import { PagesPage } from "@/client/features/seo-lab/PagesPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/pages")({
  head: () => pageHead("Pages"),
  component: PagesRoute,
});

function PagesRoute() {
  const { projectId } = Route.useParams();
  return <PagesPage key={projectId} projectId={projectId} />;
}
