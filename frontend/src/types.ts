export type Role = "po" | "sm" | "lead-dev" | "dev" | "devops" | "tester";

export interface Session {
  readonly id: string;
  readonly name: string;
  readonly role: Role;
}

export interface IntentDefinition {
  readonly type: string;
  readonly label: string;
  readonly roles: Role[];
  readonly samplePayload: Record<string, unknown>;
}
