import { createFileRoute } from "@tanstack/react-router";
import { BingMerchantService } from "@/server/features/bingMerchant/services/BingMerchantService";
import { AppError } from "@/server/lib/errors";
import { getPublicOrigin } from "@/server/mcp/public-origin";

function back(origin: string, path: string, result: string, reason?: string) {
  const url = new URL(path, origin);
  url.searchParams.set("bing", result);
  if (reason) url.searchParams.set("reason", reason.slice(0, 400));
  return Response.redirect(url.toString(), 302);
}

export const Route = createFileRoute("/api/bmc/oauth/callback")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const origin = getPublicOrigin(request);
        const params = new URL(request.url).searchParams;
        const code = params.get("code");
        const state = params.get("state");
        // Microsoft sends `state` back on errors too, so the message can
        // land on the Bing page instead of the home page.
        const projectId = state
          ? await BingMerchantService.projectOfState(state)
          : null;
        const home = projectId ? `/p/${projectId}/ecommerce-bing` : "/";
        if (!code || !state) {
          return back(
            origin,
            home,
            "error",
            params.get("error_description") ??
              "Microsoft did not send a sign-in.",
          );
        }
        try {
          await BingMerchantService.completeLink({ code, state, origin });
          return back(origin, home, "connected");
        } catch (error) {
          console.error("bing_merchant.link_failed", error);
          return back(
            origin,
            home,
            "error",
            error instanceof AppError
              ? error.message
              : `Bing could not be connected: ${error instanceof Error ? error.message.slice(0, 200) : "unknown error"}`,
          );
        }
      },
    },
  },
});
