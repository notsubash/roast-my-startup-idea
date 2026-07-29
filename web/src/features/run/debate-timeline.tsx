"use client";

import { Star } from "lucide-react";

import { speakerMeta } from "@/lib/sse/judges";
import type { DebateTurnView } from "@/lib/sse/types";
import { cn } from "@/lib/utils";

import { RUN_PAGE_COPY } from "./run-page-copy";
import { SPEAKER_SOFT_ICON, speakerIcon } from "./judge-visual";

/** ponytail: first sentence / hard clip; upgrade path is LLM one-liner per turn. */
function timelineExcerpt(content: string, maxLength = 160): string {
  const trimmed = content.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  const match = trimmed.match(/^(.+?[.!?])(?:\s|$)/);
  const sentence = (match?.[1] ?? trimmed).trim();
  if (sentence.length <= maxLength) return sentence;
  return `${sentence.slice(0, maxLength - 1).trim()}…`;
}

export function DebateTimeline({
  turns,
  currentRound,
  allowEmpty = true,
  transcriptHref,
  className,
}: {
  turns: DebateTurnView[];
  currentRound: number;
  allowEmpty?: boolean;
  /** Optional jump to the full transcript disclosure. */
  transcriptHref?: string;
  className?: string;
}) {
  if (turns.length === 0) {
    if (!allowEmpty) return null;
    return (
      <section
        aria-label={RUN_PAGE_COPY.debateTimeline}
        className={cn(
          "rounded-ui border border-rule-soft bg-card px-4 py-4",
          className,
        )}
      >
        <h3 className="font-sans text-sm font-semibold uppercase tracking-widest text-ink-muted">
          {RUN_PAGE_COPY.debateTimeline}
        </h3>
        <p className="mt-2 font-sans text-sm text-ink-muted">
          {currentRound > 0
            ? `Round ${currentRound} is open — turns appear here as judges speak.`
            : RUN_PAGE_COPY.debateTimelineEmpty}
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label={RUN_PAGE_COPY.debateTimeline}
      className={cn("rounded-ui border border-rule-soft bg-card px-4 py-4", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-sans text-sm font-semibold uppercase tracking-widest text-ink-muted">
          {RUN_PAGE_COPY.debateTimeline}
        </h3>
        {transcriptHref ? (
          <a
            href={transcriptHref}
            className="font-sans text-xs font-semibold text-cta underline-offset-4 hover:underline"
          >
            {RUN_PAGE_COPY.viewFullTranscript}
          </a>
        ) : null}
      </div>
      <ol className="mt-4 space-y-3">
        {turns.map((turn) => {
          const meta = speakerMeta(turn.speaker);
          const isModerator = turn.speaker === "moderator";
          const name = meta.name;
          const excerpt = timelineExcerpt(turn.content);
          const key = `${turn.round}-${turn.speaker}`;
          const Icon = speakerIcon(turn.speaker);
          const iconClass = SPEAKER_SOFT_ICON[turn.speaker];

          return (
            <li
              key={key}
              className={cn(
                "rounded-ui border px-3 py-3",
                isModerator
                  ? "border-ink/20 bg-paper-2"
                  : "border-rule-soft bg-paper-2/60",
              )}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className={cn(
                    "mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full",
                    iconClass,
                  )}
                  aria-hidden
                >
                  {isModerator ? (
                    <Star className="size-3.5" />
                  ) : (
                    <Icon className="size-3.5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <span className="font-sans text-sm font-semibold text-ink">
                      {name}
                    </span>
                    <span className="rounded-ui bg-card px-2 py-0.5 font-sans text-[0.65rem] font-medium uppercase tracking-wide text-ink-muted">
                      Round {turn.round}
                    </span>
                  </div>
                  {turn.streaming || turn.thinking ? (
                    <p className="mt-1 font-sans text-xs text-ink-muted">
                      {turn.thinking ? "Thinking…" : RUN_PAGE_COPY.debateTimelineSpeaking}
                    </p>
                  ) : null}
                  {excerpt ? (
                    <p
                      className={cn(
                        "mt-1.5 font-sans text-sm leading-relaxed",
                        isModerator ? "font-medium text-ink" : "text-ink-muted",
                      )}
                    >
                      {excerpt}
                    </p>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
