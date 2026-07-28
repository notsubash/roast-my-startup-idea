"use client";

import {
  EVIDENCE_STRENGTH_LABEL,
  EVIDENCE_TYPE_LABEL,
  isCompetitorEvidenceType,
  parseCompetitorEvidenceContent,
} from "@/features/validation/competitor-evidence";
import { CompetitorIntelCards } from "@/features/validation/competitor-intel-cards";
import { EMPTY_COPY } from "@/features/run/run-page-copy";
import type { Evidence } from "@/lib/api/workspaces";
import { Badge } from "@/ui/badge";
import { Card } from "@/ui/card";
import { EmptyState } from "@/ui/empty-state";

export function EvidenceLog({ evidence }: { evidence: Evidence[] }) {
  return (
    <section aria-labelledby="evidence-heading">
      <h2 id="evidence-heading" className="font-sans text-section font-semibold text-ink">
        Evidence log
      </h2>
      {evidence.length === 0 ? (
        <EmptyState
          className="mt-3"
          title="No evidence yet"
          description={EMPTY_COPY.evidence}
        />
      ) : (
      <ul className="mt-3 space-y-2">
        {evidence.map((item) => {
          const parsedCompetitor = isCompetitorEvidenceType(item.type)
            ? parseCompetitorEvidenceContent(item.content)
            : null;

          return (
            <li key={item.id}>
              <Card className="p-4">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="default">
                    Type: {EVIDENCE_TYPE_LABEL[item.type] ?? item.type.replaceAll("_", " ")}
                  </Badge>
                  <Badge variant="default">
                    Strength: {EVIDENCE_STRENGTH_LABEL[item.strength] ?? item.strength}
                  </Badge>
                </div>
                {parsedCompetitor ? (
                  <div className="mt-3">
                    <CompetitorIntelCards
                      title={parsedCompetitor.title}
                      rows={parsedCompetitor.rows}
                      overallGap={parsedCompetitor.overallGap}
                      compact
                    />
                  </div>
                ) : (
                  <p className="mt-2 whitespace-pre-wrap font-sans text-body leading-relaxed text-ink">
                    {item.content}
                  </p>
                )}
              </Card>
            </li>
          );
        })}
      </ul>
      )}
    </section>
  );
}
