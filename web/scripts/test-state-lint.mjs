/**
 * Phase 4 state-contract lint: ErrorState + /dev coverage for resilience shells.
 * Run: npm run test:state-lint
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const featuresRoot = join(root, "src", "features");

function read(rel) {
  return readFileSync(join(root, rel), "utf8");
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx$/.test(name)) out.push(p);
  }
  return out;
}

const errorState = read("src/ui/error-state.tsx");
assert.match(errorState, /role="alert"/, "ErrorState must use role=alert");
assert.match(errorState, /export function ErrorState/, "ErrorState export required");

const emptyState = read("src/ui/empty-state.tsx");
assert.match(emptyState, /export function EmptyState/, "EmptyState export required");

const offlineBanner = read("src/components/offline-banner.tsx");
assert.match(offlineBanner, /useOnlineStatus/, "OfflineBanner must use online hook");
assert.match(offlineBanner, /You are offline/, "OfflineBanner copy required");

const shell = read("src/components/app-shell-v2.tsx");
assert.match(shell, /OfflineBanner/, "App shell must mount OfflineBanner");

const galleryStates = read("src/app/(app)/dev/dev-workspace-list-states.tsx");
assert.match(galleryStates, /data-testid="dev-error-state"/, "/dev must cover ErrorState");
assert.match(galleryStates, /data-testid="dev-empty-state"/, "/dev must cover EmptyState");
assert.match(galleryStates, /data-testid="dev-offline-banner"/, "/dev must cover offline panel");

const gallery = read("src/app/(app)/dev/dev-gallery.tsx");
assert.match(gallery, /ErrorState/, "/dev gallery must import ErrorState");
assert.match(gallery, /data-testid="dev-skeleton"/, "/dev must cover Skeleton");

/** Full-page fail paragraphs without ErrorState — allow toasts and field helpers. */
const banned = /<p[^>]*role="alert"[^>]*>[\s\S]*?(Could not load|unavailable|Is the API running)/i;
const allow = new Set([
  // Nested partial panels may still use compact alerts until fully migrated.
]);

const hits = [];
for (const file of walk(featuresRoot)) {
  const rel = relative(root, file).replace(/\\/g, "/");
  if (allow.has(rel)) continue;
  const text = readFileSync(file, "utf8");
  if (text.includes("ErrorState")) continue;
  if (banned.test(text)) hits.push(rel);
}

assert.equal(
  hits.length,
  0,
  `Full-page error alerts must use ErrorState:\n${hits.join("\n")}`,
);

console.log("test-state-lint: ok");
