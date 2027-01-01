import {
  BookmarkSimpleIcon,
  TerminalWindowIcon,
  BrainIcon,
  ChartLineIcon,
  ClipboardTextIcon,
  FileTextIcon,
  GlobeIcon,
  SquaresFourIcon,
  LinkIcon,
  MapPinIcon,
  CompassIcon,
  ChatCenteredIcon,
  BinocularsIcon,
  MagnifyingGlassIcon,
  TrendUpIcon,
  FilesIcon,
  FlaskIcon,
  FunnelIcon,
  RobotIcon,
  TargetIcon,
  TreeStructureIcon,
  FileDashedIcon,
  LightbulbIcon,
  GaugeIcon,
  ListChecksIcon,
  StorefrontIcon,
  ShoppingBagIcon,
  ShoppingCartIcon,
} from "@phosphor-icons/react";
import { linkOptions } from "@tanstack/react-router";
import { GoogleGlyphMuted } from "@/client/features/gsc/GoogleGlyph";

const projectNavItems = [
  {
    to: "/p/$projectId" as const,
    label: "Dashboard",
    icon: SquaresFourIcon,
    // Without exact matching, the index path is a prefix of every project
    // route and the Dashboard item would render active everywhere.
    activeOptions: { exact: true, includeSearch: false },
  },
  {
    to: "/p/$projectId/keywords" as const,
    label: "Keyword Research",
    icon: MagnifyingGlassIcon,
  },
  {
    to: "/p/$projectId/saved" as const,
    label: "Saved Keywords",
    icon: BookmarkSimpleIcon,
  },
  {
    to: "/p/$projectId/rank-tracking" as const,
    label: "Rank Tracking",
    icon: TrendUpIcon,
  },
  {
    to: "/p/$projectId/local-seo" as const,
    label: "Local SEO",
    icon: MapPinIcon,
  },
  {
    to: "/p/$projectId/local-intel" as const,
    label: "Local intelligence",
    icon: CompassIcon,
  },
  {
    to: "/p/$projectId/search-performance" as const,
    label: "GSC Insights",
    icon: GoogleGlyphMuted,
  },
  {
    to: "/p/$projectId/pages" as const,
    label: "Pages",
    icon: FilesIcon,
  },
  {
    to: "/p/$projectId/competitors" as const,
    label: "Competitors",
    icon: TargetIcon,
  },
  {
    to: "/p/$projectId/action-plan" as const,
    label: "Action plan",
    icon: ListChecksIcon,
  },
  {
    to: "/p/$projectId/conversions" as const,
    label: "Conversions",
    icon: FunnelIcon,
  },
  {
    to: "/p/$projectId/content-gaps" as const,
    label: "Content gaps",
    icon: FileDashedIcon,
  },
  {
    to: "/p/$projectId/content-ideas" as const,
    label: "Content ideas",
    icon: LightbulbIcon,
  },
  {
    to: "/p/$projectId/keyword-view" as const,
    label: "Keyword view",
    icon: BinocularsIcon,
  },
  {
    to: "/p/$projectId/ecommerce-dashboard" as const,
    label: "Ecommerce dashboard",
    icon: SquaresFourIcon,
  },
  {
    to: "/p/$projectId/ecommerce-google" as const,
    label: "Google Merchant Center",
    icon: ShoppingBagIcon,
  },
  {
    to: "/p/$projectId/ecommerce-bing" as const,
    label: "Bing Merchant Center",
    icon: ShoppingCartIcon,
  },
  {
    to: "/p/$projectId/channels" as const,
    label: "Other channels",
    icon: StorefrontIcon,
  },
  {
    to: "/p/$projectId/page-speed" as const,
    label: "Page speed",
    icon: GaugeIcon,
  },
  {
    to: "/p/$projectId/link-map" as const,
    label: "Link map",
    icon: TreeStructureIcon,
  },
  {
    to: "/p/$projectId/ai-readiness" as const,
    label: "AI readiness",
    icon: RobotIcon,
  },
  {
    to: "/p/$projectId/lab" as const,
    label: "SEO Lab",
    icon: FlaskIcon,
  },
  {
    to: "/p/$projectId/domain" as const,
    label: "Domain Overview",
    icon: GlobeIcon,
  },
  {
    to: "/p/$projectId/backlinks" as const,
    label: "Backlinks",
    icon: LinkIcon,
  },
  {
    to: "/p/$projectId/audit" as const,
    label: "Site Audit",
    icon: ClipboardTextIcon,
  },
  {
    to: "/p/$projectId/ai-visibility" as const,
    label: "Prompt Tracking",
    icon: ChartLineIcon,
    activeOptions: { exact: true, includeSearch: false },
  },
  {
    to: "/p/$projectId/ai-visibility/research" as const,
    label: "Prompt Research",
    icon: MagnifyingGlassIcon,
  },
  {
    to: "/p/$projectId/prompt-explorer" as const,
    label: "Prompt Explorer",
    icon: ChatCenteredIcon,
  },
  {
    to: "/p/$projectId/reports" as const,
    label: "Reports",
    icon: FileTextIcon,
  },
  {
    to: "/p/$projectId/context" as const,
    label: "Context",
    icon: BrainIcon,
  },
] as const;

