"use client";

import type { Assumption, AssumptionLinkProposal } from "@/lib/api/workspaces";
import { Button } from "@/ui/button";

export type ReviewableAssumptionLink = AssumptionLinkProposal & {
  accepted: boolean;
};

export function AssumptionLinkReview({
  assumptions,
  links,
  onChange,
  heading = "Review assumption links",
}: {
  assumptions: Assumption[];
  links: ReviewableAssumptionLink[];
  onChange: (links: ReviewableAssumptionLink[]) => void;
  heading?: string;
}) {
  if (links.length === 0) return null;

  return (
    <div className="space-y-2 rounded-ui border border-rule-soft bg-paper-2 p-4">
      <p className="font-sans text-sm font-semibold text-ink">{heading}</p>
      {links.map((link, index) => {
        const assumption = assumptions.find((item) => item.id === link.assumption_id);
        return (
          <div
            key={link.assumption_id}
            className="space-y-2 rounded-ui border border-rule-soft bg-card p-3"
          >
            <p className="font-sans text-sm text-ink">
              {assumption?.statement ?? link.assumption_id}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Link direction"
                className="min-h-9 rounded-ui border border-rule-soft bg-card px-2 font-sans text-sm text-ink"
                value={link.direction}
                onChange={(event) =>
                  onChange(
                    links.map((current, linkIndex) =>
                      linkIndex === index
                        ? {
                            ...current,
                            direction: event.target
                              .value as AssumptionLinkProposal["direction"],
                          }
                        : current,
                    ),
                  )
                }
              >
                <option value="supports">Supports</option>
                <option value="contradicts">Contradicts</option>
                <option value="mixed">Mixed</option>
                <option value="irrelevant">Irrelevant</option>
                <option value="unclear">Unclear</option>
              </select>
              {link.rationale ? (
                <p className="w-full font-sans text-xs text-ink-3">{link.rationale}</p>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant={link.accepted ? "outline" : "default"}
                onClick={() =>
                  onChange(
                    links.map((current, linkIndex) =>
                      linkIndex === index
                        ? { ...current, accepted: !current.accepted }
                        : current,
                    ),
                  )
                }
              >
                {link.accepted ? "Accepted · click to undo" : "Accept"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  onChange(links.filter((_, linkIndex) => linkIndex !== index))
                }
              >
                Reject
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
