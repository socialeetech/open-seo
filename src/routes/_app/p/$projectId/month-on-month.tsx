import { createFileRoute } from "@tanstack/react-router";
import { MonthOnMonthPage } from "@/client/features/month-on-month/MonthOnMonthPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/month-on-month")({
  head: () => pageHead("Month on month"),
  component: MonthOnMonthRoute,
});

function MonthOnMonthRoute() {
  const { projectId } = Route.useParams();
  return <MonthOnMonthPage key={projectId} projectId={projectId} />;
}
