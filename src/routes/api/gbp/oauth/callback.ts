import { createFileRoute } from "@tanstack/react-router";
import {
  GBP_INTEGRATION,
  handleGoogleOAuthCallbackRequest,
} from "@/server/features/google/googleOAuth";

export const Route = createFileRoute("/api/gbp/oauth/callback")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) =>
        handleGoogleOAuthCallbackRequest(request, GBP_INTEGRATION),
    },
  },
});
