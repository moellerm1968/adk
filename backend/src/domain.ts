export const ROLES = ["po", "sm", "lead-dev", "dev", "devops", "tester"] as const;
export const CEREMONIES = ["planning", "daily", "review", "retro", "refinement"] as const;

export type Role = (typeof ROLES)[number];
export type CeremonyType = (typeof CEREMONIES)[number];

export type IntentType =
  | "create_sprint"
  | "open_planning"
  | "set_sprint_goal"
  | "commit_stories"
  | "set_team_capacity"
  | "confirm_breakdown"
  | "close_planning"
  | "open_daily"
  | "submit_update"
  | "report_blocker"
  | "review_blockers"
  | "close_daily"
  | "open_review"
  | "mark_demos_complete"
  | "record_feedback"
  | "record_velocity"
  | "accept_increment"
  | "open_retro"
  | "submit_retro_item"
  | "vote_on_items"
  | "define_actions"
  | "close_retro"
  | "open_refinement"
  | "present_stories"
  | "submit_estimates"
  | "accept_refined_stories"
  | "close_refinement"
  | "create_story"
  | "update_story"
  | "assign_story_to_sprint";

export interface SessionActor {
  readonly id: string;
  readonly name: string;
  readonly role: Role;
}

export interface ScrumEvent {
  readonly id: string;
  readonly timestamp: string;
  readonly type: string;
  readonly actor: SessionActor;
  readonly sprintId?: string;
  readonly ceremonyType?: CeremonyType;
  readonly payload: Record<string, unknown>;
  readonly correlationId: string;
}

export interface Story {
  readonly storyId: string;
  readonly title: string;
  readonly description: string;
  readonly priority: number;
  readonly status: "backlog" | "ready" | "in_progress" | "in_review" | "validating" | "done";
  readonly estimate?: number;
  readonly sprintId?: string;
}

export interface SprintRecord {
  readonly sprintId: string;
  readonly title: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly goal?: string;
  readonly capacity?: number;
  readonly velocity?: number;
  readonly status:
    | "created"
    | "planning"
    | "in-progress"
    | "review"
    | "retro"
    | "closed";
}

export interface CurrentSprintReadModel {
  readonly currentSprintId: string | null;
  readonly sprint: SprintRecord | null;
  readonly history: SprintRecord[];
}

export interface BacklogReadModel {
  readonly stories: Story[];
}

export interface CeremonySnapshot {
  readonly status: string;
  readonly updatedAt: string | null;
}

export interface CeremonyReadModel {
  readonly planning: CeremonySnapshot;
  readonly daily: CeremonySnapshot;
  readonly review: CeremonySnapshot;
  readonly retro: CeremonySnapshot;
  readonly refinement: CeremonySnapshot;
}

export interface TeamMember {
  readonly id: string;
  readonly name: string;
  readonly role: Role;
}

export interface TeamConfig {
  readonly teamName: string;
  readonly sprintLengthDays: number;
  readonly roles: Role[];
  readonly members: TeamMember[];
}

export interface ReadModels {
  readonly sprint: CurrentSprintReadModel;
  readonly backlog: BacklogReadModel;
  readonly ceremony: CeremonyReadModel;
  readonly team: TeamConfig;
}

export interface AppPaths {
  readonly workspaceRoot: string;
  readonly dataRoot: string;
  readonly configRoot: string;
  readonly eventsFile: string;
  readonly readModelsRoot: string;
  readonly artifactsRoot: string;
  readonly frontendDistRoot: string;
}

export const DEFAULT_CEREMONY_STATE: CeremonyReadModel = {
  planning: { status: "IDLE", updatedAt: null },
  daily: { status: "IDLE", updatedAt: null },
  review: { status: "IDLE", updatedAt: null },
  retro: { status: "IDLE", updatedAt: null },
  refinement: { status: "IDLE", updatedAt: null }
};

export function createInitialReadModels(team: TeamConfig): ReadModels {
  return {
    sprint: {
      currentSprintId: null,
      sprint: null,
      history: []
    },
    backlog: {
      stories: []
    },
    ceremony: DEFAULT_CEREMONY_STATE,
    team
  };
}
