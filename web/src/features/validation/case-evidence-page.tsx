"use client";

import { useCase } from "./case-shell";
import { EvidenceLog } from "./evidence-log";

export function CaseEvidencePage() {
  const { data } = useCase();
  return <EvidenceLog evidence={data.evidence} showHeading={false} />;
}
