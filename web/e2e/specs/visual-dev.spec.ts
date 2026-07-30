import { test, expect } from "../fixtures/test";

test.describe("visual regression — /dev states", { tag: ["@core", "@visual"] }, () => {
  test.beforeEach(async ({ page }) => {
    // Baselines are Linux Chromium (CI). Windows font AA drifts on tall panels and
    // `--update-snapshots` here is what broke long-content on ubuntu.
    test.skip(
      process.platform === "win32" && !process.env.ALLOW_WIN_VISUAL,
      'Visual baselines are Linux Chromium. Use CI or Actions "Update visual snapshots". Set ALLOW_WIN_VISUAL=1 to force.',
    );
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

  for (const id of [
    "dev-review-dashboard-completed",
    "dev-review-dashboard-running",
    "dev-review-dashboard-failed",
    "dev-review-dashboard-cancelled",
    "dev-review-dashboard-long-content",
  ] as const) {
    test(`Review dashboard ${id}`, async ({ page }) => {
      const panel = page.getByTestId(id);
      await panel.scrollIntoViewIfNeeded();
      // Baselines are Linux Chromium. Refresh via Actions "Update visual snapshots"
      // — do not `--update-snapshots` on Windows (font AA drifts on tall panels).
      await expect(panel).toHaveScreenshot(`${id}.png`, {
        maxDiffPixelRatio: 0.02,
      });
    });
  }
});
