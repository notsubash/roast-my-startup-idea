# Phase 4 resilience report

Date: 2026-07-28  
Authority: `docs/ui-ux-master-plan.md` Phase 4

## Shared shells

| Primitive | Path | Role |
| --- | --- | --- |
| ErrorState | `web/src/ui/error-state.tsx` | Full-region load/query failure + Retry |
| EmptyState | `web/src/ui/empty-state.tsx` | Empty lists with product vocabulary |
| OfflineBanner | `web/src/components/offline-banner.tsx` | `navigator.onLine` banner + reload Retry + Dismiss |
| useOnlineStatus | `web/src/hooks/use-online-status.ts` | Browser online signal |

No offline write queue (YAGNI). API health footer remains informational.

## Route matrix

| Surface | Loading | Empty | Error | Partial | Offline |
| --- | :---: | :---: | :---: | :---: | :---: |
| Ideas | Y | Y | Y + Retry | Soft runs join | Shell banner |
| Case | Y | EmptyState lists | Y + Retry | Checklist independent | Shell banner |
| Pitch | Y | N/A | Y + Retry | Versions/diff retry | Shell banner |
| Reviews | Y | EmptyState | Y + Retry | Handoff/runs independent | Shell banner |
| Run | Y | N/A | ErrorState + SSE | Judge columns | Shell + SSE |
| History | Y | Y | Y + Retry | Soft panel fallback | Shell banner |
| Settings | N/A | N/A | localStorage save toast | N/A | Shell banner |

## /dev coverage

`WorkspaceListStatePanels` + gallery primitives: loading, ErrorState, EmptyState, offline panel, Skeleton (`data-testid` hooks for visual lane).

## Scorecard refresh (vs Phase 1)

| Route | Phase 1 | Phase 4 | Notes |
| --- | ---: | ---: | --- |
| Ideas | 4 | 5 | Error retry + shared shell |
| Case | 2 | 4 | Empties + ErrorState; a11y closed |
| Pitch | 4 | 5 | Main-load Retry |
| Reviews | 4 | 5 | Error/empty shells |
| Run | 4 | 5 | ErrorState alignment |
| History | 4 | 5 | ErrorState |
| Settings | 4 | 4 | Storage failure toast |
| /dev | 2 | 4 | Resilience panels |

Quality floor for Phase 4 exit: core routes ≥ 4 on resilience/a11y dimensions.
