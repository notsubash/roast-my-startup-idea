import {
  BarChart3,
  Briefcase,
  Gavel,
  Shield,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import type { JudgeId, SpeakerId } from "@/lib/sse/types";

/** Shared lens icons — used by score strip, evidence tabs, and debate timeline. */
export const JUDGE_ICON: Record<JudgeId, LucideIcon> = {
  vc: Briefcase,
  engineer: Wrench,
  pm: BarChart3,
  customer: Users,
  competitor: Shield,
};

export const MODERATOR_ICON = Gavel;

export function speakerIcon(speaker: SpeakerId): LucideIcon {
  if (speaker === "moderator") return MODERATOR_ICON;
  return JUDGE_ICON[speaker];
}

/** Soft identity wash — never the fail/pass semantic wash. */
export const JUDGE_SOFT: Record<
  JudgeId,
  { chip: string; quote: string; icon: string; tab: string; tabActive: string }
> = {
  vc: {
    chip: "bg-judge-vc/15 text-judge-vc",
    quote: "bg-judge-vc/10 border-judge-vc/25",
    icon: "bg-judge-vc/15 text-judge-vc",
    tab: "text-ink-muted hover:text-ink",
    tabActive: "border-judge-vc text-judge-vc",
  },
  engineer: {
    chip: "bg-judge-engineer/15 text-judge-engineer",
    quote: "bg-judge-engineer/10 border-judge-engineer/25",
    icon: "bg-judge-engineer/15 text-judge-engineer",
    tab: "text-ink-muted hover:text-ink",
    tabActive: "border-judge-engineer text-judge-engineer",
  },
  pm: {
    chip: "bg-judge-pm/15 text-judge-pm",
    quote: "bg-judge-pm/10 border-judge-pm/25",
    icon: "bg-judge-pm/15 text-judge-pm",
    tab: "text-ink-muted hover:text-ink",
    tabActive: "border-judge-pm text-judge-pm",
  },
  customer: {
    chip: "bg-judge-customer/15 text-judge-customer",
    quote: "bg-judge-customer/10 border-judge-customer/25",
    icon: "bg-judge-customer/15 text-judge-customer",
    tab: "text-ink-muted hover:text-ink",
    tabActive: "border-judge-customer text-judge-customer",
  },
  competitor: {
    chip: "bg-judge-competitor/15 text-judge-competitor",
    quote: "bg-judge-competitor/10 border-judge-competitor/25",
    icon: "bg-judge-competitor/15 text-judge-competitor",
    tab: "text-ink-muted hover:text-ink",
    tabActive: "border-judge-competitor text-judge-competitor",
  },
};

export const SPEAKER_SOFT_ICON: Record<SpeakerId, string> = {
  vc: JUDGE_SOFT.vc.icon,
  engineer: JUDGE_SOFT.engineer.icon,
  pm: JUDGE_SOFT.pm.icon,
  customer: JUDGE_SOFT.customer.icon,
  competitor: JUDGE_SOFT.competitor.icon,
  moderator: "bg-ink/10 text-ink",
};
