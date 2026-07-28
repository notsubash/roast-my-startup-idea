"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const CASE_TABS = [
  { slug: "", label: "Overview" },
  { slug: "assumptions", label: "Assumptions" },
  { slug: "evidence", label: "Evidence" },
  { slug: "experiments", label: "Experiments" },
  { slug: "interviews", label: "Interviews" },
] as const;

function caseChildSlug(pathname: string, workspaceId: string): string {
  const base = `/workspaces/${workspaceId}/validation`;
  if (pathname === base) return "";
  if (!pathname.startsWith(`${base}/`)) return "";
  return pathname.slice(base.length + 1).split("/")[0] ?? "";
}

export function CaseNav({ workspaceId }: { workspaceId: string }) {
  const pathname = usePathname();
  const current = caseChildSlug(pathname, workspaceId);
  const base = `/workspaces/${workspaceId}/validation`;

  return (
    <nav
      className="flex flex-wrap gap-1 border-b border-rule-soft pb-3"
      aria-label="Case sections"
    >
      {CASE_TABS.map((tab) => {
        const href = tab.slug ? `${base}/${tab.slug}` : base;
        const active = current === tab.slug;
        return (
          <Link
            key={tab.slug || "overview"}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 items-center rounded-ui px-3 font-sans text-sm font-medium transition-colors duration-200",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta",
              active
                ? "bg-paper-2 text-ink"
                : "text-ink-muted hover:bg-paper-2/80 hover:text-ink",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
