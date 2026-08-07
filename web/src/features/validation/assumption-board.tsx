"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";

import {
  ASSUMPTION_COLUMNS,
  type Assumption,
  type AssumptionStatus,
  type Evidence,
  type Experiment,
} from "@/lib/api/workspaces";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/ui/dialog";
import { EmptyState } from "@/ui/empty-state";
import { Label } from "@/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/select";

import { AiProvenanceNote } from "./ai-provenance-note";
import {
  EVIDENCE_TYPE_LABEL,
  EVIDENCE_TYPE_STYLE,
} from "./competitor-evidence";
import {
  ASSUMPTION_STATUS_LABEL,
  ASSUMPTION_STATUS_STYLE,
  ASSUMPTION_TYPE_LABEL,
  ASSUMPTION_TYPE_STYLE,
  EXPERIMENT_STATUS_LABEL,
  EXPERIMENT_STATUS_STYLE,
} from "./validation-labels";
import { cn } from "@/lib/utils";
import type { ValidationMutations } from "./use-validation-mutations";

/** Show this many cards per column before collapse. */
const COLUMN_PREVIEW = 4;

function AssumptionStatusControl({
  assumption,
  pendingId,
  announcement,
  onStatusChange,
}: {
  assumption: Assumption;
  pendingId: string | null;
  announcement: string | null;
  onStatusChange: (id: string, status: AssumptionStatus) => void;
}) {
  const pending = pendingId === assumption.id;
  const options = ASSUMPTION_COLUMNS.filter((status) => status !== assumption.status);

  if (assumption.status === "retired" || options.length === 0) return null;

  return (
    <div className="mt-3">
      <Label htmlFor={`assumption-status-${assumption.id}`} className="font-sans text-xs text-ink-muted">
        Move to
      </Label>
      <Select
        disabled={pending}
        onValueChange={(next) => onStatusChange(assumption.id, next as AssumptionStatus)}
      >
        <SelectTrigger
          id={`assumption-status-${assumption.id}`}
          className="mt-1 min-h-11"
          aria-busy={pending}
          aria-label="Move assumption to another status"
        >
          {pending ? (
            <span className="flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Updating…
            </span>
          ) : (
            <SelectValue placeholder="Move to…" />
          )}
        </SelectTrigger>
        <SelectContent>
          {options.map((status) => (
            <SelectItem key={status} value={status}>
              {ASSUMPTION_STATUS_LABEL[status]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {announcement ? (
        <p role="status" aria-live="polite" className="sr-only">
          {announcement}
        </p>
      ) : null}
    </div>
  );
}

function AssumptionDetailDialog({
  assumption,
  open,
  onOpenChange,
  workspaceId,
  linkedEvidence,
  linkedExperiments,
  pendingId,
  announcement,
  onStatusChange,
}: {
  assumption: Assumption | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId?: string;
  linkedEvidence: Evidence[];
  linkedExperiments: Experiment[];
  pendingId: string | null;
  announcement: string | null;
  onStatusChange: (id: string, status: AssumptionStatus) => void;
}) {
  if (!assumption) return null;

  const typeLabel = ASSUMPTION_TYPE_LABEL[assumption.type] ?? assumption.type;
  const typeStyle =
    ASSUMPTION_TYPE_STYLE[assumption.type] ?? "bg-paper-2 text-ink-muted border-rule-soft";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex rounded-ui border px-1.5 py-0.5 font-sans text-xs font-medium",
                typeStyle,
              )}
            >
              {typeLabel}
            </span>
            <Badge variant="default">
              {ASSUMPTION_STATUS_LABEL[assumption.status]}
            </Badge>
          </div>
          <DialogTitle className="text-left font-sans text-body leading-snug">
            {assumption.statement}
          </DialogTitle>
          <DialogDescription className="text-left">
            Linked evidence and experiments for this claim.
          </DialogDescription>
        </DialogHeader>

        <AiProvenanceNote provenance={assumption.ai_provenance} />

        <AssumptionStatusControl
          assumption={assumption}
          pendingId={pendingId}
          announcement={announcement}
          onStatusChange={onStatusChange}
        />

        <section className="space-y-2 border-t border-rule-soft pt-4">
          <h3 className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle">
            Evidence ({linkedEvidence.length})
          </h3>
          {linkedEvidence.length === 0 ? (
            <p className="font-sans text-sm text-ink-muted">
              No evidence linked yet. Log an interview quote or complete an experiment.
            </p>
          ) : (
            <ul className="space-y-2">
              {linkedEvidence.map((item) => {
                const typeStyleChip =
                  EVIDENCE_TYPE_STYLE[item.type] ??
                  "bg-paper-2 text-ink-muted border-rule-soft";
                return (
                  <li
                    key={item.id}
                    className="rounded-ui border border-rule-soft bg-paper-2/60 px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex rounded-ui border px-1.5 py-0.5 font-sans text-xs font-medium",
                          typeStyleChip,
                        )}
                      >
                        {EVIDENCE_TYPE_LABEL[item.type] ?? item.type}
                      </span>
                      {item.source ? (
                        <span className="font-sans text-xs text-ink-muted">{item.source}</span>
                      ) : null}
                    </div>
                    <p className="mt-1 line-clamp-3 font-sans text-sm text-ink">
                      {item.content}
                    </p>
                    {workspaceId ? (
                      <Link
                        href={`/workspaces/${workspaceId}/validation/evidence?evidence=${encodeURIComponent(item.id)}`}
                        className="mt-1 inline-block font-sans text-xs text-accent hover:underline"
                      >
                        Open in evidence
                      </Link>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="space-y-2 border-t border-rule-soft pt-4">
          <h3 className="font-sans text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle">
            Experiments ({linkedExperiments.length})
          </h3>
          {linkedExperiments.length === 0 ? (
            <p className="font-sans text-sm text-ink-muted">
              No experiments linked yet. Suggest or add a test for this assumption.
            </p>
          ) : (
            <ul className="space-y-2">
              {linkedExperiments.map((exp) => {
                const badge =
                  EXPERIMENT_STATUS_STYLE[exp.status]?.badge ??
                  "bg-paper-2 text-ink-muted border-rule-soft";
                return (
                  <li
                    key={exp.id}
                    className="rounded-ui border border-rule-soft bg-paper-2/60 px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex rounded-ui border px-1.5 py-0.5 font-sans text-xs font-medium",
                          badge,
                        )}
                      >
                        {EXPERIMENT_STATUS_LABEL[exp.status] ?? exp.status}
                      </span>
                    </div>
                    <p className="mt-1 font-sans text-sm font-medium text-ink">{exp.title}</p>
                    {exp.result ? (
                      <p className="mt-0.5 line-clamp-2 font-sans text-xs text-ink-muted">
                        {exp.result}
                      </p>
                    ) : null}
                    {workspaceId ? (
                      <Link
                        href={`/workspaces/${workspaceId}/validation/experiments?experiment=${encodeURIComponent(exp.id)}`}
                        className="mt-1 inline-block font-sans text-xs text-accent hover:underline"
                      >
                        Open experiment
                      </Link>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}

function AssumptionCard({
  assumption,
  evidenceCount,
  experimentCount,
  focused,
  onOpen,
}: {
  assumption: Assumption;
  evidenceCount: number;
  experimentCount: number;
  focused?: boolean;
  onOpen: (assumption: Assumption) => void;
}) {
  const style = ASSUMPTION_STATUS_STYLE[assumption.status];
  const typeLabel =
    ASSUMPTION_TYPE_LABEL[assumption.type] ?? assumption.type;
  const typeStyle =
    ASSUMPTION_TYPE_STYLE[assumption.type] ?? "bg-paper-2 text-ink-muted border-rule-soft";

  return (
    <Card
      id={`assumption-${assumption.id}`}
      role="button"
      tabIndex={0}
      aria-label={`Open assumption: ${assumption.statement}`}
      onClick={() => onOpen(assumption)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(assumption);
        }
      }}
      className={cn(
        "cursor-pointer p-3 transition-shadow hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        style.tint,
        focused && "ring-2 ring-accent/40",
      )}
    >
      <div className="flex flex-wrap items-start gap-2">
        <span
          className={cn(
            "inline-flex rounded-ui border px-1.5 py-0.5 font-sans text-xs font-medium",
            typeStyle,
          )}
        >
          {typeLabel}
        </span>
        <Badge variant="default" className="shrink-0">
          {ASSUMPTION_STATUS_LABEL[assumption.status]}
        </Badge>
      </div>
      <p className="mt-2 font-sans text-sm text-ink">{assumption.statement}</p>
      <AiProvenanceNote provenance={assumption.ai_provenance} />
      <p className="mt-2 font-sans text-xs text-ink-muted">
        {evidenceCount} evidence · {experimentCount} experiments · Open for links
      </p>
    </Card>
  );
}

function CollapsibleColumn({
  status,
  assumptions,
  evidenceByAssumption,
  experimentsByAssumption,
  focusAssumptionId,
  onOpen,
}: {
  status: AssumptionStatus;
  assumptions: Assumption[];
  evidenceByAssumption: Map<string, number>;
  experimentsByAssumption: Map<string, number>;
  focusAssumptionId?: string | null;
  onOpen: (assumption: Assumption) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const style = ASSUMPTION_STATUS_STYLE[status];
  const count = assumptions.length;
  const hidden = count > COLUMN_PREVIEW ? count - COLUMN_PREVIEW : 0;
  const visible = expanded || hidden === 0 ? assumptions : assumptions.slice(0, COLUMN_PREVIEW);

  return (
    <div role="listitem" className="min-w-0 space-y-2">
      <h3 className="flex items-center gap-2 font-sans text-meta font-semibold uppercase tracking-wide">
        <span className={cn("size-2 shrink-0 rounded-full", style.dot)} aria-hidden />
        <span className={style.text}>{ASSUMPTION_STATUS_LABEL[status]}</span>
        <span className="ml-auto font-mono text-xs tabular-nums text-ink-subtle">{count}</span>
      </h3>
      <ul className="space-y-2">
        {visible.map((assumption) => (
          <li key={assumption.id}>
            <AssumptionCard
              assumption={assumption}
              evidenceCount={evidenceByAssumption.get(assumption.id) ?? 0}
              experimentCount={experimentsByAssumption.get(assumption.id) ?? 0}
              focused={focusAssumptionId === assumption.id}
              onOpen={onOpen}
            />
          </li>
        ))}
        {count === 0 ? (
          <p className="font-sans text-xs text-ink-muted">
            No {ASSUMPTION_STATUS_LABEL[status].toLowerCase()} assumptions
          </p>
        ) : null}
      </ul>
      {hidden > 0 ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-full"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "Show less" : `Show all ${count}`}
        </Button>
      ) : null}
    </div>
  );
}

/** @deprecated always true — kept for script callers */
export function shouldUseAssumptionBoard(_assumptionCount: number): boolean {
  return true;
}

export function AssumptionBoard({
  assumptions,
  mutations,
  onAddPrompt,
  fullWidth = false,
  showHeading = true,
  workspaceId,
  evidence = [],
  experiments = [],
  focusAssumptionId,
}: {
  assumptions: Assumption[];
  mutations: ValidationMutations;
  /** Opens Add assumption when empty state CTA is used. */
  onAddPrompt?: () => void;
  fullWidth?: boolean;
  showHeading?: boolean;
  workspaceId?: string;
  evidence?: Evidence[];
  experiments?: Experiment[];
  focusAssumptionId?: string | null;
}) {
  const { statusMutation } = mutations;
  const [announcement, setAnnouncement] = useState<{ id: string; message: string } | null>(
    null,
  );
  const [detailId, setDetailId] = useState<string | null>(focusAssumptionId ?? null);
  const [prevFocusAssumptionId, setPrevFocusAssumptionId] = useState(focusAssumptionId);
  // ponytail: mirror URL focus into detail without an effect (set-state-in-effect).
  if (focusAssumptionId !== prevFocusAssumptionId) {
    setPrevFocusAssumptionId(focusAssumptionId);
    if (focusAssumptionId) setDetailId(focusAssumptionId);
  }
  const pendingId = statusMutation.isPending
    ? (statusMutation.variables?.id ?? null)
    : null;

  const byColumn = useMemo(() => {
    const map: Record<AssumptionStatus, Assumption[]> = {
      untested: [],
      testing: [],
      supported: [],
      contradicted: [],
      retired: [],
    };
    for (const assumption of assumptions) {
      map[assumption.status]?.push(assumption);
    }
    return map;
  }, [assumptions]);

  const evidenceByAssumption = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of evidence) {
      for (const id of item.assumption_ids) {
        map.set(id, (map.get(id) ?? 0) + 1);
      }
    }
    return map;
  }, [evidence]);

  const experimentsByAssumption = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of experiments) {
      if (!item.assumption_id) continue;
      map.set(item.assumption_id, (map.get(item.assumption_id) ?? 0) + 1);
    }
    return map;
  }, [experiments]);

  const detailAssumption = useMemo(
    () => assumptions.find((a) => a.id === detailId) ?? null,
    [assumptions, detailId],
  );

  const linkedEvidence = useMemo(
    () =>
      detailId
        ? evidence.filter((item) => item.assumption_ids.includes(detailId))
        : [],
    [evidence, detailId],
  );

  const linkedExperiments = useMemo(
    () =>
      detailId
        ? experiments.filter((item) => item.assumption_id === detailId)
        : [],
    [experiments, detailId],
  );

  const handleStatusChange = (id: string, status: AssumptionStatus) => {
    statusMutation.mutate(
      { id, status },
      {
        onSuccess: () =>
          setAnnouncement({
            id,
            message: `Moved to ${ASSUMPTION_STATUS_LABEL[status]}`,
          }),
      },
    );
  };

  return (
    <section
      aria-labelledby={showHeading ? "assumption-board-heading" : undefined}
      className={cn(fullWidth && "-mx-0 max-w-none md:-mx-4")}
    >
      {showHeading ? (
        <h2
          id="assumption-board-heading"
          className="font-sans text-section font-semibold text-ink"
        >
          Assumption board
        </h2>
      ) : null}
      {assumptions.length === 0 ? (
        <EmptyState
          className="mt-4"
          title="No assumptions yet"
          description="Add the riskiest bets this idea depends on — then gather evidence against them."
          action={
            onAddPrompt ? (
              <Button type="button" variant="outline" onClick={onAddPrompt}>
                Add assumption
              </Button>
            ) : undefined
          }
        />
      ) : null}
      <div
        className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
        role="list"
        aria-label="Assumption kanban columns"
      >
        {ASSUMPTION_COLUMNS.map((col) => (
          <CollapsibleColumn
            key={col}
            status={col}
            assumptions={byColumn[col]}
            evidenceByAssumption={evidenceByAssumption}
            experimentsByAssumption={experimentsByAssumption}
            focusAssumptionId={focusAssumptionId}
            onOpen={(a) => setDetailId(a.id)}
          />
        ))}
      </div>

      <AssumptionDetailDialog
        assumption={detailAssumption}
        open={detailAssumption !== null}
        onOpenChange={(next) => {
          if (!next) setDetailId(null);
        }}
        workspaceId={workspaceId}
        linkedEvidence={linkedEvidence}
        linkedExperiments={linkedExperiments}
        pendingId={pendingId}
        announcement={
          announcement?.id === detailId ? announcement.message : null
        }
        onStatusChange={handleStatusChange}
      />
    </section>
  );
}
