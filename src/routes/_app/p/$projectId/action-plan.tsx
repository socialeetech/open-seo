import { createFileRoute } from "@tanstack/react-router";
import { ActionPlanPage } from "@/client/features/seo-lab/ActionPlanPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/action-plan")({
  head: () => pageHead("Action plan"),
  component: ActionPlanRoute,
});

function ActionPlanRoute() {
  const { projectId } = Route.useParams();
  return <ActionPlanPage key={projectId} projectId={projectId} />;
}
