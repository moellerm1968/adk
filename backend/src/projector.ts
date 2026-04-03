import type { ReadModels, ScrumEvent, Story } from "./domain.js";
import { createInitialReadModels } from "./domain.js";

export function replayEvents(team: ReadModels["team"], events: ScrumEvent[]): ReadModels {
  return events.reduce((state, event) => applyEvent(state, event), createInitialReadModels(team));
}

export function applyEvent(readModels: ReadModels, event: ScrumEvent): ReadModels {
  switch (event.type) {
    case "SPRINT_CREATED": {
      const sprint = {
        sprintId: asString(event.payload.sprintId),
        title: asString(event.payload.title),
        startDate: asString(event.payload.startDate),
        endDate: asString(event.payload.endDate),
        status: "created" as const
      };

      return {
        ...readModels,
        sprint: {
          currentSprintId: sprint.sprintId,
          sprint,
          history: [...readModels.sprint.history, sprint]
        },
        ceremony: {
          ...readModels.ceremony,
          planning: { status: "BACKLOG_READY", updatedAt: event.timestamp }
        }
      };
    }
    case "SPRINT_GOAL_SET": {
      return updateSprint(readModels, event, {
        goal: asString(event.payload.goal),
        status: "planning"
      });
    }
    case "TEAM_CAPACITY_SET": {
      return updateSprint(readModels, event, {
        capacity: asNumber(event.payload.capacity),
        status: "planning"
      });
    }
    case "VELOCITY_RECORDED": {
      return updateSprint(readModels, event, {
        velocity: asNumber(event.payload.velocity),
        status: "review"
      });
    }
    case "STORY_CREATED": {
      const nextStory: Story = {
        storyId: asString(event.payload.storyId),
        title: asString(event.payload.title),
        description: asString(event.payload.description),
        priority: asNumber(event.payload.priority),
        status: "backlog"
      };

      return {
        ...readModels,
        backlog: {
          stories: [...readModels.backlog.stories, nextStory]
        }
      };
    }
    case "STORY_UPDATED": {
      return {
        ...readModels,
        backlog: {
          stories: readModels.backlog.stories.map((story) =>
            story.storyId === asString(event.payload.storyId)
              ? {
                  ...story,
                  ...(typeof event.payload.title === "string" ? { title: event.payload.title } : {}),
                  ...(typeof event.payload.description === "string"
                    ? { description: event.payload.description }
                    : {}),
                  ...(typeof event.payload.priority === "number"
                    ? { priority: event.payload.priority }
                    : {}),
                  ...(typeof event.payload.status === "string"
                    ? { status: event.payload.status as Story["status"] }
                    : {})
                }
              : story
          )
        }
      };
    }
    case "STORY_ASSIGNED_TO_SPRINT": {
      return {
        ...readModels,
        backlog: {
          stories: readModels.backlog.stories.map((story) =>
            story.storyId === asString(event.payload.storyId)
              ? {
                  ...story,
                  sprintId: asString(event.payload.sprintId)
                }
              : story
          )
        }
      };
    }
    case "STORIES_ESTIMATED": {
      const estimates = asArray(event.payload.estimates);
      return {
        ...readModels,
        backlog: {
          stories: readModels.backlog.stories.map((story) => {
            const match = estimates.find(
              (item): item is Record<string, unknown> =>
                typeof item === "object" &&
                item !== null &&
                "storyId" in item &&
                item.storyId === story.storyId
            );

            if (!match) {
              return story;
            }

            return {
              ...story,
              estimate: asNumber(match.points),
              status: "refined" as const
            };
          })
        }
      };
    }
    case "STORIES_COMMITTED": {
      const storyIds = new Set(asStringArray(event.payload.storyIds));
      return {
        ...readModels,
        sprint: readModels.sprint.sprint
          ? {
              ...readModels.sprint,
              sprint: {
                ...readModels.sprint.sprint,
                status: "in-progress"
              },
              history: updateSprintHistory(readModels, {
                ...readModels.sprint.sprint,
                status: "in-progress"
              })
            }
          : readModels.sprint,
        backlog: {
          stories: readModels.backlog.stories.map((story) =>
            storyIds.has(story.storyId)
              ? {
                  ...story,
                  sprintId: event.sprintId,
                  status: "in_progress"
                }
              : story
          )
        }
      };
    }
    case "REFINED_STORIES_ACCEPTED": {
      const storyIds = new Set(asStringArray(event.payload.storyIds));
      return {
        ...readModels,
        backlog: {
          stories: readModels.backlog.stories.map((story) =>
            storyIds.has(story.storyId)
              ? {
                  ...story,
                  status: "refined"
                }
              : story
          )
        }
      };
    }
    default: {
      if (event.ceremonyType) {
        return {
          ...readModels,
          ceremony: {
            ...readModels.ceremony,
            [event.ceremonyType]: {
              status: mapEventToState(event.type),
              updatedAt: event.timestamp
            }
          }
        };
      }

      return readModels;
    }
  }
}

