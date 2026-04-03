import { randomUUID } from "node:crypto";
import { z } from "zod";
import type {
  CeremonyType,
  IntentType,
  ReadModels,
  Role,
  ScrumEvent,
  SessionActor
} from "./domain.js";

const intentToEventType: Record<IntentType, string> = {
  create_sprint: "SPRINT_CREATED",
  open_planning: "PLANNING_OPENED",
  set_sprint_goal: "SPRINT_GOAL_SET",
  commit_stories: "STORIES_COMMITTED",
  set_team_capacity: "TEAM_CAPACITY_SET",
  confirm_breakdown: "BREAKDOWN_CONFIRMED",
  close_planning: "PLANNING_CLOSED",
  open_daily: "DAILY_OPENED",
  submit_update: "DAILY_UPDATE_SUBMITTED",
  report_blocker: "BLOCKER_RAISED",
  review_blockers: "BLOCKERS_REVIEWED",
  close_daily: "DAILY_CLOSED",
  open_review: "REVIEW_OPENED",
  mark_demos_complete: "DEMOS_COMPLETED",
  record_feedback: "FEEDBACK_RECORDED",
  record_velocity: "VELOCITY_RECORDED",
  accept_increment: "INCREMENT_ACCEPTED",
  open_retro: "RETRO_OPENED",
  submit_retro_item: "RETRO_ITEM_SUBMITTED",
  vote_on_items: "RETRO_VOTED",
  define_actions: "RETRO_ACTIONS_DEFINED",
  close_retro: "RETRO_CLOSED",
  open_refinement: "REFINEMENT_OPENED",
  present_stories: "STORIES_PRESENTED",
  submit_estimates: "STORIES_ESTIMATED",
  accept_refined_stories: "REFINED_STORIES_ACCEPTED",
  close_refinement: "REFINEMENT_CLOSED",
  create_story: "STORY_CREATED",
  update_story: "STORY_UPDATED",
  assign_story_to_sprint: "STORY_ASSIGNED_TO_SPRINT"
};

const intentPermissions: Record<IntentType, Role[]> = {
  create_sprint: ["sm"],
  open_planning: ["sm"],
  set_sprint_goal: ["po"],
  commit_stories: ["po"],
  set_team_capacity: ["sm"],
  confirm_breakdown: ["lead-dev"],
  close_planning: ["sm"],
  open_daily: ["sm"],
  submit_update: ["po", "sm", "lead-dev", "dev", "devops", "tester"],
  report_blocker: ["po", "sm", "lead-dev", "dev", "devops", "tester"],
  review_blockers: ["sm"],
  close_daily: ["sm"],
  open_review: ["sm"],
  mark_demos_complete: ["lead-dev"],
  record_feedback: ["po"],
  record_velocity: ["sm"],
  accept_increment: ["po"],
  open_retro: ["sm"],
  submit_retro_item: ["po", "sm", "lead-dev", "dev", "devops", "tester"],
  vote_on_items: ["po", "sm", "lead-dev", "dev", "devops", "tester"],
  define_actions: ["sm"],
  close_retro: ["sm"],
  open_refinement: ["sm"],
  present_stories: ["po"],
  submit_estimates: ["lead-dev", "dev", "devops", "tester"],
  accept_refined_stories: ["po"],
  close_refinement: ["sm"],
  create_story: ["po", "lead-dev"],
  update_story: ["po", "lead-dev"],
  assign_story_to_sprint: ["po"]
};

