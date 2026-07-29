import { test, expect } from "../fixtures/test";

import { E2E_API_URL } from "../fixtures/api";
import { createLaunchReadyWorkspace } from "../fixtures/readiness";
import {
  createStubRun,
  fetchJudgeBriefExport,
  fetchWorkspaceMarkdownExport,
  waitForRunTerminalState,
  waitForStubRunCompleted,
} from "../fixtures/run";

test.describe.serial("history, exports, and settings", { tag: "@extended" }, () => {
  let workspaceId: string;
  let workingName: string;
  let completedRunId: string;

  test.beforeAll(async ({ request }) => {
    const detail = await createLaunchReadyWorkspace(request);
    workspaceId = detail.workspace.id;
    workingName = detail.current_version.worksheet.working_name as string;
    const created = await createStubRun(request, workspaceId);
    completedRunId = created.run_id;
    await waitForStubRunCompleted(request, completedRunId);
  });

  test("lists idea KPIs (score / next action) on Ideas after a completed review", async ({
    page,
  }) => {
    await page.goto("/workspaces");
    await expect(page.getByRole("heading", { name: "Your ideas on trial" })).toBeVisible();
    await expect(page.getByRole("heading", { name: workingName })).toBeVisible();
    const row = page.getByRole("listitem").filter({ hasText: workingName });
    await expect(
      row.getByRole("link", {
        name: /Open on Case|Continue on Case|Submit evidence|Revise pitch|Open review|View failed|View cancelled/i,
      }),
    ).toBeVisible();
  });

  test("links a completed run back to its workspace", async ({ page }) => {
    await page.goto(`/run/${completedRunId}`);
    await waitForRunTerminalState(page, "completed");
    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: workingName }).click();
    await expect(page).toHaveURL(new RegExp(`/workspaces/${workspaceId}/validation`));
  });

  test("downloads workspace markdown export from the Case UI", async ({ page }) => {
    await page.goto(`/workspaces/${workspaceId}/validation`);

    const downloadPromise = page.waitForEvent("download");
    await page.locator("summary").filter({ hasText: "More actions" }).click();
    await page.getByRole("button", { name: "Export markdown" }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/-export\.md$/);
    const path = await download.path();
    expect(path).toBeTruthy();
  });

  test("returns a valid judge brief export for the latest worksheet", async ({ request }) => {
    const brief = await fetchJudgeBriefExport(request, workspaceId);
    expect(brief).toContain(workingName);
    expect(brief.toLowerCase()).toMatch(/judge|brief|worksheet/);
  });

  test("returns workspace markdown via export API", async ({ request }) => {
    const markdown = await fetchWorkspaceMarkdownExport(request, workspaceId);
    expect(markdown).toContain(workingName);
    expect(markdown).toContain("## Worksheet");
  });

  test("persists advanced settings in local storage", async ({ page }) => {
    await page.goto("/settings");
    await page.getByLabel("Model runtime").click();
    await page.getByRole("option", { name: "Local (free, slower)" }).click();
    await page.getByRole("switch", { name: "Enable web search for new reviews" }).click();

    const stored = await page.evaluate(() => localStorage.getItem("rms-advanced-settings"));
    expect(stored).toContain('"model_runtime":"local"');
    expect(stored).toContain('"enable_web_search":true');
  });

  test("Ideas list still loads when the runs API fails", async ({ page }) => {
    await page.route(`**${E2E_API_URL}/api/runs**`, (route) => route.abort("failed"));
    await page.goto("/workspaces");
    await expect(page.getByRole("heading", { name: "Your ideas on trial" })).toBeVisible();
    await expect(page.getByRole("heading", { name: workingName })).toBeVisible();
  });
});