function updateSprint(
  readModels: ReadModels,
  event: ScrumEvent,
  changes: Partial<NonNullable<ReadModels["sprint"]["sprint"]>>
): ReadModels {
  if (!readModels.sprint.sprint) {
    return readModels;
  }

  const sprint = {
    ...readModels.sprint.sprint,
    ...changes
  };

  return {
    ...readModels,
    sprint: {
      ...readModels.sprint,
      sprint,
      history: updateSprintHistory(readModels, sprint)
    },
    ceremony: event.ceremonyType
      ? {
          ...readModels.ceremony,
          [event.ceremonyType]: {
            status: mapEventToState(event.type),
            updatedAt: event.timestamp
          }
        }
      : readModels.ceremony
  };
}

function updateSprintHistory(
  readModels: ReadModels,
  sprint: NonNullable<ReadModels["sprint"]["sprint"]>
): ReadModels["sprint"]["history"] {
  return readModels.sprint.history.map((entry) =>
    entry.sprintId === sprint.sprintId ? sprint : entry
  );
}

function mapEventToState(eventType: string): string {
  const mapping: Record<string, string> = {
    PLANNING_OPENED: "PLANNING_OPEN",
    SPRINT_GOAL_SET: "GOAL_SET",
    STORIES_COMMITTED: "STORIES_SELECTED",
    TEAM_CAPACITY_SET: "CAPACITY_SET",
    BREAKDOWN_CONFIRMED: "TASKS_BROKEN_DOWN",
    PLANNING_CLOSED: "PLANNING_DONE",
    DAILY_OPENED: "DAILY_OPEN",
    DAILY_UPDATE_SUBMITTED: "UPDATES_COLLECTED",
    BLOCKER_RAISED: "UPDATES_COLLECTED",
    BLOCKERS_REVIEWED: "BLOCKERS_REVIEWED",
    DAILY_CLOSED: "DAILY_CLOSED",
    REVIEW_OPENED: "REVIEW_OPEN",
    DEMOS_COMPLETED: "DEMOS_DONE",
    FEEDBACK_RECORDED: "FEEDBACK_COLLECTED",
    VELOCITY_RECORDED: "VELOCITY_RECORDED",
    INCREMENT_ACCEPTED: "REVIEW_CLOSED",
    RETRO_OPENED: "RETRO_OPEN",
    RETRO_ITEM_SUBMITTED: "ITEMS_COLLECTED",
    RETRO_VOTED: "ITEMS_VOTED",
    RETRO_ACTIONS_DEFINED: "ACTIONS_DEFINED",
    RETRO_CLOSED: "RETRO_CLOSED",
    REFINEMENT_OPENED: "REFINEMENT_OPEN",
    STORIES_PRESENTED: "STORIES_DISCUSSED",
    STORIES_ESTIMATED: "STORIES_ESTIMATED",
    REFINED_STORIES_ACCEPTED: "STORIES_ACCEPTED",
    REFINEMENT_CLOSED: "REFINEMENT_CLOSED"
  };

  return mapping[eventType] ?? "IDLE";
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value ?? 0);
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}
