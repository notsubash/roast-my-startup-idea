"use client";

import type { InterviewNote } from "@/lib/api/workspaces";
import { EMPTY_COPY } from "@/features/run/run-page-copy";
import { EmptyState } from "@/ui/empty-state";

export function InterviewsList({
  interviews,
  showHeading = true,
}: {
  interviews: InterviewNote[];
  showHeading?: boolean;
}) {
  return (
    <section aria-labelledby={showHeading ? "interviews-heading" : undefined}>
      {showHeading ? (
        <h2 id="interviews-heading" className="font-sans text-section font-semibold text-ink">
          Interviews
        </h2>
      ) : null}
      {interviews.length === 0 ? (
        <EmptyState
          className="mt-3"
          title="No interviews yet"
          description={EMPTY_COPY.interviews}
        />
      ) : (
        <ul className="mt-4 divide-y divide-rule-soft border-y border-rule-soft">
          {interviews.map((interview) => (
            <li key={interview.id} className="py-4">
              <p className="font-sans text-body font-medium text-ink">{interview.person_label}</p>
              <p className="mt-1 line-clamp-3 font-sans text-sm leading-relaxed text-ink-muted">
                {interview.notes}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
