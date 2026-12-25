type TrackedBusiness = { cid: string | null; placeId: string | null };

function cidOf(mapsUrl: string | null): string | null {
  if (!mapsUrl || !URL.canParse(mapsUrl)) return null;
  return new URL(mapsUrl).searchParams.get("cid");
}

/**
 * Whether a Business Profile is plainly some other business than the tracked
 * one. The Maps cid decides when both sides have it, since Google replaces a
 * place id now and then. With nothing to compare it isn't a mismatch.
 */
export function isOtherBusiness(
  tracked: TrackedBusiness,
  profile: { placeId: string | null; mapsUrl: string | null },
): boolean {
  const cid = cidOf(profile.mapsUrl);
  if (tracked.cid && cid) return tracked.cid !== cid;
  return Boolean(
    tracked.placeId && profile.placeId && tracked.placeId !== profile.placeId,
  );
}
