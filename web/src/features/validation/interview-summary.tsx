/** Parse and render uniform interview AI summaries (Situation / Pain / …). */

const SECTION_LABELS = [
  "Situation",
  "Pain",
  "Workaround",
  "Signal",
  "Objections",
] as const;

export type InterviewSummarySection = {
  label: (typeof SECTION_LABELS)[number] | string;
  body: string;
};

/** Split "Label: body" lines produced by format_interview_summary. */
export function parseInterviewSummary(raw: string): InterviewSummarySection[] | null {
  const text = raw.trim();
  if (!text) return null;

  const sections: InterviewSummarySection[] = [];
  const labelSet = new Set<string>(SECTION_LABELS);
  let current: InterviewSummarySection | null = null;

  for (const line of text.split("\n")) {
    const match = line.match(/^([A-Za-z][A-Za-z\s]+):\s*(.*)$/);
    if (match && labelSet.has(match[1])) {
      if (current) sections.push(current);
      current = { label: match[1], body: match[2].trim() };
      continue;
    }
    if (current) {
      current.body = current.body
        ? `${current.body}\n${line}`
        : line;
    }
  }
  if (current) sections.push(current);

  // Require at least Situation + Pain to treat as schema output.
  const labels = new Set(sections.map((s) => s.label));
  if (labels.has("Situation") && labels.has("Pain")) return sections;
  return null;
}

export function InterviewSummaryView({
  summary,
  className,
}: {
  summary: string;
  className?: string;
}) {
  const sections = parseInterviewSummary(summary);
  if (!sections) {
    return (
      <p className={className ?? "whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink"}>
        {summary}
      </p>
    );
  }

  return (
    <dl className={className ?? "space-y-2"}>
      {sections.map((section) => (
        <div key={section.label}>
          <dt className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle">
            {section.label}
          </dt>
          <dd className="mt-0.5 whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink">
            {section.body || "None noted."}
          </dd>
        </div>
      ))}
    </dl>
  );
}
