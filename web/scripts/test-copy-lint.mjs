/**
 * Copy lint: founder-facing vocabulary lock (Phase 2).
 * Run: npm run test:copy-lint
 *
 * Wire keys (phase: "roast", verdict.roast, file names) are allowed.
 * Banned phrases target UI strings founders see.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcRoot = join(root, "src");

function read(rel) {
  return readFileSync(join(root, rel), "utf8");
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

/** Phrases that must not appear in founder-facing UI source. */
const BANNED_PHRASES = [
  "Roast my idea",
  "Complete experiment",
  "Refine this idea",
  "Launch roast",
  "Could not start roast",
  "another roast",
  "before the roast",
  "refine an idea",
  "Individual Roasts",
  "Roast phase",
  "Loading post-roast",
  "post-roast handoff items",
  "refines prior run",
];

const copy = read("src/features/run/run-page-copy.ts");
assert.match(copy, /export const GLOSSARY/);
assert.match(copy, /export const DIALOG_COPY/);
assert.match(copy, /continueOnCase:\s*"Continue on Case"/);
assert.match(copy, /openOnCase:\s*"Open on Case"/);
assert.match(copy, /startReview:\s*"Start review"/);
assert.match(copy, /revisePitch:\s*"Revise pitch"/);
assert.doesNotMatch(copy, /refine an idea/);

const PRIMARY_CTA_LABELS = [
  "Start free",
  "Start review",
  "Open on Case",
  "Continue on Case",
  "Submit evidence",
  "Revise pitch",
  "Save",
  "Submit",
  "New idea",
  "Create your first idea",
  "Open review",
  // Case-local (D-010)
  "Log interview",
  "Add evidence",
  "Start experiment",
  "Continue experiment",
  "Map competitors",
];
for (const label of PRIMARY_CTA_LABELS) {
  assert.ok(label.length > 0);
}
assert.ok(!PRIMARY_CTA_LABELS.includes("Roast my idea"));
assert.ok(!PRIMARY_CTA_LABELS.includes("Complete experiment"));
assert.ok(!PRIMARY_CTA_LABELS.includes("Refine this idea"));
assert.ok(PRIMARY_CTA_LABELS.includes("Log interview"));
assert.ok(PRIMARY_CTA_LABELS.includes("Map competitors"));

const shell = read("src/components/app-shell-v2.tsx");
assert.match(shell, /secondaryCtaClass/);
assert.doesNotMatch(shell, /heatCtaClass/, "sidebar must not import heatCtaClass (D-011)");
assert.match(shell, /New idea/);

const hits = [];
for (const file of walk(srcRoot)) {
  const text = readFileSync(file, "utf8");
  const rel = relative(root, file).replace(/\\/g, "/");
  // Glossary documents banned words as values — skip those two lines only via phrase list
  // (bannedRoast: "roast" is fine; multi-word bans still apply).
  for (const phrase of BANNED_PHRASES) {
    if (text.includes(phrase)) hits.push(`${rel}: "${phrase}"`);
  }
}

assert.equal(hits.length, 0, `copy vocabulary leaks:\n${hits.join("\n")}`);

console.log("copy-lint: ok");
