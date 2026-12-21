# Google Merchant Center

A project can read its Merchant Center account on its own. The numbers land in
the same monthly rows the Channels screen already shows for "Google Merchant
Center", so month on month works without a second screen.

## Moving parts

- Sign-in: `GMC_INTEGRATION` (`google/merchantIntegration.ts`), provider id
  `google-merchant-center`, scope `https://www.googleapis.com/auth/content`.
  Its callback is `/api/gmc/oauth/callback`, which must be listed as an
  authorized redirect URI on the Google OAuth client.
- Connection: table `merchant_connections`, one per project. It holds the
  Merchant Center number and who connected it. The grant itself stays in
  Better Auth's `account` table.
- Reading: `server/lib/merchantClient.ts` calls the Merchant API (v1):
  accounts, products (status counts) and reports (`product_performance_view`,
  clicks and impressions by day, added up per month).
- Writing: `MerchantService.sync` saves the current month's approved products
  and products with issues, plus clicks and impressions for the last four
  months, then marks the channel live.
- Schedule: the 5-minute tick reads one connection a run, at most once every
  20 hours (`MerchantService.syncDue`).

## Google Cloud requirements

- Merchant API must be enabled in the Google Cloud project that owns the OAuth
  client.
- The Google account that signs in must be a user on the Merchant Center
  account.
- Merchant API asks each Cloud project to register once per merchant account.
  `connect` does this itself when Google says it is needed, and the account
  needs admin access for that call.

## Limits worth knowing

- Clicks and impressions include free listings and Shopping ads, because the
  performance view does not split them.
- Product status is read at the time of the sync, so only the current month
  gets approved and issue counts. Earlier months keep what was saved.
- Up to 10,000 products are read per run.
