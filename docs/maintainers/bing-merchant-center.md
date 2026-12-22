# Bing Merchant Center connection

OpenSEO reads a store's product counts (approved, pending, expiring, rejected) from the Bing Merchant Center API once a day and writes them to the Bing Merchant Center channel.

## Setup

1. Register an app in Microsoft Entra (Azure): any tenant plus personal accounts, a Web redirect to `https://<host>/api/bmc/oauth/callback`, and "Allow public client flows" on. No client secret is used (PKCE).
2. Request a developer token in Microsoft Advertising (Tools, API Center / Developer settings).
3. Set the secret `BING_ADS_DEVELOPER_TOKEN` (GitHub Actions secret, then deploy). Optionally set `BING_ADS_CLIENT_ID` to use another app; the default is in `src/shared/bmc.ts`.
4. On the Bing page, paste the Merchant Center page address and press Connect with Microsoft. The signed-in Microsoft user must have access to the store, and the developer token must belong to a Microsoft Advertising user.

## How it works

- `startBingLink` builds the Microsoft sign-in URL. Everything the callback needs (project, store, PKCE verifier, 10 minute expiry) rides in `state`, encrypted with `BETTER_AUTH_SECRET`.
- `/api/bmc/oauth/callback` swaps the code for tokens, checks the store can be read, saves the encrypted refresh token and runs a first read.
- Microsoft rotates refresh tokens, so every read stores the new one.
- The cron tick reads one connection not read in the last 20 hours. Clicks and impressions are not in this API; the monthly figures stay hand-entered.
- Endpoint: `GET /v9.1/bmc/stores/{storeId}/productstatusessummary` with headers `AuthenticationToken`, `DeveloperToken` and, when the page address had both, `CustomerId` and `CustomerAccountId`.
