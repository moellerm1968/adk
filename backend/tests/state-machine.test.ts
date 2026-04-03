import { describe, expect, it } from "vitest";
import { createInitialReadModels, type SessionActor, type TeamConfig } from "../src/domain.js";
import { applyEvent } from "../src/projector.js";
import { ValidationError, validateIntent } from "../src/state-machine.js";

const team: TeamConfig = {
  teamName: "Test Team",
  sprintLengthDays: 14,
  roles: ["po", "sm", "lead-dev", "dev", "devops", "tester"],
  members: []
};

const scrumMaster: SessionActor = {
  id: "sm-1",
  name: "Scrum Master",
  role: "sm"
};

const productOwner: SessionActor = {
  id: "po-1",
  name: "Product Owner",
  role: "po"
};

describe("validateIntent", () => {
  it("accepts the planning happy path", () => {
    let state = createInitialReadModels(team);
    const createSprint = validateIntent(state, scrumMaster, {
      type: "create_sprint",
      payload: {
        sprintId: "1",
        title: "Sprint 1",
        startDate: "2026-04-02",
        endDate: "2026-04-16"
      }
    });
    state = applyEvent(state, createSprint);

    const openPlanning = validateIntent(state, scrumMaster, {
      type: "open_planning",
      payload: {}
    });
    state = applyEvent(state, openPlanning);

    const setGoal = validateIntent(state, productOwner, {
      type: "set_sprint_goal",
      payload: { goal: "Ship MVP" }
    });
    state = applyEvent(state, setGoal);

    const commitStories = validateIntent(state, productOwner, {
      type: "commit_stories",
      payload: { storyIds: ["story-1"] }
    });

    expect(commitStories.type).toBe("STORIES_COMMITTED");
  });

  it("rejects unauthorized roles", () => {
    const state = createInitialReadModels(team);

    expect(() =>
      validateIntent(state, productOwner, {
        type: "create_sprint",
        payload: {
          sprintId: "1",
          title: "Sprint 1",
          startDate: "2026-04-02",
          endDate: "2026-04-16"
        }
      })
    ).toThrowError(ValidationError);
  });
});

it("enforces story status transitions", () => {
  let state = createInitialReadModels(team);
  // create a story
  const create = validateIntent(state, productOwner, {
    type: "create_story",
    payload: { storyId: "s-1", title: "S1", description: "d", priority: 1 }
  });
  state = applyEvent(state, create);
  expect(state.backlog.stories.find((s) => s.storyId === "s-1")?.status).toBe("backlog");

  // valid transition: backlog -> ready
  const toReady = validateIntent(state, productOwner, {
    type: "update_story",
    payload: { storyId: "s-1", status: "ready" }
  });
  state = applyEvent(state, toReady);
  expect(state.backlog.stories.find((s) => s.storyId === "s-1")?.status).toBe("ready");

  // valid transition: ready -> in_progress
  const toInProgress = validateIntent(state, productOwner, {
    type: "update_story",
    payload: { storyId: "s-1", status: "in_progress" }
  });
  state = applyEvent(state, toInProgress);
  expect(state.backlog.stories.find((s) => s.storyId === "s-1")?.status).toBe("in_progress");

  // invalid transition: in_progress -> ready (should fail)
  expect(() =>
    validateIntent(state, productOwner, {
      type: "update_story",
      payload: { storyId: "s-1", status: "ready" }
    })
  ).toThrowError(ValidationError);
});
