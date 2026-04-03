import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";

describe("ScrumFlow API", () => {
  let workspaceRoot = "";

  beforeEach(async () => {
    workspaceRoot = await mkdtemp(path.join(os.tmpdir(), "scrumflow-"));
  });

  afterEach(async () => {
    if (workspaceRoot) {
      await rm(workspaceRoot, { recursive: true, force: true });
    }
  });

  it("creates a sprint and returns updated read models", async () => {
    const { app } = await createAppWithConfig(workspaceRoot);

    const createSprintResponse = await request(app)
      .post("/api/intent")
      .set("x-scrum-role", "sm")
      .set("x-scrum-name", "Scrum Master")
      .send({
        type: "create_sprint",
        payload: {
          sprintId: "1",
          title: "Sprint 1",
          startDate: "2026-04-02",
          endDate: "2026-04-16"
        }
      });

    expect(createSprintResponse.status).toBe(200);

    const sprintResponse = await request(app).get("/api/state/sprint");
    expect(sprintResponse.body.currentSprintId).toBe("1");
    expect(sprintResponse.body.sprint.title).toBe("Sprint 1");
  });

  it("supports session, event filtering, and artifact retrieval", async () => {
    const { app } = await createAppWithConfig(workspaceRoot);

    const sessionResponse = await request(app).post("/api/session").send({
      role: "sm",
      name: "Scrum Master"
    });
    expect(sessionResponse.status).toBe(200);
    expect(sessionResponse.body.session.role).toBe("sm");

    await request(app)
      .post("/api/intent")
      .set("x-scrum-role", "sm")
      .set("x-scrum-name", "Scrum Master")
      .send({
        type: "create_sprint",
        payload: {
          sprintId: "1",
          title: "Sprint 1",
          startDate: "2026-04-02",
          endDate: "2026-04-16"
        }
      });

    await request(app)
      .post("/api/intent")
      .set("x-scrum-role", "sm")
      .set("x-scrum-name", "Scrum Master")
      .send({ type: "open_planning", payload: {} });

    await request(app)
      .post("/api/intent")
      .set("x-scrum-role", "po")
      .set("x-scrum-name", "Product Owner")
      .send({ type: "set_sprint_goal", payload: { goal: "Ship MVP" } });

    const eventsResponse = await request(app).get("/api/events").query({ sprintId: "1" });
    expect(eventsResponse.status).toBe(200);
    expect(eventsResponse.body).toHaveLength(3);

    const artifactResponse = await request(app).get("/api/artifacts/1/planning");
    expect(artifactResponse.status).toBe(200);
    expect(artifactResponse.body.markdown).toContain("Sprint Goal");
    expect(artifactResponse.body.html).toContain("<h2>Sprint Goal");
  });

  it("enforces role permissions on intents", async () => {
    const { app } = await createAppWithConfig(workspaceRoot);

    const response = await request(app)
      .post("/api/intent")
      .set("x-scrum-role", "po")
      .set("x-scrum-name", "Product Owner")
      .send({
        type: "create_sprint",
        payload: {
          sprintId: "1",
          title: "Sprint 1",
          startDate: "2026-04-02",
          endDate: "2026-04-16"
        }
      });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatch(/cannot execute/);
  });

  it("rejects missing actor headers", async () => {
    const { app } = await createAppWithConfig(workspaceRoot);
    const response = await request(app)
      .post("/api/intent")
      .send({ type: "open_planning", payload: {} });

    expect(response.status).toBe(401);
  });
});

async function createAppWithConfig(workspaceRoot: string) {
  const configRoot = path.join(workspaceRoot, "config");
  await rm(configRoot, { recursive: true, force: true });
  await mkdir(configRoot, { recursive: true });
  await writeFile(
    path.join(configRoot, "scrum.json"),
    JSON.stringify(
      {
        teamName: "Test Team",
        sprintLengthDays: 14,
        roles: ["po", "sm", "lead-dev", "dev", "devops", "tester"],
        members: []
      },
      null,
      2
    ),
    "utf8"
  );

  return createApp(workspaceRoot);
}
