import { toast } from "sonner";

import type { AiProvenance, CompetitorIntelItem } from "@/lib/api/workspaces";

export function confirmProvenance(
  draft: AiProvenance,
  extras?: Partial<Pick<AiProvenance, "source_run_id" | "source_evidence_ids">>,
): AiProvenance {
  return {
    ...draft,
    ...extras,
    founder_confirmed_at: new Date().toISOString(),
  };
}

export function toastUndoDelete(
  label: string,
  onUndo: () => void | Promise<void>,
): void {
  toast.success(label, {
    action: {
      label: "Undo",
      onClick: () => {
        void Promise.resolve(onUndo()).catch(() => toast.error("Could not undo"));
      },
    },
  });
}

export function competitorEvidenceSource(intel: CompetitorIntelItem[]): string | null {
  const withUrl = intel.filter((item) => item.source_url);
  if (withUrl.length === 0) return null;
  // Aggregate titles/URLs so competitor save is not limited to the first row.
  return withUrl
    .map((item) =>
      item.source_title ? `${item.source_title} — ${item.source_url}` : item.source_url!,
    )
    .join("; ")
    .slice(0, 500);
}
