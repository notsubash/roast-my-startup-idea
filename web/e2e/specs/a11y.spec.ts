import AxeBuilder from "@axe-core/playwright";

import { test, expect } from "../fixtures/test";
import { createLaunchReadyWorkspace } from "../fixtures/readiness";
import { createStubRun, waitForRunTerminalState } from "../fixtures/run";

test.describe("accessibility", { tag: ["@core", "@a11y"] }, () => {
  test("Ideas list has no serious axe violations", async ({ page }) => {
    await page.goto("/workspaces");
    await expect(
      page.getByRole("heading", { name: "Your ideas on trial" }),
    ).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();

    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  });

  test("Case and completed Run have no serious axe violations", async ({
    page,
    request,
  }) => {
    const detail = await createLaunchReadyWorkspace(request);
    const workspaceId = detail.workspace.id;

    await page.goto(`/workspaces/${workspaceId}/validation`);
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible({
      timeout: 15_000,
    });

    const caseResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      caseResults.violations,
      JSON.stringify(caseResults.violations, null, 2),
    ).toEqual([]);

    const created = await createStubRun(request, workspaceId);
    await page.goto(`/run/${created.run_id}`);
    await waitForRunTerminalState(page, "completed");

    const runResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      runResults.violations,
      JSON.stringify(runResults.violations, null, 2),
    ).toEqual([]);

    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    // Native <summary> is exposed as generic in Playwright (same as More menu).
    const fullRationale = page.locator("summary").filter({ hasText: "Strengths & risks" });
    await fullRationale.focus();
    await expect(fullRationale).toBeFocused();
  });

  test("keyboard reaches Ideas primary CTA and Skip link is focusable", async ({
    page,
  }) => {
    await page.goto("/workspaces");
    await expect(
      page.getByRole("heading", { name: "Your ideas on trial" }),
    ).toBeVisible();

    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: /skip to main content/i });
    await expect(skip).toBeFocused();

    const newIdea = page
      .getByRole("link", { name: /New idea|Create your first idea/i })
      .first();
    await newIdea.focus();
    await expect(newIdea).toBeFocused();
  });
});
