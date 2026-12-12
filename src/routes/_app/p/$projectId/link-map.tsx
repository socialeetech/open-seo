import { createFileRoute } from "@tanstack/react-router";
import { LinkMapPage } from "@/client/features/seo-lab/LinkMapPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/link-map")({
  head: () => pageHead("Link map"),
  component: LinkMapRoute,
});

function LinkMapRoute() {
  const { projectId } = Route.useParams();
  return <LinkMapPage key={projectId} projectId={projectId} />;
}
