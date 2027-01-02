import { sort } from "remeda";
import { behaviourCauses, speedCauses } from "./behaviourCauses";
import { funnelCauses } from "./funnelCauses";
import { wrongAudience } from "./match";
import { rankCauses } from "./rank";
import { conversionsText, int, pct, rate, shortfall, sumBy } from "./stats";
import type { Cause, PaidRow, SiteFacts } from "./types";
import { recordingCauses } from "./insights";
import { sourceCauses } from "./sourceCauses";
import {
  inUnits,
  judge,
  pageKind,
  regroup,
  STAYED,
  type JudgedPage,
} from "./unit";

const MAX_PAGES = 5;

function tracking(facts: SiteFacts): Cause[] {
  const visits = facts.steps[0]?.total ?? 0;
  const conversions = facts.steps.at(-1)?.total ?? 0;
  const causes: Cause[] = [];
  if (
    facts.goals.length === 0 ||
    (visits >= 300 && conversions === 0 && facts.unit.kind === "engaged")
  )
    causes.push({
      id: "measure:none",
      stage: "measure",
      title: "No conversions are being recorded",
      detail:
        "Until Analytics records them, nobody can say where people are lost. Everything below is a guess without this.",
      evidence: [
        `${int(visits)} visits, ${conversionsText(conversions)}`,
        facts.goals.length > 0
          ? `Looking for: ${facts.goals.join(", ")}`
          : "No key event is set up in Analytics.",
      ],
      fixes:
        facts.siteType === "ecommerce"
          ? [
              "Turn on ecommerce tracking so Analytics gets view_item, add_to_cart, begin_checkout and purchase.",
              "Place a test order and watch it arrive in Analytics, under Realtime.",
            ]
          : [
              "Send an event when a form is sent, a call button is tapped or WhatsApp opens.",
              "Mark that event as a key event in Analytics, then choose it below, under What counts as a conversion.",
            ],
      url: null,
      lost: null,
      confidence: "strong",
    });
  if (facts.emptyGoals.length > 0)
    causes.push({
      id: "measure:empty",
      stage: "measure",
      title: "Some key events fire for almost everyone",
      detail: `${facts.emptyGoals.join(", ")} says nothing about who became a customer, so it is left out here.`,
      evidence: [`Key events ignored: ${facts.emptyGoals.join(", ")}`],
      fixes: ["Unmark them as key events in Analytics."],
      url: null,
      lost: null,
      confidence: "strong",
    });
  return causes;
}

const bad = (p: JudgedPage) => p.verdict === "page" || p.verdict === "match";

function pageCause(p: JudgedPage, facts: SiteFacts): Cause {
  const unit = p.by === "stayed" ? STAYED : facts.unit;
  const numbers = `${inUnits(p.conversions, unit)} from ${int(p.sessions)} visits. With these visitors it should be about ${int(p.expected)}.`;
  const common = {
    url: p.page.startsWith("/") ? p.page : null,
    lost: p.lost !== null && p.lost >= 1 ? p.lost : null,
    confidence: p.by === "unit" ? ("strong" as const) : ("likely" as const),
  };
  return p.source
    ? {
        id: `match:${p.page}`,
        stage: "arrive",
        title:
          p.by === "stayed"
            ? `${p.source.name} visitors leave ${p.page} without doing anything`
            : `${p.page} doesn't fit what ${p.source.name} visitors expect`,
        detail: `${numbers} Visitors from elsewhere do fine here, so the page works. What doesn't match is the promise that brings these.`,
        evidence: [
          `${p.source.name}: ${inUnits(p.source.conversions, unit)} from ${int(p.source.sessions)} visits`,
        ],
        fixes: [
          "Open the page's diagnosis and compare its first screen with the ad or search.",
          "Repeat the ad's words, price and offer at the top, or send them to a page that does.",
        ],
        ...common,
      }
    : {
        id: `page:${p.page}`,
        stage: "look",
        title:
          p.by === "stayed"
            ? `People leave ${p.page} without doing anything`
            : `${p.page} loses visitors whoever sends them`,
        detail: `${numbers} It falls short across sources, so the page itself is the problem.`,
        evidence: [],
        fixes: [
          "Open the page's diagnosis to see the offer, section or step that loses them.",
        ],
        ...common,
      };
}