const intentSchemas: Record<IntentType, z.ZodType<Record<string, unknown>>> = {
  create_sprint: z.object({
    sprintId: z.string().min(1),
    title: z.string().min(1),
    startDate: z.string().min(1),
    endDate: z.string().min(1)
  }),
  open_planning: z.object({}),
  set_sprint_goal: z.object({ goal: z.string().min(1) }),
  commit_stories: z.object({ storyIds: z.array(z.string().min(1)).min(1) }),
  set_team_capacity: z.object({ capacity: z.number().int().positive() }),
  confirm_breakdown: z.object({ notes: z.string().optional() }),
  close_planning: z.object({}),
  open_daily: z.object({ date: z.string().min(1) }),
  submit_update: z.object({ summary: z.string().min(1) }),
  report_blocker: z.object({ blocker: z.string().min(1) }),
  review_blockers: z.object({ notes: z.string().optional() }),
  close_daily: z.object({}),
  open_review: z.object({}),
  mark_demos_complete: z.object({ notes: z.string().optional() }),
  record_feedback: z.object({ feedback: z.string().min(1) }),
  record_velocity: z.object({ velocity: z.number().int().nonnegative() }),
  accept_increment: z.object({ notes: z.string().optional() }),
  open_retro: z.object({}),
  submit_retro_item: z.object({
    category: z.enum(["keep", "problem", "try"]),
    text: z.string().min(1)
  }),
  vote_on_items: z.object({ itemId: z.string().min(1), votes: z.number().int().positive() }),
  define_actions: z.object({ actions: z.array(z.string().min(1)).min(1) }),
  close_retro: z.object({}),
  open_refinement: z.object({}),
  present_stories: z.object({ storyIds: z.array(z.string().min(1)).min(1) }),
  submit_estimates: z.object({
    estimates: z
      .array(z.object({ storyId: z.string().min(1), points: z.number().int().positive() }))
      .min(1)
  }),
  accept_refined_stories: z.object({ storyIds: z.array(z.string().min(1)).min(1) }),
  close_refinement: z.object({}),
  create_story: z.object({
    storyId: z.string().min(1),
    title: z.string().min(1),
    description: z.string().min(1),
    priority: z.number().int().min(1).max(5).default(3)
  }),
  update_story: z.object({
    storyId: z.string().min(1),
    title: z.string().min(1).optional(),
    description: z.string().min(1).optional(),
    priority: z.number().int().min(1).max(5).optional(),
    status: z.enum(["backlog", "ready", "in_progress", "in_review", "validating", "done"]).optional()
  }),
  assign_story_to_sprint: z.object({ storyId: z.string().min(1), sprintId: z.string().min(1) })
};

const transitions: Record<CeremonyType, Record<string, Partial<Record<IntentType, string>>>> = {
  planning: {
    BACKLOG_READY: { open_planning: "PLANNING_OPEN" },
    PLANNING_OPEN: { set_sprint_goal: "GOAL_SET" },
    GOAL_SET: { commit_stories: "STORIES_SELECTED" },
    STORIES_SELECTED: { set_team_capacity: "CAPACITY_SET" },
    CAPACITY_SET: { confirm_breakdown: "TASKS_BROKEN_DOWN" },
    TASKS_BROKEN_DOWN: { close_planning: "PLANNING_DONE" },
    PLANNING_DONE: { open_planning: "PLANNING_OPEN" }
  },
  daily: {
    IDLE: { open_daily: "DAILY_OPEN" },
    DAILY_CLOSED: { open_daily: "DAILY_OPEN" },
    DAILY_OPEN: { submit_update: "UPDATES_COLLECTED", report_blocker: "UPDATES_COLLECTED" },
    UPDATES_COLLECTED: { submit_update: "UPDATES_COLLECTED", report_blocker: "UPDATES_COLLECTED", review_blockers: "BLOCKERS_REVIEWED" },
    BLOCKERS_REVIEWED: { close_daily: "DAILY_CLOSED" }
  },
  review: {
    IDLE: { open_review: "REVIEW_OPEN" },
    REVIEW_CLOSED: { open_review: "REVIEW_OPEN" },
    REVIEW_OPEN: { mark_demos_complete: "DEMOS_DONE" },
    DEMOS_DONE: { record_feedback: "FEEDBACK_COLLECTED" },
    FEEDBACK_COLLECTED: { record_velocity: "VELOCITY_RECORDED" },
    VELOCITY_RECORDED: { accept_increment: "REVIEW_CLOSED" }
  },
  retro: {
    IDLE: { open_retro: "RETRO_OPEN" },
    RETRO_CLOSED: { open_retro: "RETRO_OPEN" },
    RETRO_OPEN: { submit_retro_item: "ITEMS_COLLECTED" },
    ITEMS_COLLECTED: { submit_retro_item: "ITEMS_COLLECTED", vote_on_items: "ITEMS_VOTED" },
    ITEMS_VOTED: { vote_on_items: "ITEMS_VOTED", define_actions: "ACTIONS_DEFINED" },
    ACTIONS_DEFINED: { close_retro: "RETRO_CLOSED" }
  },
  refinement: {
    IDLE: { open_refinement: "REFINEMENT_OPEN" },
    REFINEMENT_CLOSED: { open_refinement: "REFINEMENT_OPEN" },
    REFINEMENT_OPEN: { present_stories: "STORIES_DISCUSSED" },
    STORIES_DISCUSSED: { submit_estimates: "STORIES_ESTIMATED" },
    STORIES_ESTIMATED: { accept_refined_stories: "STORIES_ACCEPTED" },
    STORIES_ACCEPTED: { close_refinement: "REFINEMENT_CLOSED" }
  }
};

