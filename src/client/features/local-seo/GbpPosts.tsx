import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Spinner } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { createGbpPost, type getGbpOverview } from "@/serverFunctions/gbp";
import {
  GBP_CTA_TYPES,
  GBP_POST_MAX_CHARS,
  type GbpCtaType,
} from "@/shared/gbp";

type Overview = Awaited<ReturnType<typeof getGbpOverview>>;

const CTA_LABELS: Record<GbpCtaType, string> = {
  LEARN_MORE: "Learn more",
  BOOK: "Book",
  ORDER: "Order online",
  SHOP: "Buy",
  SIGN_UP: "Sign up",
  CALL: "Call now",
};

function toCta(value: string): GbpCtaType | "" {
  return GBP_CTA_TYPES.find((c) => c === value) ?? "";
}

export function GbpPosts({
  projectId,
  trackerId,
  data,
}: {
  projectId: string;
  trackerId: string;
  data: Overview;
}) {
  const client = useQueryClient();
  const [text, setText] = useState("");
  const [cta, setCta] = useState<GbpCtaType | "">("LEARN_MORE");
  const [url, setUrl] = useState(data.location.website ?? "");
  const [confirming, setConfirming] = useState(false);
  const needsUrl = cta !== "" && cta !== "CALL";
  const publish = useMutation({
    mutationFn: () =>
      createGbpPost({
        data: {
          projectId,
          trackerId,
          summary: text,
          cta: cta === "" ? null : cta,
          url: needsUrl ? url : null,
        },
      }),
    onSuccess: () => {
      toast.success("Posted to Google.");
      setText("");
      setConfirming(false);
      void client.invalidateQueries({
        queryKey: ["localSeo", projectId, "gbp", trackerId, "overview"],
      });
    },
    onError: (error) => {
      setConfirming(false);
      toast.error(getStandardErrorMessage(error));
    },
  });
  const valid =
    text.trim().length > 0 &&
    text.length <= GBP_POST_MAX_CHARS &&
    (!needsUrl || url.length > 0);

  return (
    <div className="grid gap-3 text-[13px]">
      <div>
        <div className="mb-1 text-[12px] text-[var(--o-ink-2)]">
          Start from an idea, then rewrite it in your own words. The brackets
          are for you to fill in.
        </div>
        <div className="flex flex-wrap gap-1.5">
          {data.ideas.map((idea) => (
            <button
              key={idea.label}
              type="button"
              className="o-btn o-btn-secondary o-sm"
              onClick={() => setText(idea.text)}
            >
              {idea.label}
            </button>
          ))}
        </div>
      </div>
      <textarea
        className="o-input min-h-[120px]"
        value={text}
        maxLength={GBP_POST_MAX_CHARS}
        onChange={(event) => setText(event.target.value)}
        placeholder="What do you want people who find you on Google to know?"
        aria-label="Post text"
      />
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="o-input"
          value={cta}
          onChange={(event) => setCta(toCta(event.target.value))}
          aria-label="Button"
        >
          <option value="">No button</option>
          {GBP_CTA_TYPES.map((c) => (
            <option key={c} value={c}>
              {CTA_LABELS[c]}
            </option>
          ))}
        </select>
        {needsUrl ? (
          <input
            className="o-input min-w-[240px] flex-1"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="Button link"
            aria-label="Button link"
          />
        ) : null}
        <span className="ml-auto text-[12px] text-[var(--o-ink-3)]">
          {text.length}/{GBP_POST_MAX_CHARS}
        </span>
      </div>
      <div className="flex items-center gap-2">
        {confirming ? (
          <>
            <span>
              Publish this on {data.location.title}'s Google profile now?
            </span>
            <button
              type="button"
              className="o-btn o-btn-primary"
              disabled={publish.isPending}
              onClick={() => publish.mutate()}
            >
              {publish.isPending ? <Spinner size="xs" /> : null}
              Yes, publish
            </button>
            <button
              type="button"
              className="o-btn o-btn-quiet"
              onClick={() => setConfirming(false)}
            >
              Cancel
            </button>
          </>
        ) : (
          <button
            type="button"
            className="o-btn o-btn-primary"
            disabled={!valid}
            onClick={() => setConfirming(true)}
          >
            Publish to Google
          </button>
        )}
      </div>
      <div>
        <div className="mb-1 font-medium">Recent posts</div>
        {data.posts.length === 0 ? (
          <p className="o-hint">No posts yet.</p>
        ) : (
          <ul className="divide-y divide-[var(--o-line)]">
            {data.posts.map((p) => (
              <li key={p.name} className="py-2">
                <div className="text-[12px] text-[var(--o-ink-3)]">
                  {p.createdAt ? p.createdAt.slice(0, 10) : ""}
                  {p.state ? ` · ${p.state.toLowerCase()}` : ""}
                </div>
                <div className="whitespace-pre-wrap">{p.summary}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