/** Kinds of page first: one template is often behind many weak pages. */
function pageCausesOf(facts: SiteFacts): Cause[] {
  const goals = facts.steps.at(-1)?.total ?? 0;
  const kinds = judge(
    regroup(facts.cells, (c) => pageKind(c.page)),
    facts.unit,
    goals,
  ).filter((k) => bad(k) && k.page !== "Cart and account");
  return [
    ...kinds.slice(0, 2).map((k) => pageCause(k, facts)),
    ...judge(facts.cells, facts.unit, goals)
      .filter(bad)
      .slice(0, MAX_PAGES)
      .map((p) => pageCause(p, facts)),
  ];
}

const named = (rows: PaidRow[]) =>
  rows
    .slice(0, 5)
    .map(
      (r) =>
        `"${r.name}": ${int(r.sessions)} visits, ${conversionsText(r.conversions)}`,
    );

function paidClicks(facts: SiteFacts): Cause[] {
  const all = sumBy(facts.adQueries, (q) => q.sessions);
  const wrong = facts.adQueries.filter(
    (q) => q.conversions === 0 && wrongAudience(q.name) !== null,
  );
  const wasted = sumBy(wrong, (q) => q.sessions);
  const causes: Cause[] = [];
  if (wasted >= 10)
    causes.push({
      id: "ads:audience",
      stage: "arrive",
      title: "You pay for searches from people who aren't buying",
      detail: `${int(wasted)} of ${int(all)} ad visits came from searches for jobs, free files or support, and none converted.`,
      evidence: named(sort(wrong, (a, b) => b.sessions - a.sessions)),
      fixes: ["Add these words as negative keywords in Google Ads."],
      url: null,
      lost: null,
      confidence: "strong",
    });
  const usual = rate(
    sumBy(facts.adQueries, (q) => q.conversions),
    all,
  );
  const weak = sort(
    facts.adQueries.filter(
      (q) =>
        usual !== null &&
        !wrong.includes(q) &&
        shortfall(q.conversions, q.sessions * usual) !== null,
    ),
    (a, b) => b.sessions - a.sessions,
  );
  if (weak.length > 0 && usual !== null)
    causes.push({
      id: "ads:queries",
      stage: "arrive",
      title: "Some ad searches land on a page that doesn't answer them",
      detail: `Ad searches convert at ${pct(usual)} on average. These bring plenty of visits and far less.`,
      evidence: weak
        .slice(0, 5)
        .map(
          (q) =>
            `"${q.name}" to ${q.page}: ${int(q.sessions)} visits, ${conversionsText(q.conversions)}`,
        ),
      fixes: [
        "Open the page's diagnosis: it checks each search against what the page says.",
        "Give these searches their own ad group and a page that opens with their words.",
      ],
      url: weak[0]?.page ?? null,
      lost: sumBy(weak, (q) => q.sessions * usual - q.conversions),
      confidence: "strong",
    });
  return causes;
}

/** Dearer than this against the market is enough to send people elsewhere. */
const DEARER = 0.1;

const dearer = (p: SiteFacts["products"][number]) =>
  p.price !== null && p.marketPrice !== null && p.marketPrice > 0
    ? p.price / p.marketPrice - 1
    : null;

