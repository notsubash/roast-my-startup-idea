import type { JudgeId, SpeakerId } from "./types";

export interface JudgeMeta {
  id: JudgeId;
  name: string;
  /** Concise rubric tag shown on verdict cards. */
  lensTag: string;
  role: string;
  /** Quiet text accent for labels (secondary to ink). */
  accentClass: string;
  /** Small identity dot. */
  dotClass: string;
}

export const JUDGE_META: Record<JudgeId, JudgeMeta> = {
  vc: {
    id: "vc",
    name: "The VC",
    lensTag: "Fundability",
    role: "Market size, moat, CAC, scalability, fundability.",
    accentClass: "text-ink",
    dotClass: "bg-judge-vc",
  },
  engineer: {
    id: "engineer",
    name: "The Engineer",
    lensTag: "Feasibility",
    role: "Feasibility, complexity, reliability, technical differentiation.",
    accentClass: "text-ink",
    dotClass: "bg-judge-engineer",
  },
  pm: {
    id: "pm",
    name: "The PM",
    lensTag: "Product-market fit",
    role: "ICP, pain, positioning, prioritization, product-market fit.",
    accentClass: "text-ink",
    dotClass: "bg-judge-pm",
  },
  customer: {
    id: "customer",
    name: "The Customer",
    lensTag: "Willingness to pay",
    role: "Willingness to pay, friction, alternatives, urgency.",
    accentClass: "text-ink",
    dotClass: "bg-judge-customer",
  },
  competitor: {
    id: "competitor",
    name: "The Competitor",
    lensTag: "Defensibility",
    role: "Defensibility, replication risk, switching costs, market position.",
    accentClass: "text-ink",
    dotClass: "bg-judge-competitor",
  },
};

export const MODERATOR_META = {
  name: "The Moderator",
  role: "Weighs the debate and hands down the synthesis.",
  accentClass: "text-ink",
  dotClass: "bg-judge-moderator",
};

export function speakerMeta(speaker: SpeakerId) {
  if (speaker === "moderator") return MODERATOR_META;
  return JUDGE_META[speaker];
}

export function speakerName(speaker: SpeakerId): string {
  return speakerMeta(speaker).name;
}
