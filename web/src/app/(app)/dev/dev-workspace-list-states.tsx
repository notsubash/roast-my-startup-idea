import Link from "next/link";
import { Plus, Sparkles } from "lucide-react";

import { EMPTY_COPY } from "@/features/run/run-page-copy";
import { heatCtaClass } from "@/lib/cta-classes";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { EmptyState } from "@/ui/empty-state";
import { ErrorState } from "@/ui/error-state";
import { Skeleton } from "@/ui/skeleton";

/** Static WorkspaceList state panels for /dev (no API). */
export function WorkspaceListStatePanels() {
  return (
    <div className="grid w-full gap-8 lg:grid-cols-2">
      <div className="space-y-3">
        <p className="font-sans text-xs font-semibold uppercase tracking-widest text-ink-muted">Loading</p>
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>

      <div className="space-y-3" data-testid="dev-error-state">
        <p className="font-sans text-xs font-semibold uppercase tracking-widest text-ink-muted">Error</p>
        <ErrorState
          title="Could not load ideas"
          description="Check that the API is running, then try again."
          action={
            <Button type="button" variant="outline">
              Retry
            </Button>
          }
        />
      </div>

      <div className="space-y-3" data-testid="dev-offline-banner">
        <p className="font-sans text-xs font-semibold uppercase tracking-widest text-ink-muted">Offline</p>
        <div
          role="status"
          className="border border-rule-soft bg-paper-2 px-4 py-3 text-left"
        >
          <p className="font-sans text-sm text-ink">
            You are offline. Some actions will not work until the connection returns.
          </p>
          <div className="mt-3 flex gap-2">
            <Button type="button" variant="outline" size="sm">
              Retry
            </Button>
            <Button type="button" variant="ghost" size="sm">
              Dismiss
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-3" data-testid="dev-empty-state">
        <p className="font-sans text-xs font-semibold uppercase tracking-widest text-ink-muted">Empty</p>
        <EmptyState
          title={EMPTY_COPY.ideasTitle}
          description={EMPTY_COPY.ideasDescription}
          action={
            <>
              <Button asChild>
                <Link href="/workspaces/new">{EMPTY_COPY.ideasCta}</Link>
              </Button>
              <Button type="button" variant="outline">
                <Sparkles className="mr-2 size-4" aria-hidden />
                Load example
              </Button>
            </>
          }
        />
      </div>

      <div className="space-y-3">
        <p className="font-sans text-xs font-semibold uppercase tracking-widest text-ink-muted">Success</p>
        <ul className="space-y-3" aria-label="Ideas">
          <li>
            <Card className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-sans text-lg font-semibold text-ink">ClinicFlow</h2>
                  <p className="mt-1 font-sans text-meta text-ink-muted">Updated Jul 1, 2026 · 3 assumptions</p>
                </div>
                <Badge variant="default">Discovery</Badge>
              </div>
            </Card>
          </li>
        </ul>
        <Link href="/workspaces/new" className={cn(heatCtaClass, "inline-flex gap-2")}>
          <Plus className="size-4" aria-hidden />
          New idea
        </Link>
      </div>
    </div>
  );
}