function products(facts: SiteFacts): Cause[] {
  const usual = rate(
    sumBy(facts.products, (p) => p.carts),
    sumBy(facts.products, (p) => p.views),
  );
  if (usual === null) return [];
  const sale = rate(
    sumBy(facts.products, (p) => p.purchases),
    sumBy(facts.products, (p) => p.carts),
  );
  const weak = facts.products.filter(
    (p) => shortfall(p.carts, p.views * usual) !== null,
  );
  const priced = weak.filter((p) => (dearer(p) ?? 0) > DEARER);
  const others = weak.filter((p) => !priced.includes(p));
  const lostOn = (rows: typeof weak) =>
    sale === null ? null : sumBy(rows, (p) => p.views * usual - p.carts) * sale;
  const causes: Cause[] = [];
  if (priced.length > 0)
    causes.push({
      id: "price:market",
      stage: "decide",
      title:
        "People look at these products and leave, and you cost more than others",
      detail: `They get added to the cart less than your usual ${pct(usual)}, and Google's price data shows others selling them for less.`,
      evidence: priced
        .slice(0, 6)
        .map(
          (p) =>
            `${p.name}: ${p.currency ?? ""} ${int(p.price ?? 0)} against about ${int(p.marketPrice ?? 0)} elsewhere (${pct(dearer(p))} more), ${int(p.views)} views, ${int(p.carts)} added`,
        ),
      fixes: [
        "Match the price on the ones that matter most, or say why yours is worth more.",
        "Try a bundle, free delivery or a longer guarantee instead of a cut.",
      ],
      url: null,
      lost: lostOn(priced),
      confidence: "strong",
    });
  if (others.length > 0)
    causes.push({
      id: "products:weak",
      stage: "decide",
      title: "Some products get looked at but not added to the cart",
      detail: `Your products are added ${pct(usual)} of the time. These fall well short.`,
      evidence: sort(others, (a, b) => b.views - a.views)
        .slice(0, 6)
        .map((p) => `${p.name}: ${int(p.views)} views, ${int(p.carts)} added`),
      fixes: [
        "Check stock, sizes, photos and reviews on these first.",
        "Compare each one with two rival pages under its diagnosis.",
      ],
      url: null,
      lost: lostOn(others),
      confidence: "likely",
    });
  return causes;
}

function forms(facts: SiteFacts): Cause[] {
  const starts = sumBy(facts.forms, (f) => f.starts);
  const usual = rate(
    sumBy(facts.forms, (f) => f.submits),
    starts,
  );
  // Without a single submit the event probably isn't recorded.
  if (!usual) return [];
  return facts.forms.flatMap((f) => {
    const lost = shortfall(f.submits, f.starts * usual);
    return lost === null
      ? []
      : [
          {
            id: `form:${f.page}`,
            stage: "act" as const,
            title: `People start the form on ${f.page} and give up`,
            detail: `${int(f.submits)} of ${int(f.starts)} who start it send it. Your forms usually get ${pct(usual)}.`,
            evidence: [],
            fixes: [
              "Open the page's diagnosis for the field they stop at.",
              "Cut every field you don't need for the first call.",
            ],
            url: f.page,
            // On a store a form isn't the sale.
            lost: facts.siteType === "leads" ? lost : null,
            confidence: "strong" as const,
          },
        ];
  });
}

function siteSearch(facts: SiteFacts): Cause[] {
  const total = sumBy(facts.searches, (s) => s.count);
  const visits = facts.steps[0]?.total ?? 0;
  if (total < 20 || total < visits * 0.05) return [];
  return [
    {
      id: "search:site",
      stage: "look",
      title: "People search your site for things they can't find in the menu",
      detail: `${int(total)} searches. What they type is what they came for.`,
      evidence: facts.searches
        .slice(0, 8)
        .map((s) => `"${s.term}": ${int(s.count)}`),
      fixes: [
        "Put the top three in the menu or on the home page.",
        "Search for each one yourself and check something useful comes up.",
      ],
      url: null,
      lost: null,
      confidence: "check",
    },
  ];
}

export function siteCauses(facts: SiteFacts): Cause[] {
  const visits = facts.steps[0]?.total ?? 0;
  return rankCauses([
    ...recordingCauses(facts),
    ...tracking(facts),
    ...(visits > 0
      ? [...funnelCauses(facts), ...sourceCauses(facts), ...pageCausesOf(facts)]
      : []),
    ...paidClicks(facts),
    ...products(facts),
    ...forms(facts),
    ...behaviourCauses(facts.behaviour),
    ...speedCauses(facts),
    ...siteSearch(facts),
  ]);
}
