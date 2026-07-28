import { test, expect } from "../fixtures/test";

test.describe("visual regression — /dev states", { tag: ["@core", "@visual"] }, () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/dev");
    await expect(page.getByRole("heading", { name: "Component gallery" })).toBeVisible({
      timeout: 30_000,
    });
  });

  test("ErrorState panel", async ({ page }) => {
    const panel = page.getByTestId("dev-error-state");
    await panel.scrollIntoViewIfNeeded();
    await expect(panel).toHaveScreenshot("dev-error-state.png", {
      maxDiffPixelRatio: 0.02,
    });
  });

  test("EmptyState panel", async ({ page }) => {
    const panel = page.getByTestId("dev-empty-state");
    await panel.scrollIntoViewIfNeeded();
    await expect(panel).toHaveScreenshot("dev-empty-state.png", {
      maxDiffPixelRatio: 0.02,
    });
  });

  test("Skeleton panel", async ({ page }) => {
    const panel = page.getByTestId("dev-skeleton");
    await panel.scrollIntoViewIfNeeded();
    await expect(panel).toHaveScreenshot("dev-skeleton.png", {
      maxDiffPixelRatio: 0.02,
    });
  });

  test("Offline banner panel", async ({ page }) => {
    const panel = page.getByTestId("dev-offline-banner");
    await panel.scrollIntoViewIfNeeded();
    await expect(panel).toHaveScreenshot("dev-offline-banner.png", {
      maxDiffPixelRatio: 0.02,
    });
  });
});
