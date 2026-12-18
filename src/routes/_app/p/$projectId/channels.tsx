import { createFileRoute } from "@tanstack/react-router";
import { ChannelsPage } from "@/client/features/channels/ChannelsPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/channels")({
  head: () => pageHead("Other channels"),
  component: ChannelsRoute,
});

function ChannelsRoute() {
  const { projectId } = Route.useParams();
  return <ChannelsPage key={projectId} projectId={projectId} />;
}
