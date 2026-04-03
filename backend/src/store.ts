import path from "node:path";
import { mkdir, readFile, writeFile, appendFile, access } from "node:fs/promises";
import { constants } from "node:fs";
import type { AppPaths, ReadModels, ScrumEvent, TeamConfig } from "./domain.js";
import { createInitialReadModels } from "./domain.js";

const MODEL_FILES = {
  sprint: "current-sprint.json",
  backlog: "backlog.json",
  ceremony: "ceremony-state.json",
  team: "team.json"
} as const;

export function createPaths(workspaceRoot: string): AppPaths {
  const dataRoot = path.join(workspaceRoot, "scrumflow-data");
  const configRoot = path.join(workspaceRoot, "config");

  return {
    workspaceRoot,
    dataRoot,
    configRoot,
    eventsFile: path.join(dataRoot, "data", "events.ndjson"),
    readModelsRoot: path.join(dataRoot, "data", "read-models"),
    artifactsRoot: path.join(dataRoot, "artifacts"),
    frontendDistRoot: path.join(workspaceRoot, "frontend", "dist")
  };
}

export async function ensureStorage(paths: AppPaths): Promise<void> {
  await mkdir(path.dirname(paths.eventsFile), { recursive: true });
  await mkdir(paths.readModelsRoot, { recursive: true });
  await mkdir(paths.artifactsRoot, { recursive: true });
}

export async function readTeamConfig(paths: AppPaths): Promise<TeamConfig> {
  const configPath = path.join(paths.configRoot, "scrum.json");
  const raw = await readFile(configPath, "utf8");
  return JSON.parse(raw) as TeamConfig;
}

export async function ensureReadModels(paths: AppPaths, team: TeamConfig): Promise<void> {
  const initial = createInitialReadModels(team);
  await writeAllReadModels(paths, initial);
}

export async function readAllEvents(paths: AppPaths): Promise<ScrumEvent[]> {
  const exists = await fileExists(paths.eventsFile);
  if (!exists) {
    await writeFile(paths.eventsFile, "", "utf8");
    return [];
  }

  const raw = await readFile(paths.eventsFile, "utf8");
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as ScrumEvent);
}

let appendQueue = Promise.resolve();

export async function appendEvent(paths: AppPaths, event: ScrumEvent): Promise<void> {
  appendQueue = appendQueue.then(async () => {
    await appendFile(paths.eventsFile, `${JSON.stringify(event)}\n`, "utf8");
  });

  await appendQueue;
}

export async function readAllReadModels(paths: AppPaths): Promise<ReadModels> {
  const [sprint, backlog, ceremony, team] = await Promise.all([
    readModel(paths, "sprint"),
    readModel(paths, "backlog"),
    readModel(paths, "ceremony"),
    readModel(paths, "team")
  ]);

  return { sprint, backlog, ceremony, team } as ReadModels;
}

export async function writeAllReadModels(paths: AppPaths, readModels: ReadModels): Promise<void> {
  await Promise.all([
    writeModel(paths, "sprint", readModels.sprint),
    writeModel(paths, "backlog", readModels.backlog),
    writeModel(paths, "ceremony", readModels.ceremony),
    writeModel(paths, "team", readModels.team)
  ]);
}

async function readModel(
  paths: AppPaths,
  model: keyof typeof MODEL_FILES
): Promise<unknown> {
  const filePath = path.join(paths.readModelsRoot, MODEL_FILES[model]);
  const raw = await readFile(filePath, "utf8");
  return JSON.parse(raw);
}

async function writeModel(
  paths: AppPaths,
  model: keyof typeof MODEL_FILES,
  value: unknown
): Promise<void> {
  const filePath = path.join(paths.readModelsRoot, MODEL_FILES[model]);
  await writeFile(filePath, JSON.stringify(value, null, 2), "utf8");
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}
