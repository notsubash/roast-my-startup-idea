"use client";

/**
 * THESIS: Event-triggered review is a prompt, never an auto-write.
 * OWN-WORLD: Paper-2 well, one primary CTA, reason labels as plain list.
 * STORY: Founder sees why review is due and chooses Review now or dismiss.
 * FIRST VIEWPORT: reasons + single Review now action.
 * FORM: Operate banner above Case content.
 */

import { Loader2 } from "lucide-react";

import type { ReviewEligibility } from "@/lib/api/workspaces";
import { Button } from "@/ui/button";

type ReviewTriggerBannerProps = {
  eligibility: ReviewEligibility;
  onReview: () => void;
  onCoach?: () => void;
  onDismiss: () => void;
  isPending?: boolean;
};

export function ReviewTriggerBanner({
  eligibility,
  onReview,
  onCoach,
  onDismiss,
  isPending = false,
}: ReviewTriggerBannerProps) {
  if (!eligibility.eligible) return null;

  const labels =
    eligibility.reason_labels.length > 0
      ? eligibility.reason_labels
      : eligibility.reasons.map((r) => r.replaceAll("_", " "));

  return (
    <section
      aria-labelledby="review-trigger-heading"
      className="space-y-3 border border-rule bg-paper-2 p-4"
    >
      <div className="space-y-1">
        <h2
          id="review-trigger-heading"
          className="font-sans text-section font-semibold text-ink"
        >
          State changed. Review when ready.
        </h2>
        <p className="text-sm text-ink-muted">
          Gavel will not update beliefs or evidence until you confirm a proposal.
        </p>
      </div>
      <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
        {labels.map((label) => (
          <li key={label}>{label}</li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" disabled={isPending} onClick={onReview}>
          {isPending ? (
            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
          ) : null}
          Review now
        </Button>
        {onCoach ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending}
            onClick={onCoach}
          >
            Ask coach instead
          </Button>
        ) : null}
        <Button type="button" variant="ghost" size="sm" onClick={onDismiss}>
          Not now
        </Button>
      </div>
    </section>
  );
}
