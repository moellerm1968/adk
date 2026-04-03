import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { updateArtifacts, readArtifact } from "../src/artifacts.js";
import { createInitialReadModels, type ReadModels, type ScrumEvent, type TeamConfig } from "../src/domain.js";
import { createPaths, ensureStorage } from "../src/store.js";

const team: TeamConfig = {
  teamName: "Test Team",
  sprintLengthDays: 14,
  roles: ["po", "sm", "lead-dev", "dev", "devops", "tester"],
  members: []
};

describe("artifacts", () => {
  let workspaceRoot = "";
  let readModels: ReadModels;

  beforeEach(async () => {
    workspaceRoot = await mkdtemp(path.join(os.tmpdir(), "scrumflow-artifacts-"));
    await mkdir(path.join(workspaceRoot, "config"), { recursive: true });
    await writeFile(path.join(workspaceRoot, "config", "scrum.json"), JSON.stringify(team), "utf8");
    readModels = createInitialReadModels(team);
  });

  afterEach(async () => {
    await rm(workspaceRoot, { recursive: true, force: true });
  });

  it("creates and updates sprint artifacts", async () => {
    const paths = createPaths(workspaceRoot);
    await ensureStorage(paths);
    readModels = {
      ...readModels,
      backlog: {
        stories: [
          {
            storyId: "story-1",
            title: "Build event store",
            description: "Persist events to disk.",
            priority: 1,
            status: "committed",
            sprintId: "1"
          }
        ]
      }
    };

    await updateArtifacts(paths, readModels, event("SPRINT_CREATED", {
      sprintId: "1",
      title: "Sprint 1",
      startDate: "2026-04-02",
      endDate: "2026-04-16"
    }));
    await updateArtifacts(paths, readModels, event("SPRINT_GOAL_SET", { goal: "Ship MVP" }));
    await updateArtifacts(paths, readModels, event("STORIES_COMMITTED", { storyIds: ["story-1"] }));
    await updateArtifacts(paths, readModels, event("DAILY_OPENED", { date: "2026-04-03" }));
    await updateArtifacts(paths, readModels, event("DAILY_UPDATE_SUBMITTED", { date: "2026-04-03", summary: "Update" }));
    await updateArtifacts(paths, readModels, event("BLOCKER_RAISED", { date: "2026-04-03", blocker: "Waiting for review" }));
    await updateArtifacts(paths, readModels, event("RETRO_ITEM_SUBMITTED", { category: "keep", text: "Good focus" }));
    await updateArtifacts(paths, readModels, event("RETRO_ACTIONS_DEFINED", { actions: ["Reduce WIP"] }));
    await updateArtifacts(paths, readModels, event("STORIES_ESTIMATED", { estimates: [{ storyId: "story-1", points: 3 }] }));

    const planning = await readArtifact(paths, "1", "planning");
    const review = await readFile(path.join(paths.artifactsRoot, "SPRINT-1", "review.md"), "utf8");
    const daily = await readFile(path.join(paths.artifactsRoot, "SPRINT-1", "dailies", "2026-04-03.md"), "utf8");
    const retro = await readArtifact(paths, "1", "retro");
    const refinement = await readArtifact(paths, "1", "backlog-refinement");
    const snapshot = await readArtifact(paths, "1", "backlog-snapshot");

    expect(planning).toContain("Sprint Goal");
    expect(review).toContain("Pending");
    expect(daily).toContain("Waiting for review");
    expect(retro).toContain("Reduce WIP");
    expect(refinement).toContain("story-1");
    expect(snapshot).toContain("Build event store");
  });
});

function event(type: string, payload: Record<string, unknown>): ScrumEvent {
  return {
    id: `${type}-id`,
    correlationId: `${type}-correlation`,
    timestamp: "2026-04-03T09:00:00.000Z",
    type,
    actor: {
      id: "sm-1",
      name: "Scrum Master",
      role: "sm"
    },
    sprintId: "1",
    payload
  };
}
