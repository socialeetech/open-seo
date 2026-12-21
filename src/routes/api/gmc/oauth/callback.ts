import { createFileRoute } from "@tanstack/react-router";
import { handleGoogleOAuthCallbackRequest } from "@/server/features/google/googleOAuth";
import { GMC_INTEGRATION } from "@/server/features/google/merchantIntegration";

export const Route = createFileRoute("/api/gmc/oauth/callback")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) =>
        handleGoogleOAuthCallbackRequest(request, GMC_INTEGRATION),
    },
  },
});
