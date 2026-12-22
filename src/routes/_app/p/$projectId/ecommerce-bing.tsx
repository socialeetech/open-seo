import { createFileRoute } from "@tanstack/react-router";
import { FeedPage } from "@/client/features/ecommerce/FeedPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/ecommerce-bing")({
  head: () => pageHead("Bing Merchant Center"),
  component: BingFeedRoute,
});

function BingFeedRoute() {
  const { projectId } = Route.useParams();
  return (
    <FeedPage key={projectId} projectId={projectId} channel="bing_merchant" />
  );
}
