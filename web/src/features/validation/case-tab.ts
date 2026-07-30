/** Case sub-nav slugs and chrome titles — one source for nav + page chrome. */

export const CASE_TABS = [
  { slug: "", label: "Overview", lede: "See where proof is thin and take the next step." },
  {
    slug: "assumptions",
    label: "Assumptions",
    lede: "Name the riskiest bets before you spend weeks proving the wrong thing.",
  },
  {
    slug: "evidence",
    label: "Evidence",
    lede: "Collect proof against the riskiest assumptions before you start a review.",
  },
  {
    slug: "experiments",
    label: "Experiments",
    lede: "Run one falsifiable test at a time and record what you learned.",
  },
  {
    slug: "interviews",
    label: "Interviews",
    lede: "Talk to real people and log what they actually said.",
  },
] as const;

export type CaseTabSlug = (typeof CASE_TABS)[number]["slug"];

export function caseChildSlug(pathname: string, workspaceId: string): CaseTabSlug {
  const base = `/workspaces/${workspaceId}/validation`;
  if (pathname === base) return "";
  if (!pathname.startsWith(`${base}/`)) return "";
  const slug = pathname.slice(base.length + 1).split("/")[0] ?? "";
  const match = CASE_TABS.find((tab) => tab.slug === slug);
  return match ? match.slug : "";
}

export function caseChromeForPath(pathname: string, workspaceId: string) {
  const slug = caseChildSlug(pathname, workspaceId);
  return CASE_TABS.find((tab) => tab.slug === slug) ?? CASE_TABS[0];
}