// Project-independent. Rendered inside the project "AI" group when a project
// is selected, and on its own (connectNavGroup) when none is.
const aiNavItem = linkOptions({
  to: "/ai" as const,
  label: "Agent setup",
  icon: TerminalWindowIcon,
});

// Shown only when no project is selected; with a project, Agent setup lives in
// the "AI" group below.
export const connectNavGroup = {
  label: "AI",
  items: [aiNavItem],
};

function getProjectNavItems(projectId: string) {
  return linkOptions(
    projectNavItems.map((item) => ({
      ...item,
      params: { projectId },
      search: {},
    })),
  );
}

// Grouped by scope: "My Site" is the project's own domain (tracked data),
// "Research" is point-at-anything lookup tools, and "Local", "Ecommerce" and
// "AI" each hold everything about that topic.
export function getProjectNavGroups(projectId: string) {
  const all = getProjectNavItems(projectId);
  const byPath = (path: (typeof projectNavItems)[number]["to"]) =>
    all.find((i) => i.to === path)!;

  return [
    {
      label: "Overview",
      items: [byPath("/p/$projectId"), byPath("/p/$projectId/reports")],
    },
    {
      label: "Research",
      items: [
        byPath("/p/$projectId/keywords"),
        byPath("/p/$projectId/domain"),
        byPath("/p/$projectId/backlinks"),
      ],
    },
    {
      label: "My Site",
      items: [
        byPath("/p/$projectId/search-performance"),
        byPath("/p/$projectId/pages"),
        byPath("/p/$projectId/competitors"),
        byPath("/p/$projectId/action-plan"),
        byPath("/p/$projectId/conversions"),
        byPath("/p/$projectId/content-gaps"),
        byPath("/p/$projectId/content-ideas"),
        byPath("/p/$projectId/keyword-view"),
        byPath("/p/$projectId/page-speed"),
        byPath("/p/$projectId/link-map"),
        byPath("/p/$projectId/lab"),
        byPath("/p/$projectId/rank-tracking"),
        byPath("/p/$projectId/saved"),
        byPath("/p/$projectId/audit"),
      ],
    },
    {
      // Business Profiles, map rankings and everything else about being found nearby.
      label: "Local",
      items: [
        byPath("/p/$projectId/local-seo"),
        byPath("/p/$projectId/local-intel"),
      ],
    },
    {
      // Shopping feeds, marketplaces and stores. New ecommerce tools go here.
      label: "Ecommerce",
      items: [
        byPath("/p/$projectId/ecommerce-dashboard"),
        byPath("/p/$projectId/ecommerce-google"),
        byPath("/p/$projectId/ecommerce-bing"),
        byPath("/p/$projectId/channels"),
      ],
    },
    {
      // Anything about AI search and agents. New AI tools go here.
      label: "AI",
      items: [
        byPath("/p/$projectId/ai-visibility"),
        byPath("/p/$projectId/ai-visibility/research"),
        byPath("/p/$projectId/prompt-explorer"),
        byPath("/p/$projectId/ai-readiness"),
        byPath("/p/$projectId/context"),
        aiNavItem,
      ],
    },
  ];
}

export const dataforseoHelpLinkOptions = linkOptions({
  to: "/help/dataforseo-api-key",
});
