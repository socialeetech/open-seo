import { createFileRoute } from "@tanstack/react-router";
import { LabPage } from "@/client/features/seo-lab/LabPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/lab")({
  head: () => pageHead("SEO Lab"),
  component: LabRoute,
});

function LabRoute() {
  const { projectId } = Route.useParams();
  return <LabPage key={projectId} projectId={projectId} />;
}
