"use client";

import { useEffect, useState } from "react";

import { useOnlineStatus } from "@/hooks/use-online-status";
import { Button } from "@/ui/button";

/**
 * Shell offline signal (Phase 4). Banner + retry only — no write queue.
 * Dismissible for the current offline stretch; reappears if still offline after reload attempt.
 */
export function OfflineBanner() {
  const online = useOnlineStatus();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (online) setDismissed(false);
  }, [online]);

  if (online || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-rule-soft bg-paper-2 px-4 py-3"
    >
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
        <p className="font-sans text-sm text-ink">
          You are offline. Some actions will not work until the connection returns.
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.location.reload()}
          >
            Retry
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setDismissed(true)}>
            Dismiss
          </Button>
        </div>
      </div>
    </div>
  );
}
