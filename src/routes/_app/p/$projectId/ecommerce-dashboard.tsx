import { createFileRoute } from "@tanstack/react-router";
import { EcommerceDashboardPage } from "@/client/features/ecommerce/EcommerceDashboardPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/ecommerce-dashboard")({
  head: () => pageHead("Ecommerce dashboard"),
  component: EcommerceDashboardRoute,
});

function EcommerceDashboardRoute() {
  const { projectId } = Route.useParams();
  return <EcommerceDashboardPage key={projectId} projectId={projectId} />;
}
