"use client";

import type { InterviewNote } from "@/lib/api/workspaces";
import { EMPTY_COPY } from "@/features/run/run-page-copy";
import { EmptyState } from "@/ui/empty-state";

export type InterviewQaPair = { question: string; answer: string };

/** Parse notes written via "Add to notes" (Q: … / A: … blocks). */
export function parseInterviewQa(notes: string): InterviewQaPair[] | null {
  const trimmed = notes.trim();
  if (!trimmed.includes("Q:")) return null;

  const parts = trimmed.split(/(?=^Q:\s)/m).map((part) => part.trim()).filter(Boolean);
  const pairs: InterviewQaPair[] = [];

  for (const part of parts) {
    const match = part.match(/^Q:\s*([\s\S]*?)(?:\nA:\s*([\s\S]*))?$/);
    if (!match) continue;
    const question = match[1]?.trim() ?? "";
    const answer = match[2]?.trim() ?? "";
    if (!question) continue;
    pairs.push({ question, answer });
  }

  return pairs.length > 0 ? pairs : null;
}

function notePreview(interview: InterviewNote): string | null {
  const notes = interview.notes?.trim() ?? "";
  if (!notes) return interview.ai_summary?.trim() || null;
  const person = interview.person_label.trim().toLowerCase();
  if (person && notes.toLowerCase() === person) return null;
  return notes;
}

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
        <ul className="mt-4 space-y-4">
          {interviews.map((interview) => {
            const pairs = parseInterviewQa(interview.notes ?? "");
            const preview = pairs ? null : notePreview(interview);

            return (
              <li
                key={interview.id}
                className="rounded-ui border border-rule-soft bg-card px-4 py-4"
              >
                <p className="font-sans text-body font-semibold text-ink">
                  {interview.person_label}
                </p>

                {pairs ? (
                  <ul className="mt-3 space-y-3">
                    {pairs.map((pair) => (
                      <li
                        key={`${pair.question}-${pair.answer.slice(0, 24)}`}
                        className="border-t border-rule-soft pt-3 first:border-t-0 first:pt-0"
                      >
                        <p className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle">
                          Question
                        </p>
                        <p className="mt-1 font-sans text-sm leading-relaxed text-ink">
                          {pair.question}
                        </p>
                        {pair.answer ? (
                          <>
                            <p className="mt-2.5 font-sans text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle">
                              Answer
                            </p>
                            <p className="mt-1 font-sans text-sm leading-relaxed text-ink-muted">
                              {pair.answer}
                            </p>
                          </>
                        ) : (
                          <p className="mt-2 font-sans text-xs italic text-ink-subtle">
                            No answer logged yet
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : preview ? (
                  <p className="mt-2 whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink-muted">
                    {preview}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
