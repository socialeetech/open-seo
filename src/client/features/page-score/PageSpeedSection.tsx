import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Spinner } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { checkPageScoreSpeed } from "@/serverFunctions/pageScore";
import {
  rateCls,
  rateInp,
  rateLcp,
  rateScore,
  type Rating,
} from "@/shared/pagespeed/rate";
import { pageScoreDetailKey } from "./pageScoreQueries";

type Speed = {
  checkedAt: string;
  score: number | null;
  lcpMs: number | null;
  fcpMs: number | null;
  tbtMs: number | null;
  clsMilli: number | null;
  fieldLcpMs: number | null;
  fieldInpMs: number | null;
  fieldClsMilli: number | null;
  opportunities: Array<{ title: string; savingsMs: number }>;
  history: Array<{ day: string; score: number | null }>;
};

const RATING_CLASS: Record<Rating, string> = {
  good: "font-medium text-[#15803d]",
  needs_work: "font-medium text-[#b45309]",
  poor: "font-medium text-[#dc2626]",
};
const RATING_LABEL: Record<Rating, string> = {
  good: "Good",
  needs_work: "Needs work",
  poor: "Poor",
};

const seconds = (ms: number | null) =>
  ms === null ? null : `${(ms / 1000).toFixed(1)} s`;
const shift = (milli: number | null) =>
  milli === null ? null : (milli / 1000).toFixed(2);

function Cell({
  text,
  rating,
}: {
  text: string | null;
  rating: Rating | null;
}) {
  if (text === null) return <span className="text-[var(--o-ink-3)]">-</span>;
  return (
    <span className={rating ? RATING_CLASS[rating] : ""}>
      {text}
      {rating ? ` (${RATING_LABEL[rating]})` : ""}
    </span>
  );
}

/** Google PageSpeed Insights for one page: the lab test on a mid-range phone,
 *  what real Chrome visitors measured (only when the page has enough traffic),
 *  and the fixes Google says would save the most time. */
export function PageSpeedSection({
  projectId,
  page,
  speed,
}: {
  projectId: string;
  page: string;
  speed: Speed | null;
}) {
  const client = useQueryClient();
  const check = useMutation({
    mutationFn: () => checkPageScoreSpeed({ data: { projectId, page } }),
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: pageScoreDetailKey(projectId, page),
      });
      toast.success("PageSpeed checked");
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  const field =
    speed &&
    (speed.fieldLcpMs !== null ||
      speed.fieldInpMs !== null ||
      speed.fieldClsMilli !== null);
  return (
    <section aria-labelledby="ps-speed-title">
      <div className="o-gbs-action-head">
        <h3 id="ps-speed-title" className="o-gbs-h">
          Google PageSpeed Insights
        </h3>
        <button
          type="button"
          className="o-btn o-btn-secondary o-sm"
          disabled={check.isPending}
          onClick={() => check.mutate()}
        >
          {check.isPending ? <Spinner size="xs" /> : null}
          {speed ? "Check again" : "Check this page now"}
        </button>
      </div>
      {check.isPending ? (
        <p className="o-hint">Google takes 10 to 40 seconds to test a page.</p>
      ) : null}
      {!speed ? (
        <p className="o-hint">
          This page hasn't been tested yet, so the speed checks are left out of
          its score. The scheduled round tests every page in time; or test it
          now.
        </p>
      ) : (
        <>
          <table className="o-gbs-checks">
            <thead>
              <tr>
                <th>Measure</th>
                <th>Test on a phone</th>
                <th>Real visitors</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Performance score</td>
                <td data-label="Test">
                  <Cell
                    text={speed.score === null ? null : `${speed.score} / 100`}
                    rating={rateScore(speed.score)}
                  />
                </td>
                <td data-label="Visitors">-</td>
              </tr>
              <tr>
                <td>Main content shown (LCP)</td>
                <td data-label="Test">
                  <Cell
                    text={seconds(speed.lcpMs)}
                    rating={rateLcp(speed.lcpMs)}
                  />
                </td>
                <td data-label="Visitors">
                  <Cell
                    text={seconds(speed.fieldLcpMs)}
                    rating={rateLcp(speed.fieldLcpMs)}
                  />
                </td>
              </tr>
              <tr>
                <td>Response to taps (INP)</td>
                <td data-label="Test">-</td>
                <td data-label="Visitors">
                  <Cell
                    text={
                      speed.fieldInpMs === null
                        ? null
                        : `${speed.fieldInpMs} ms`
                    }
                    rating={rateInp(speed.fieldInpMs)}
                  />
                </td>
              </tr>
              <tr>
                <td>Layout shift (CLS)</td>
                <td data-label="Test">
                  <Cell
                    text={shift(speed.clsMilli)}
                    rating={rateCls(speed.clsMilli)}
                  />
                </td>
                <td data-label="Visitors">
                  <Cell
                    text={shift(speed.fieldClsMilli)}
                    rating={rateCls(speed.fieldClsMilli)}
                  />
                </td>
              </tr>
              <tr>
                <td>First content shown (FCP)</td>
                <td data-label="Test">
                  <Cell text={seconds(speed.fcpMs)} rating={null} />
                </td>
                <td data-label="Visitors">-</td>
              </tr>
              <tr>
                <td>Blocked while loading (TBT)</td>
                <td data-label="Test">
                  <Cell
                    text={speed.tbtMs === null ? null : `${speed.tbtMs} ms`}
                    rating={null}
                  />
                </td>
                <td data-label="Visitors">-</td>
              </tr>
            </tbody>
          </table>
          <p className="o-hint">
            Tested {speed.checkedAt.slice(0, 10)}.{" "}
            {field
              ? "Real-visitor numbers are what Google's page experience signal uses."
              : "Google has no real-visitor numbers for this page (too little Chrome traffic), so only the phone test counts."}
            {speed.history.length > 1
              ? ` Score over time: ${speed.history.map((h) => h.score ?? "-").join(", ")}.`
              : ""}
          </p>
          {speed.opportunities.length > 0 ? (
            <>
              <p className="o-hint">
                What Google says would save the most time:
              </p>
              <ul>
                {speed.opportunities.map((o) => (
                  <li key={o.title}>
                    {o.title} (saves {(o.savingsMs / 1000).toFixed(1)} s)
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
