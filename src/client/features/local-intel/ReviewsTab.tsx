import { WarningIcon } from "@phosphor-icons/react";
import { Panel, PanelHead, SectionMessage } from "@/client/components/optic";
import { CopyButton } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { replyStarter, type ReviewStats } from "@/shared/local-intel/reviews";
import { pct, Stat } from "./parts";
import type { LocalExtras } from "./useLocalExtras";

const MAX_LISTED = 8;
const SNIPPET = 220;

function Distribution({ stats }: { stats: ReviewStats }) {
  const max = Math.max(1, ...stats.distribution);
  return (
    <ul className="grid gap-1 text-[13px]">
      {[5, 4, 3, 2, 1].map((star) => {
        const count = stats.distribution[star - 1] ?? 0;
        return (
          <li key={star} className="flex items-center gap-2">
            <span className="w-10 tabular-nums">{star} star</span>
            <span className="h-2 flex-1 rounded bg-[var(--o-line)]">
              <span
                className="block h-2 rounded bg-[var(--o-ink-2)]"
                style={{ width: `${(count / max) * 100}%` }}
              />
            </span>
            <span className="w-8 text-right tabular-nums">{count}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Unanswered({
  stats,
  business,
}: {
  stats: ReviewStats;
  business: string;
}) {
  if (stats.unanswered.length === 0)
    return <p className="o-hint">Every review we read has a reply.</p>;
  // Low ratings first, then newest.
  const low = stats.unansweredLow;
  const rest = stats.unanswered.filter((r) => !low.includes(r));
  const list = [...low, ...rest].slice(0, MAX_LISTED);
  return (
    <ul className="divide-y divide-[var(--o-line)]">
      {list.map((r) => (
        <li key={r.id} className="py-2.5 text-[13px]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className={`font-medium tabular-nums ${r.stars <= 3 ? "text-[#dc2626]" : ""}`}
            >
              {r.stars} star
            </span>
            <span className="text-[var(--o-ink-3)]">
              {r.createdAt.slice(0, 10)}
              {r.reviewer ? ` by ${r.reviewer}` : ""}
            </span>
            <span className="flex-1" />
            <CopyButton
              value={replyStarter(r, business)}
              label="Copy reply starter"
              successMessage="Reply starter copied. Make it yours, then post it from Google."
            />
          </div>
          {r.comment ? (
            <p className="mt-1 text-[var(--o-ink-2)]">
              {r.comment.length > SNIPPET
                ? `${r.comment.slice(0, SNIPPET)}...`
                : r.comment}
            </p>
          ) : (
            <p className="mt-1 text-[var(--o-ink-3)]">Stars only, no text.</p>
          )}
        </li>
      ))}
    </ul>
  );
}

/** What the reviews on the Business Profile say, and which still need an answer. */
export function ReviewsTab({ extras }: { extras: LocalExtras }) {
  const { profile, reviewsQuery, reviewStats: stats, tracker } = extras;
  if (!profile.status.data?.link)
    return (
      <p className="o-hint">
        Reviews are read from the Business Profile. Link it on the Local SEO
        page (Google Business Profile section) and this fills in.
      </p>
    );
  if (reviewsQuery.isPending)
    return <p className="o-hint">Reading reviews...</p>;
  if (reviewsQuery.isError)
    return (
      <SectionMessage
        icon={WarningIcon}
        tone="warn"
        title="Couldn't read the reviews"
      >
        {getStandardErrorMessage(reviewsQuery.error)} Reviews use an older
        Google API than the rest of the profile, so it can fail on its own.
      </SectionMessage>
    );
  if (!stats) return null;
  const { averageRating, totalReviews } = reviewsQuery.data;
  return (
    <div className="grid gap-4">
      <dl className="o-metrics">
        <Stat
          label="Reviews"
          value={totalReviews ?? stats.total}
          hint="Google's own total for the profile."
        />
        <Stat
          label="Rating"
          value={(averageRating ?? stats.average)?.toFixed(1) ?? "-"}
        />
        <Stat
          label="Last 30 days"
          value={stats.last30}
          hint="New reviews. Fresh ones show the business is active."
        />
        <Stat label="Last 90 days" value={stats.last90} />
        <Stat
          label="Replied to"
          value={stats.responseRate === null ? "-" : pct(stats.responseRate)}
        />
        <Stat
          label="Latest review"
          value={
            stats.daysSinceLast === null ? "-" : `${stats.daysSinceLast}d ago`
          }
        />
      </dl>
      <p className="o-hint">
        Worked out from the {stats.total} newest reviews Google returns
        {totalReviews && totalReviews > stats.total
          ? ` (the profile has ${totalReviews})`
          : ""}
        . Reviews are part of how well known Google thinks a business is, and
        they're the first thing a searcher reads. Replies go out from Google:
        here you only get a starting point to make your own.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel>
          <PanelHead title="Ratings" />
          <Distribution stats={stats} />
        </Panel>
        <Panel>
          <PanelHead title="Words that show up in reviews" />
          {stats.mentions.length === 0 ? (
            <p className="o-hint">Add places and a business type in Setup.</p>
          ) : (
            <ul className="grid gap-1 text-[13px]">
              {stats.mentions.map((m) => (
                <li key={m.term} className="flex justify-between gap-2">
                  <span>{m.term}</span>
                  <span className="tabular-nums text-[var(--o-ink-2)]">
                    {m.count} of {stats.total}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="o-hint mt-2">
            Reviews that say what the business does and where help the same way
            a page that says it does. Ask for specifics. Never write or
            incentivise reviews.
          </p>
        </Panel>
      </div>
      <Panel>
        <PanelHead
          title="Waiting for a reply"
          count={stats.unanswered.length}
        />
        <Unanswered stats={stats} business={tracker?.title ?? "us"} />
      </Panel>
    </div>
  );
}
