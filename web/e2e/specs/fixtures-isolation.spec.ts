import { test, expect } from "../fixtures/test";

import { checkApiHealth } from "../fixtures/api";
import {
  createWorkspace,
  getReadiness,
  listWorkspaces,
  seedSampleWorkspace,
} from "../fixtures/workspace";

test.describe.serial("fixtures and isolated data", { tag: "@extended" }, () => {
  test("API health check helper works", async ({ request }) => {
    await checkApiHealth(request);
  });

  test("workspace list endpoint returns a stable shape", async ({ request }) => {
    // ponytail: other @core suites may have created rows before this file runs
    const list = await listWorkspaces(request);
    expect(typeof list.total).toBe("number");
    expect(Array.isArray(list.workspaces)).toBe(true);
    expect(list.workspaces.length).toBe(list.total);
  });

  test("seed-sample creates the bundled demo workspace", async ({ request }) => {
    const before = await listWorkspaces(request);
    const detail = await seedSampleWorkspace(request);
    expect(detail.workspace.id).toBeTruthy();
    expect(detail.current_version.worksheet.working_name).toBe("Validation OS");
    expect(detail.assumptions.length).toBeGreaterThan(0);

    const list = await listWorkspaces(request);
    expect(list.total).toBe(before.total + 1);
    expect(list.workspaces.some((ws) => ws.working_name === "Validation OS")).toBe(true);
  });

  test("createWorkspace and getReadiness are repeatable", async ({ request }) => {
    const before = await listWorkspaces(request);
    const detail = await createWorkspace(request, {
      worksheet: { working_name: "E2E Fixture Workspace" },
    });
    const readiness = await getReadiness(request, detail.workspace.id);
    expect(readiness.checks.length).toBeGreaterThan(0);
    expect(typeof readiness.can_run_judges).toBe("boolean");

    const list = await listWorkspaces(request);
    expect(list.total).toBe(before.total + 1);
    const names = list.workspaces.map((ws) => ws.working_name);
    expect(names).toContain("Validation OS");
    expect(names).toContain("E2E Fixture Workspace");
  });
});
