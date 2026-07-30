# Phase 3 copy consistency report

Date: 2026-07-28  
Authority: `docs/design/content-and-voice-rules.md`, D-010–D-012.

## Allowlist remaps

| Before | After | Where |
| --- | --- | --- |
| Save workspace | Save | Create (`worksheet-wizard`) |
| Edit pitch | Revise pitch | `derivePrimaryAction` |
| Go to validation | Continue on Case | `derivePrimaryAction` |
| Continue validation / Test pricing / Test channel | Add evidence | Case stage labels |
| Scan competitors (menu) | Map competitors | `ValidationActionBar` |
| Save worksheet / Save as version N | Save | Pitch editor heat slot |
| Review an idea (History empty) | Create your first idea | Dead `run-history-list` |
| Revise from evidence (heat) | Revise pitch (outline) | Experiment revise prompt |

## Case-local heat verbs (D-010)

Added to allowlist + lint lists: Log interview, Add evidence, Start experiment, Continue experiment, Map competitors. Cross-surface heat unchanged.

## Shell (D-011)

Sidebar **New idea** → `secondaryCtaClass`. Page heat create remains on Ideas (non-empty) and empty **Create your first idea**.

## Wire-key exceptions (unchanged)

Schema / SSE / phase id may remain `roast`. UI maps to Review (`phase-rail`, `RelatedRoasts` display copy, handoff component filename). Do not extend roast into new founder-facing nouns.

## Verification

- `npm run test:copy-lint`
- `npm run test:ux-polish`
- `npm run test:derive-primary`
- `npm run test:token-lint`
