import { createFileRoute } from "@tanstack/react-router";
import { FeedPage } from "@/client/features/ecommerce/FeedPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/ecommerce-google")({
  head: () => pageHead("Google Merchant Center"),
  component: GoogleFeedRoute,
});

function GoogleFeedRoute() {
  const { projectId } = Route.useParams();
  return (
    <FeedPage key={projectId} projectId={projectId} channel="google_merchant" />
  );
}
