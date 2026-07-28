# Motion system

Authority: `DESIGN.md` Precision Workbench · tokens in `web/src/styles/tokens.css` · globals in `web/src/app/globals.css`.  
Locked: Phase 2 (2026-07-28).

Operate mode: motion clarifies state and hierarchy. It is not decoration.

---

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| `--ease` | `cubic-bezier(0.2, 0, 0, 1)` | Default product easing (exponential-ish ease-out) |
| `--dur-in` | `200ms` | Entrances, color transitions, stamp/round/fade/delta |
| `--dur-out` | `250ms` | Exits / dismissals (prefer this over inventing 300ms) |

Tailwind `duration-200` / `duration-300` on controls is allowed when it matches hover/focus color changes; prefer `--dur-in` for authored keyframe classes.

Progress fill uses `250ms` + `--ease` (aligned with `--dur-out`).

---

## Allowed motion families

1. **Color / opacity transitions** on interactive controls (`transition-colors duration-200`).
2. **Surface row hover** (`.surface-row`) — background only, `--dur-in` + `--ease`.
3. **Authored keyframes** (globals):
   - `.animate-stamp-slam` — verdict/stamp reveal
   - `.animate-round-enter` — debate round enter
   - `.animate-fade-rise` — soft content enter
   - `.animate-delta-pop` — score delta callout
   - `.animate-progress-fill` — readiness/progress width
4. **Number lerp** via `use-animated-number` (skips when reduced motion).
5. **Disclosure** — chevron rotate / height expand with short duration; no bounce.

One authored moment per surface fold is enough. Do not stack stamp + fade-rise + delta-pop on the same node.

---

## Reduced motion

Global kill-switch in `globals.css`:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

JS: `use-animated-number` must skip interpolation when `prefers-reduced-motion: reduce`.  
Components may also use Tailwind `motion-reduce:*` / `motion-safe:*` for local overrides.

**Rule:** Status must remain understandable with all motion disabled (text, icons, static bars).

---

## Bans

- Decorative bounce, springy overshoot, or infinite attention loops (pulsing CTAs, looping sparkles).
- Motion as the **only** status cue (spinner without label; color flash without text).
- Parallax, scroll-jacking, or full-page entrance choreography inside the workbench.
- Zero-offset colored glow “shadows” as motion flair.
- Durations outside ~150–300ms for UI chrome without a decision-log entry.

---

## Adding motion

1. Prefer an existing family above.
2. If new, add a tokenized duration/easing (or reuse `--dur-in` / `--ease`) and document it here.
3. Verify reduced-motion path.
4. Log non-trivial additions in `docs/design/design-decision-log.md`.
