import { describe, expect, it } from "vitest";
import { createInitialReadModels, type ScrumEvent, type TeamConfig } from "../src/domain.js";
import { applyEvent } from "../src/projector.js";

const team: TeamConfig = {
  teamName: "Test Team",
  sprintLengthDays: 14,
  roles: ["po", "sm", "lead-dev", "dev", "devops", "tester"],
  members: []
};

function makeEvent(type: string, payload: Record<string, unknown>, ceremonyType?: ScrumEvent["ceremonyType"]): ScrumEvent {
  return {
    id: `${type}-id`,
    correlationId: `${type}-correlation`,
    timestamp: "2026-04-02T10:00:00.000Z",
    type,
    actor: {
      id: "actor-1",
      name: "Actor",
      role: "sm"
    },
    sprintId: "1",
    ceremonyType,
    payload
  };
}

describe("applyEvent", () => {
  it("updates sprint and story data through the happy path", () => {
    let state = createInitialReadModels(team);

    state = applyEvent(
      state,
      makeEvent("SPRINT_CREATED", {
        sprintId: "1",
        title: "Sprint 1",
        startDate: "2026-04-02",
        endDate: "2026-04-16"
      })
    );
    state = applyEvent(
      state,
      makeEvent("STORY_CREATED", {
        storyId: "story-1",
        title: "Create store",
        description: "Implement file-backed event storage.",
        priority: 1
      })
    );
    state = applyEvent(
      state,
      makeEvent("STORY_UPDATED", {
        storyId: "story-1",
        status: "refined",
        priority: 2
      })
    );
    state = applyEvent(
      state,
      makeEvent("STORY_ASSIGNED_TO_SPRINT", {
        storyId: "story-1",
        sprintId: "1"
      })
    );
    state = applyEvent(
      state,
      makeEvent("STORIES_ESTIMATED", {
        estimates: [{ storyId: "story-1", points: 5 }]
      }, "refinement")
    );
    state = applyEvent(
      state,
      makeEvent("SPRINT_GOAL_SET", { goal: "Ship MVP" }, "planning")
    );
    state = applyEvent(
      state,
      makeEvent("TEAM_CAPACITY_SET", { capacity: 28 }, "planning")
    );
    state = applyEvent(
      state,
      makeEvent("STORIES_COMMITTED", { storyIds: ["story-1"] }, "planning")
    );
    state = applyEvent(
      state,
      makeEvent("VELOCITY_RECORDED", { velocity: 21 }, "review")
    );
    state = applyEvent(
      state,
      makeEvent("REFINED_STORIES_ACCEPTED", { storyIds: ["story-1"] }, "refinement")
    );

    expect(state.sprint.currentSprintId).toBe("1");
    expect(state.sprint.sprint?.goal).toBe("Ship MVP");
    expect(state.sprint.sprint?.capacity).toBe(28);
    expect(state.sprint.sprint?.velocity).toBe(21);
    expect(state.backlog.stories[0]).toMatchObject({
      storyId: "story-1",
      sprintId: "1",
      estimate: 5,
      status: "refined"
    });
    expect(state.ceremony.review.status).toBe("VELOCITY_RECORDED");
  });

  it("maps ceremony-only events into ceremony state updates", () => {
    const state = createInitialReadModels(team);

    const next = applyEvent(state, makeEvent("RETRO_OPENED", {}, "retro"));

    expect(next.ceremony.retro.status).toBe("RETRO_OPEN");
  });
});
