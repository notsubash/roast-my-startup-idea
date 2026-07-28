/**
 * Token lint: Precision Workbench lock (Phase 2).
 * Run: npm run test:token-lint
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
    else if (/\.(tsx?|css)$/.test(name)) out.push(p);
  }
  return out;
}

const tokens = read("src/styles/tokens.css");

assert.match(tokens, /--paper:\s*#f4f4f5/, "paper must be cool zinc #f4f4f5");
assert.match(tokens, /--paper-2:\s*#e4e4e7/, "paper-2 must be zinc #e4e4e7");
assert.match(tokens, /--ink:\s*#0a0a0b/, "ink must be #0a0a0b");
assert.match(tokens, /--cta:\s*#0c4a6e/, "cta/accent must be steel #0c4a6e");
assert.match(tokens, /--judge-pm:\s*#6d28d9/, "judge-pm must match DESIGN.md");
assert.doesNotMatch(tokens, /\[data-ui-shell-v2\]/, "warm Path A shell override must be removed");
assert.doesNotMatch(tokens, /#fbfbfa|#f4f3f1|#e8e6e3/, "warm cream hex leftovers banned");
assert.doesNotMatch(tokens, /--ai-processing/, "purple ai-processing token banned");
assert.doesNotMatch(tokens, /#5b21b6/, "purple AI hex banned");

const layout = read("src/app/layout.tsx");
assert.match(layout, /geist\/font\/sans/, "Geist Sans required");
assert.match(layout, /geist\/font\/mono/, "Geist Mono required");
assert.doesNotMatch(layout, /Plus_Jakarta_Sans|JetBrains_Mono/, "Jakarta/JetBrains must be gone");
assert.doesNotMatch(layout, /data-ui-shell-v2/, "shell v2 warm attribute must be gone");

const button = read("src/ui/button.tsx");
const cta = read("src/lib/cta-classes.ts");
assert.match(tokens, /--ink-hover:\s*#27272a/, "ink-hover required for primary button affordance");
assert.match(tokens, /--ink-pressed:\s*#000000/, "ink-pressed required for primary button press");
assert.match(tokens, /--on-ink:\s*#ffffff/, "on-ink required for labels on ink fills");
assert.match(button, /bg-ink/, "Button default must be ink primary");
assert.match(button, /text-on-ink/, "Button default must use text-on-ink (not text-card)");
assert.match(button, /hover:bg-ink-hover/, "Button hover must use ink-hover");
assert.doesNotMatch(
  button,
  /default:.*bg-cta/,
  "Button default must not use accent fill as primary",
);
assert.doesNotMatch(button, /default:.*text-card/, "text-card on ink fills is invisible when it fails to apply");
assert.match(cta, /bg-ink/, "heatCtaClass must be ink primary");
assert.match(cta, /text-on-ink/, "heatCtaClass must use text-on-ink (Links inherit body ink)");
assert.match(cta, /hover:bg-ink-hover/, "heatCtaClass hover must use ink-hover");
assert.doesNotMatch(cta, /text-card/, "heatCtaClass must not use text-card");

const globals = read("src/app/globals.css");
assert.doesNotMatch(globals, /--color-ai-processing|--ai-processing/, "ai-processing theme color banned");

const bannedInSrc = [
  { re: /#fbfbfa|#f4f3f1|#e8e6e3/g, label: "warm cream hex" },
  { re: /#5b21b6/g, label: "purple AI hex" },
  { re: /text-ai-processing/g, label: "text-ai-processing utility" },
  { re: /text-\[10px\]|text-\[11px\]/g, label: "off-scale type" },
];

const hits = [];
for (const file of walk(srcRoot)) {
  const text = readFileSync(file, "utf8");
  const rel = relative(root, file).replace(/\\/g, "/");
  for (const { re, label } of bannedInSrc) {
    re.lastIndex = 0;
    if (re.test(text)) hits.push(`${rel}: ${label}`);
  }
}

assert.equal(hits.length, 0, `token drift:\n${hits.join("\n")}`);

console.log("token-lint: ok");
