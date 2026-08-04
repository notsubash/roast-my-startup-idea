import type { AiProvenance } from "@/lib/api/workspaces";

const ASSIST_LABEL: Record<string, string> = {
  extract_assumptions: "extract",
  validation_coach: "coach",
  weekly_review: "weekly review",
  handoff: "review handoff",
  map_evidence: "evidence map",
  summarize_interview: "interview",
  competitor_scan: "competitor scan",
  suggest_experiment: "experiment",
};

export function formatAssistLabel(assistType: string): string {
  return ASSIST_LABEL[assistType] ?? assistType.replaceAll("_", " ");
}

/** Quiet attribution for AI-origin Case rows after founder confirm. */
export function AiProvenanceNote({
  provenance,
}: {
  provenance?: AiProvenance | null;
}) {
  if (!provenance?.assist_type) return null;
  const confirmed = Boolean(provenance.founder_confirmed_at);
  return (
    <p className="mt-1 font-sans text-xs text-ink-subtle">
      AI · {formatAssistLabel(provenance.assist_type)}
      {confirmed ? " · confirmed" : ""}
    </p>
  );
}