const ceremonyByIntent: Partial<Record<IntentType, CeremonyType>> = {
  open_planning: "planning",
  set_sprint_goal: "planning",
  commit_stories: "planning",
  set_team_capacity: "planning",
  confirm_breakdown: "planning",
  close_planning: "planning",
  open_daily: "daily",
  submit_update: "daily",
  report_blocker: "daily",
  review_blockers: "daily",
  close_daily: "daily",
  open_review: "review",
  mark_demos_complete: "review",
  record_feedback: "review",
  record_velocity: "review",
  accept_increment: "review",
  open_retro: "retro",
  submit_retro_item: "retro",
  vote_on_items: "retro",
  define_actions: "retro",
  close_retro: "retro",
  open_refinement: "refinement",
  present_stories: "refinement",
  submit_estimates: "refinement",
  accept_refined_stories: "refinement",
  close_refinement: "refinement"
};

export class ValidationError extends Error {
  public readonly statusCode: number;

  public constructor(message: string, statusCode = 409) {
    super(message);
    this.name = "ValidationError";
    this.statusCode = statusCode;
  }
}

export interface IntentRequest {
  readonly type: IntentType;
  readonly payload: Record<string, unknown>;
}

export function validateIntent(
  readModels: ReadModels,
  actor: SessionActor,
  intent: IntentRequest
): ScrumEvent {
  const allowedRoles = intentPermissions[intent.type];
  if (!allowedRoles.includes(actor.role)) {
    throw new ValidationError(`Role ${actor.role} cannot execute ${intent.type}`);
  }

  const payload = intentSchemas[intent.type].parse(intent.payload);

  const ceremonyType = ceremonyByIntent[intent.type];

  // Only require a sprint when the intent maps to a ceremony (those are sprint-scoped).
  if (ceremonyType && readModels.sprint.currentSprintId === null) {
    throw new ValidationError("Create a sprint before executing ceremony intents");
  }

  if (ceremonyType) {
    const currentStatus = readModels.ceremony[ceremonyType].status;
    const nextStatus = transitions[ceremonyType][currentStatus]?.[intent.type];
    if (!nextStatus) {
      throw new ValidationError(
        `Intent ${intent.type} is not valid while ${ceremonyType} is in state ${currentStatus}`
      );
    }
  }

  if (intent.type === "assign_story_to_sprint") {
    const sprintId = payload.sprintId;
    if (typeof sprintId === "string" && sprintId !== readModels.sprint.currentSprintId) {
      throw new ValidationError("Only the current sprint can receive assigned stories");
    }
  }

  // Enforce allowed story status transitions per spec
  if (intent.type === "update_story") {
    const desiredStatus = payload.status;
    if (typeof desiredStatus === "string") {
      const storyId = payload.storyId as string;
      const existing = readModels.backlog.stories.find((s) => s.storyId === storyId);
      if (!existing) {
        throw new ValidationError(`Story ${storyId} not found`, 404);
      }

      const allowedTransitions: Record<string, string[]> = {
        backlog: ["ready"],
        ready: ["in_progress"],
        in_progress: ["in_review"],
        in_review: ["validating"],
        validating: ["done"],
        done: []
      };

      const current = existing.status as string;
      const allowed = allowedTransitions[current] ?? [];
      if (!allowed.includes(desiredStatus)) {
        throw new ValidationError(`Invalid status transition from ${current} to ${desiredStatus}`);
      }
    }
  }

  return {
    id: randomUUID(),
    correlationId: randomUUID(),
    timestamp: new Date().toISOString(),
    type: intentToEventType[intent.type],
    actor,
    sprintId:
      typeof payload.sprintId === "string" ? payload.sprintId : readModels.sprint.currentSprintId ?? undefined,
    ceremonyType,
    payload
  };
}

export function getNextCeremonyStatus(intent: IntentType, readModels: ReadModels): string | null {
  const ceremonyType = ceremonyByIntent[intent];
  if (!ceremonyType) {
    return null;
  }

  const currentStatus = readModels.ceremony[ceremonyType].status;
  return transitions[ceremonyType][currentStatus]?.[intent] ?? null;
}
