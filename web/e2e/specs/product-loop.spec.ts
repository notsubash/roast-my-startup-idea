import { test, expect } from "../fixtures/test";

import { createLaunchReadyWorkspace, launchFromGate, openReadinessGate } from "../fixtures/readiness";
import { waitForRunTerminalState } from "../fixtures/run";
import { expectWorkspaceTab } from "../fixtures/worksheet";

/**
 * Named product loop: create (fixture) → Case → Reviews → Run → iterate back to Case.
 * Deep Case CRUD stays @extended; this is the PR @core spine.
 */
test.describe("product loop", { tag: "@core" }, () => {
  test("create → case → review → run → iterate", async ({ page, request }) => {
    const detail = await createLaunchReadyWorkspace(request);
    const workspaceId = detail.workspace.id;

    await page.goto(`/workspaces/${workspaceId}/validation`);
    await expectWorkspaceTab(page, "Case");
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Start review" })).toBeVisible();

    await openReadinessGate(page, workspaceId);
    const runId = await launchFromGate(page);
    await expect(page).toHaveURL(new RegExp(`/run/${runId}$`));

    await waitForRunTerminalState(page, "completed");

    const continueBtn = page.getByRole("button", { name: "Continue on Case" });
    await expect(continueBtn).toBeVisible({ timeout: 30_000 });
    await continueBtn.click();

    await expect(page).toHaveURL(new RegExp(`/workspaces/${workspaceId}/validation`));
    await expectWorkspaceTab(page, "Case");
  });
});
