import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LocalIntelPage } from "@/client/features/local-intel/LocalIntelPage";
import { pageHead } from "@/client/lib/pageHead";
import { localIntelSearchSchema } from "@/types/schemas/local-intel-search";

export const Route = createFileRoute("/_app/p/$projectId/local-intel")({
  head: () => pageHead("Local intelligence"),
  validateSearch: localIntelSearchSchema,
  component: LocalIntelRoute,
});

function LocalIntelRoute() {
  const { projectId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();
  return (
    <LocalIntelPage
      key={projectId}
      projectId={projectId}
      search={search}
      onSearchChange={(next) =>
        void navigate({ from: Route.fullPath, search: next, replace: true })
      }
    />
  );
}
