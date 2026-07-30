import Link from "next/link";

import { GavelLogo } from "@/components/gavel-logo";
import { ContributionGraph } from "@/features/marketing/contribution-graph";
import { JUDGE_META } from "@/lib/sse/judges";
import type { JudgeId } from "@/lib/sse/types";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";

const JUDGE_IDS: JudgeId[] = ["vc", "engineer", "pm", "customer", "competitor"];

const STEPS = [
  {
    title: "Draft the case",
    body: "Turn a rough startup idea into a structured worksheet Gavel's panel can judge.",
  },
  {
    title: "Build the evidence trail",
    body: "Track assumptions, interviews, experiments, and judge asks as contributions in Gavel.",
  },
  {
    title: "Face the judges",
    body: "Five AI lenses debate the idea, score it, and show the proof needed to change their minds.",
  },
];

export function LandingPage() {
  return (
    <main className="relative min-h-dvh overflow-x-clip bg-paper text-ink">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[min(78vh,44rem)] bg-[radial-gradient(ellipse_70%_55%_at_40%_-5%,rgb(12_74_110/0.09),transparent_58%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[min(78vh,44rem)] opacity-[0.28] [background-image:linear-gradient(to_right,var(--rule-soft)_1px,transparent_1px),linear-gradient(to_bottom,var(--rule-soft)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
        aria-hidden
      />

      <nav
        className="relative mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 md:px-8"
        aria-label="Marketing"
      >
        <Link
          href="/"
          className="inline-flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
        >
          <GavelLogo size={36} showName />
        </Link>
        <Link
          href="/workspaces"
          className="inline-flex min-h-11 items-center rounded-ui px-3 font-sans text-sm font-semibold text-ink-muted transition-colors duration-200 hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
        >
          Open app
        </Link>
      </nav>

      <section className="relative mx-auto w-full max-w-6xl px-4 pb-16 pt-10 md:px-8 md:pb-24 md:pt-16">
        <div className="max-w-3xl animate-fade-rise">
          <p className="font-sans text-display-md font-semibold tracking-tight text-cta lg:text-display-home">
            Gavel
          </p>
          <h1 className="mt-3 max-w-[16ch] font-sans text-display-md font-semibold tracking-tight text-ink md:text-display-home lg:text-display-lg">
            Put your startup idea on trial.
          </h1>
          <p className="mt-6 max-w-[42ch] font-sans text-lg leading-relaxed text-ink-muted md:text-xl">
            Validate first. Five AI judges when you&apos;re ready. Zero sugarcoating.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/workspaces/new">Start free</Link>
            </Button>
            <Link
              href="#how-it-works"
              className="inline-flex min-h-11 items-center rounded-ui border border-rule-soft bg-card px-5 py-3 font-sans text-base font-semibold text-ink transition-colors duration-200 hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
            >
              How Gavel works
            </Link>
          </div>
        </div>
      </section>

      <section
        className="relative mx-auto w-full max-w-6xl px-4 pb-12 md:px-8 md:pb-16"
        aria-labelledby="judges-heading"
      >
        <div className="border-t border-rule-soft pt-12 md:pt-16">
          <p className="font-sans text-meta font-semibold uppercase tracking-widest text-cta">
            The panel
          </p>
          <h2
            id="judges-heading"
            className="mt-3 max-w-xl font-sans text-title font-semibold tracking-tight text-ink md:text-section"
          >
            Five judges, five ways to fail.
          </h2>
          <p className="mt-3 max-w-2xl font-sans text-base leading-relaxed text-ink-muted">
            Funding, feasibility, product, customer, and competitor risk stay separate
            so the next action is obvious.
          </p>
          <ul className="mt-10 grid gap-0 sm:grid-cols-2 lg:grid-cols-5 lg:gap-0">
            {JUDGE_IDS.map((id, index) => {
              const judge = JUDGE_META[id];
              return (
                <li
                  key={id}
                  className={cn(
                    "border-rule-soft py-5 sm:px-4 sm:py-6",
                    index > 0 && "border-t sm:border-t-0 sm:border-l",
                    index === 0 && "sm:pl-0",
                    index === JUDGE_IDS.length - 1 && "sm:pr-0",
                  )}
                >
                  <span
                    className={cn("mb-3 block size-2.5 rounded-full", judge.dotClass)}
                    aria-hidden
                  />
                  <p className="font-sans text-base font-semibold text-ink">{judge.name}</p>
                  <p className="mt-1 font-sans text-sm text-ink-muted">{judge.lensTag}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section
        id="how-it-works"
        className="relative mx-auto w-full max-w-6xl px-4 py-12 md:px-8 md:py-16"
        aria-labelledby="how-it-works-heading"
      >
        <div className="border-t border-rule-soft pt-12 md:pt-16">
          <h2
            id="how-it-works-heading"
            className="font-sans text-title font-semibold tracking-tight text-ink md:text-section"
          >
            How Gavel works
          </h2>
          <p className="mt-3 max-w-2xl font-sans text-base leading-relaxed text-ink-muted">
            One loop: draft, gather proof, face the panel, then do the next falsifiable
            step on Case.
          </p>
          <ol className="mt-10 grid gap-0 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className={cn(
                  "relative border-rule-soft py-6 md:border-l md:px-6 md:py-0",
                  index === 0 && "md:border-l-0 md:pl-0",
                  index < STEPS.length - 1 && "border-b md:border-b-0",
                )}
              >
                <span className="font-mono text-sm font-bold tabular-nums text-cta">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-3 font-sans text-lg font-semibold text-ink">
                  {step.title}
                </h3>
                <p className="mt-2 max-w-[36ch] font-sans text-sm leading-relaxed text-ink-muted">
                  {step.body}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        className="relative mx-auto w-full max-w-6xl px-4 py-10 md:px-8"
        aria-labelledby="contribution-section-heading"
      >
        <h2 id="contribution-section-heading" className="sr-only">
          Your validation trail
        </h2>
        <ContributionGraph />
      </section>

      <section className="relative mx-auto w-full max-w-6xl px-4 py-14 md:px-8 md:pb-20">
        <div className="border-t border-rule-soft pt-12 text-center md:pt-16">
          <h2 className="font-sans text-title font-semibold tracking-tight text-ink md:text-section">
            Stop guessing. Put it on the stand.
          </h2>
          <p className="mx-auto mt-4 max-w-xl font-sans text-base leading-relaxed text-ink-muted">
            Start with a worksheet, collect the missing proof, then let Gavel&apos;s
            panel tell you what to fix before you build.
          </p>
          <div className="mt-8">
            <Button asChild size="lg">
              <Link href="/workspaces/new">Start free</Link>
            </Button>
          </div>
        </div>
      </section>

      <footer className="relative border-t border-rule-soft py-6">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 font-sans text-sm text-ink-muted md:px-8">
          <GavelLogo size={28} showName />
          <Link href="/workspaces" className="font-semibold text-cta hover:underline">
            Open app
          </Link>
        </div>
      </footer>
    </main>
  );
}
