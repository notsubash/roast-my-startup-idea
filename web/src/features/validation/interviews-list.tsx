"use client";

import { useState } from "react";
import Link from "next/link";

import type { Assumption, InterviewNote } from "@/lib/api/workspaces";
import { InterviewSummaryView } from "./interview-summary";
import { EMPTY_COPY } from "@/features/run/run-page-copy";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { cn } from "@/lib/utils";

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

function cardSummary(interview: InterviewNote): string | null {
  const summary = interview.ai_summary?.trim();
  if (summary) return summary;
  const notes = interview.notes?.trim() ?? "";
  if (!notes) return null;
  const person = interview.person_label.trim().toLowerCase();
  if (person && notes.toLowerCase() === person) return null;
  return notes.length > 280 ? `${notes.slice(0, 277)}…` : notes;
}

export function InterviewsList({
  interviews,
  assumptions = [],
  workspaceId,
  showHeading = true,
  focusInterviewId,
  onEdit,
}: {
  interviews: InterviewNote[];
  assumptions?: Assumption[];
  workspaceId?: string;
  showHeading?: boolean;
  focusInterviewId?: string | null;
  onEdit?: (interview: InterviewNote) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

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
            const summary = cardSummary(interview);
            const quotes = interview.quotes ?? [];
            const linked = assumptions.filter((a) =>
              interview.assumption_ids.includes(a.id),
            );
            const isExpanded = expandedId === interview.id;
            const isFocused = focusInterviewId === interview.id;

            return (
              <li
                key={interview.id}
                id={`interview-${interview.id}`}
                className={cn(
                  "rounded-ui border border-rule-soft bg-card px-4 py-4",
                  isFocused && "ring-2 ring-accent/40",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-sans text-body font-semibold text-ink">
                      {interview.person_label}
                    </p>
                    {interview.segment ? (
                      <p className="mt-0.5 font-sans text-xs text-ink-muted">
                        {interview.segment}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {interview.ai_summary ? (
                      <Badge variant="heat">AI summary</Badge>
                    ) : null}
                    {quotes.length > 0 ? (
                      <Badge variant="default">
                        {quotes.length} quote{quotes.length === 1 ? "" : "s"}
                      </Badge>
                    ) : null}
                    {onEdit ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onEdit(interview)}
                      >
                        Edit
                      </Button>
                    ) : null}
                  </div>
                </div>

                {summary ? (
                  interview.ai_summary ? (
                    <div className="mt-3">
                      <InterviewSummaryView summary={interview.ai_summary} />
                    </div>
                  ) : (
                    <p className="mt-3 whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink">
                      {summary}
                    </p>
                  )
                ) : null}

                {linked.length > 0 && workspaceId ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {linked.map((a) => (
                      <Link
                        key={a.id}
                        href={`/workspaces/${workspaceId}/validation/assumptions?assumption=${encodeURIComponent(a.id)}`}
                        className="rounded-ui border border-rule-soft bg-paper-2 px-2 py-1 font-sans text-xs text-ink-muted hover:text-ink"
                      >
                        {a.statement.length > 48
                          ? `${a.statement.slice(0, 45)}…`
                          : a.statement}
                      </Link>
                    ))}
                  </div>
                ) : null}

                {(quotes.length > 0 || pairs || interview.notes) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mt-2 -ml-2"
                    onClick={() =>
                      setExpandedId(isExpanded ? null : interview.id)
                    }
                    aria-expanded={isExpanded}
                  >
                    {isExpanded ? "Hide details" : "Show notes & quotes"}
                  </Button>
                )}

                {isExpanded ? (
                  <div className="mt-3 space-y-4 border-t border-rule-soft pt-3">
                    {quotes.length > 0 ? (
                      <div>
                        <p className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle">
                          Quotes
                        </p>
                        <ul className="mt-2 space-y-2">
                          {quotes.map((q) => (
                            <li
                              key={q}
                              className="border-l-2 border-accent pl-3 font-sans text-sm italic text-ink"
                            >
                              &ldquo;{q}&rdquo;
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {pairs ? (
                      <ul className="space-y-3">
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
                    ) : interview.ai_summary && interview.notes?.trim() ? (
                      <div>
                        <p className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle">
                          Raw notes
                        </p>
                        <p className="mt-1 whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink-muted">
                          {interview.notes}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
