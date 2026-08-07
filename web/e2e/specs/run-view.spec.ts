import { test, expect } from "../fixtures/test";

import { E2E_API_URL } from "../fixtures/api";
import { createLaunchReadyWorkspace } from "../fixtures/readiness";
import {
  createStubRun,
  expandJudgeDetail,
  expectStubJudgeVerdicts,
  fetchRunEvents,
  getRunStatus,
  postAppeal,
  waitForRunPhase,
  waitForRunTerminalState,
  waitForStubRunCompleted,
} from "../fixtures/run";
import { listExperiments } from "../fixtures/validation";

test.describe.serial(
  "live run view, SSE, and post-run actions",
  { tag: "@core" },
  () => {
    let workspaceId: string;
    let completedRunId: string;

    test.beforeAll(async ({ request }) => {
      const detail = await createLaunchReadyWorkspace(request);
      workspaceId = detail.workspace.id;
      const created = await createStubRun(request, workspaceId);
      completedRunId = created.run_id;
      await waitForStubRunCompleted(request, completedRunId);
    });

    test("shows phase progression and stub judge verdicts while streaming", async ({
      page,
      request,
    }) => {
      const fresh = await createStubRun(request, workspaceId);
      await page.goto(`/run/${fresh.run_id}`);

      const rail = page.getByRole("navigation", { name: "Run progress" });
      await expect(rail).toBeVisible();
      await waitForRunPhase(page, "Review");
      await expect(
        page.getByRole("region", { name: "Review in progress" }),
      ).toBeVisible();
      await expect(page.getByRole("list", { name: "Judge scores" })).toBeVisible();
      await waitForRunTerminalState(page, "completed");
      await expect(rail.getByText("completed")).toHaveCount(3);
      await expectStubJudgeVerdicts(page);
      await expect(page.getByRole("region", { name: "Review decision" })).toBeVisible();
    });

    test("reconciles debate token deltas with final debate messages", async ({
      page,
    }) => {
      await page.goto(`/run/${completedRunId}`);
      await waitForRunTerminalState(page, "completed");

      // Timeline always shows reconciled hearing excerpts after completion.
      await expect(page.getByRole("region", { name: "Debate timeline" })).toContainText(
        "moat is thin until founders show repeat weekly usage",
      );

      const deepDive = page.getByRole("group", { name: "Deep dive" });
      const deepDiveSummary = deepDive.locator(":scope > summary");
      if ((await deepDiveSummary.count()) > 0) {
        const isOpen = await deepDive.evaluate((el) => (el as HTMLDetailsElement).open);
        if (!isOpen) await deepDiveSummary.click();
      }
      await expect(deepDive.getByLabel(/Round 1: The VC/i)).toContainText(
        "moat is thin until founders show repeat weekly usage",
      );
    });

    test("shows structured synthesis and run metrics after completion", async ({
      page,
    }) => {
      await page.goto(`/run/${completedRunId}`);
      await waitForRunTerminalState(page, "completed");

      const decision = page.getByRole("region", { name: "Review decision" });
      await expect(decision.getByRole("heading", { name: "Iterate" })).toBeVisible();
      await expect(page.getByRole("region", { name: "Biggest blocker" })).toBeVisible();
      await expect(page.getByRole("region", { name: "Next proof step" })).toBeVisible();
      await expect(
        page.getByRole("group", { name: "Advanced model output" }).or(
          page.locator("details").filter({ hasText: "Advanced model output" }),
        ),
      ).toBeVisible();
      // Completed runs hide scores behind Advanced model output (a11y tree).
      await expandJudgeDetail(page);
      await expect(
        page.getByRole("list", { name: "Judge scores" }).getByRole("listitem"),
      ).toHaveCount(5);
      await expect(page.getByRole("region", { name: "Debate timeline" })).toBeVisible();
      await expect(page.locator('footer[aria-label="Run metrics"]')).toContainText(
        /0 tokens|Review/i,
      );

      await page.setViewportSize({ width: 390, height: 844 });

      const decisionBox = await page
        .getByRole("region", { name: "Review decision" })
        .boundingBox();
      const blockerBox = await page
        .getByRole("region", { name: "Biggest blocker" })
        .boundingBox();
      const proofBox = await page
        .getByRole("region", { name: "Next proof step" })
        .boundingBox();
      const scoresBox = await page
        .getByRole("list", { name: "Judge scores" })
        .boundingBox();
      const timelineBox = await page
        .getByRole("region", { name: "Debate timeline" })
        .boundingBox();
      expect(
        decisionBox && blockerBox && proofBox && scoresBox && timelineBox,
      ).toBeTruthy();
      expect(decisionBox!.y).toBeLessThan(blockerBox!.y);
      expect(blockerBox!.y).toBeLessThanOrEqual(proofBox!.y + 1);
      expect(proofBox!.y).toBeLessThan(scoresBox!.y);
      expect(proofBox!.y).toBeLessThan(timelineBox!.y);
    });

    test("shows post-roast handoff on the completed run and judges page", async ({
      page,
      request,
    }) => {
      // Backend must persist stub handoff before UI can render it.
      const handoffRes = await request.get(
        `${E2E_API_URL}/api/runs/${completedRunId}/handoff`,
      );
      expect(handoffRes.ok(), await handoffRes.text()).toBeTruthy();
      const handoffBody = (await handoffRes.json()) as { items: unknown[] };
      expect(handoffBody.items.length).toBeGreaterThan(0);

      await page.goto(`/run/${completedRunId}`);
      await waitForRunTerminalState(page, "completed");
      // Completed Run uses compact disclosure; Judges keeps the full heading.
      await expect(
        page.getByRole("button", { name: /Add more from this review/i }),
      ).toBeVisible({ timeout: 30_000 });

      await page.goto(`/workspaces/${workspaceId}/judges`);
      await expect(
        page.getByRole("heading", { name: "Recommended for Case" }),
      ).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("checkbox").first()).toBeVisible();
      // Seed runs after Case match loads; wait through that paint.
      await expect(page.getByRole("button", { name: "Add to Case" })).toBeEnabled({
        timeout: 15_000,
      });
    });

    test("cancels a running stub run from the UI", async ({ page, request }) => {
      const created = await createStubRun(request, workspaceId);
      await page.goto(`/run/${created.run_id}`);
      await page.getByRole("button", { name: "Stop" }).click();
      await page.getByRole("button", { name: "Stop the run" }).click();
      await waitForRunTerminalState(page, "cancelled");
      await expect(
        page.getByRole("region", { name: "Review cancelled" }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Back to Case" }).first(),
      ).toBeVisible();
    });

    test("hydrates a completed run after refresh", async ({ page, request }) => {
      await page.goto(`/run/${completedRunId}`);
      await waitForRunTerminalState(page, "completed");

      await page.reload();
      await waitForRunTerminalState(page, "completed");
      await expectStubJudgeVerdicts(page);
      const status = await getRunStatus(request, completedRunId);
      expect(status.status).toBe("completed");
    });

    test("Open on Case persists synthesis experiment and focuses it", async ({
      page,
      request,
    }) => {
      const created = await createStubRun(request, workspaceId);
      await page.goto(`/run/${created.run_id}`);
      await waitForRunTerminalState(page, "completed");

      const continueBtn = page.getByRole("button", { name: "Open on Case" });
      await expect(continueBtn).toBeVisible({ timeout: 30_000 });
      await continueBtn.click();

      await expect(page).toHaveURL(
        /\/workspaces\/[^/]+\/validation\/experiments\?experiment=/,
        {
          timeout: 30_000,
        },
      );
      await expect(page.getByText(/Run five buyer interviews/i).first()).toBeVisible({
        timeout: 15_000,
      });
      // Threshold is inline on the focused experiment row (no Details disclosure).
      const experimentId = new URL(page.url()).searchParams.get("experiment");
      expect(experimentId).toBeTruthy();
      const experiments = await listExperiments(request, workspaceId);
      const seeded = experiments.find((e) => e.id === experimentId);
      expect(seeded).toBeTruthy();
      expect(seeded?.pass_fail_threshold).toBeTruthy();

      const focused = page.locator(`#experiment-${experimentId}`);
      await expect(focused).toBeVisible();
      await expect(focused.getByText(seeded!.pass_fail_threshold!)).toBeVisible();
      await expect(focused).toHaveAttribute("aria-current", "true");
    });

    test("submits evidence once and shows revised outcome", async ({
      page,
      request,
    }) => {
      const created = await createStubRun(request, workspaceId);
      await page.goto(`/run/${created.run_id}`);
      await waitForRunTerminalState(page, "completed");
      await expect(page.getByRole("button", { name: "Open on Case" })).toBeVisible({
        timeout: 30_000,
      });

      // MoreMenu is a real button (aria-label="More") with an overflow panel.
      await page.locator("#next-action").getByRole("button", { name: "More" }).click();
      await page.getByRole("menuitem", { name: "Present evidence to judges" }).click();
      const dialog = page.getByRole("dialog", { name: "Submit evidence" });
      await dialog
        .getByLabel("What happened?")
        .fill(
          "We ran five buyer interviews and three founders signed LOIs after the pilot demo.",
        );
      await dialog.getByRole("button", { name: "Submit evidence" }).click();

      await expect(page.getByRole("heading", { name: "Evidence result" })).toBeVisible({
        timeout: 30_000,
      });
      await expect(page.getByText(/appeal synthesis/i)).toBeVisible();

      const second = await postAppeal(
        request,
        created.run_id,
        "Second appeal attempt should be rejected by the API.",
      );
      expect(second.status).toBe(409);
    });

    test("does not block the main result when related reviews are unavailable", async ({
      page,
    }) => {
      await page.goto(`/run/${completedRunId}`);
      await waitForRunTerminalState(page, "completed");
      await expect(page.getByRole("region", { name: "Review decision" })).toBeVisible();
      await expect(page.getByText("Could not load related reviews.")).not.toBeVisible();
    });

    test("survives reload mid-stream without duplicate terminal state", async ({
      page,
      request,
    }) => {
      const created = await createStubRun(request, workspaceId);
      await page.goto(`/run/${created.run_id}`);
      await page.reload();
      await waitForRunTerminalState(page, "completed");
      await expect(page.getByRole("region", { name: "Review decision" })).toBeVisible();
    });

    test("replays SSE from Last-Event-ID without skipping terminal events", async ({
      request,
    }) => {
      const events = await fetchRunEvents(request, completedRunId);
      expect(events[0]?.type).toBe("stream_connected");
      expect(events.at(-1)?.type).toBe("run_completed");

      const midpoint = events[Math.floor(events.length / 2)]?.sequence ?? 0;
      const replay = await fetchRunEvents(request, completedRunId, {
        afterSequence: midpoint,
      });
      expect(replay.length).toBeGreaterThan(0);
      expect(replay[0]?.sequence).toBeGreaterThan(midpoint);
      expect(replay.at(-1)?.type).toBe("run_completed");
    });
  },
);
