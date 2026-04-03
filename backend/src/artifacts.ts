import path from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { AppPaths, ReadModels, ScrumEvent } from "./domain.js";

export async function updateArtifacts(
  paths: AppPaths,
  readModels: ReadModels,
  event: ScrumEvent
): Promise<void> {
  if (!event.sprintId) {
    return;
  }

  const sprintRoot = path.join(paths.artifactsRoot, `SPRINT-${event.sprintId}`);
  const dailiesRoot = path.join(sprintRoot, "dailies");

  await mkdir(sprintRoot, { recursive: true });
  await mkdir(dailiesRoot, { recursive: true });

  switch (event.type) {
    case "SPRINT_CREATED":
      await writeArtifact(path.join(sprintRoot, "planning.md"), `# Sprint ${event.sprintId} Planning\n\nCreated at ${event.timestamp}\n`);
      await writeArtifact(path.join(sprintRoot, "review.md"), `# Sprint ${event.sprintId} Review\n\nPending\n`);
      await writeArtifact(path.join(sprintRoot, "retro.md"), `# Sprint ${event.sprintId} Retro\n\nPending\n`);
      await writeArtifact(path.join(sprintRoot, "backlog-refinement.md"), `# Sprint ${event.sprintId} Refinement\n\nPending\n`);
      break;
    case "SPRINT_GOAL_SET":
      await appendSection(path.join(sprintRoot, "planning.md"), `## Sprint Goal\n\n${stringValue(event.payload.goal)}\n`);
      break;
    case "STORIES_COMMITTED":
      await appendSection(
        path.join(sprintRoot, "planning.md"),
        `## Committed Stories\n\n${stringValue(JSON.stringify(event.payload.storyIds))}\n`
      );
      await writeArtifact(
        path.join(sprintRoot, "backlog-snapshot.json"),
        JSON.stringify(readModels.backlog, null, 2)
      );
      break;
    case "TEAM_CAPACITY_SET":
      await appendSection(
        path.join(sprintRoot, "planning.md"),
        `## Team Capacity\n\n${stringValue(String(event.payload.capacity ?? ""))}\n`
      );
      break;
    case "BREAKDOWN_CONFIRMED":
      await appendSection(path.join(sprintRoot, "planning.md"), `## Breakdown Confirmed\n\n${stringValue(event.payload.notes ?? "confirmed")}\n`);
      break;
    case "DAILY_OPENED": {
      const dailyPath = path.join(dailiesRoot, `${stringValue(event.payload.date)}.md`);
      await writeArtifact(dailyPath, `# Daily ${stringValue(event.payload.date)}\n\nOpened by ${event.actor.name}\n`);
      break;
    }
    case "DAILY_UPDATE_SUBMITTED": {
      const dailyPath = path.join(dailiesRoot, `${currentDate(event)}.md`);
      await appendSection(dailyPath, `## Update from ${event.actor.name}\n\n${stringValue(event.payload.summary)}\n`);
      break;
    }
    case "BLOCKER_RAISED": {
      const dailyPath = path.join(dailiesRoot, `${currentDate(event)}.md`);
      await appendSection(dailyPath, `## Blocker\n\n${stringValue(event.payload.blocker)}\n`);
      break;
    }
    case "DEMOS_COMPLETED":
      await appendSection(path.join(sprintRoot, "review.md"), `## Demo Notes\n\n${stringValue(event.payload.notes ?? "done")}\n`);
      break;
    case "FEEDBACK_RECORDED":
      await appendSection(path.join(sprintRoot, "review.md"), `## Feedback\n\n${stringValue(event.payload.feedback)}\n`);
      break;
    case "INCREMENT_ACCEPTED":
      await appendSection(path.join(sprintRoot, "review.md"), `## Increment\n\nAccepted by PO\n`);
      break;
    case "RETRO_ITEM_SUBMITTED":
      await appendSection(path.join(sprintRoot, "retro.md"), `## ${stringValue(event.payload.category)}\n\n${stringValue(event.payload.text)}\n`);
      break;
    case "RETRO_ACTIONS_DEFINED":
      await appendSection(
        path.join(sprintRoot, "retro.md"),
        `## Actions\n\n${stringValue(JSON.stringify(event.payload.actions))}\n`
      );
      break;
    case "STORIES_PRESENTED":
      await appendSection(
        path.join(sprintRoot, "backlog-refinement.md"),
        `## Presented Stories\n\n${stringValue(JSON.stringify(event.payload.storyIds))}\n`
      );
      break;
    case "STORIES_ESTIMATED":
      await appendSection(
        path.join(sprintRoot, "backlog-refinement.md"),
        `## Estimates\n\n${stringValue(JSON.stringify(event.payload.estimates))}\n`
      );
      break;
    default:
      break;
  }
}

export async function readArtifact(paths: AppPaths, sprintId: string, type: string): Promise<string> {
  const safeType = type.replace(/[^a-z-]/g, "");
  const safeSprint = sprintId.replace(/[^a-zA-Z0-9-]/g, "");
  const fileName =
    safeType === "backlog-snapshot" ? "backlog-snapshot.json" : `${safeType}.md`;
  const filePath = path.join(paths.artifactsRoot, `SPRINT-${safeSprint}`, fileName);
  return readFile(filePath, "utf8");
}

function currentDate(event: ScrumEvent): string {
  const explicit = event.payload.date;
  if (typeof explicit === "string" && explicit.length > 0) {
    return explicit;
  }

  return event.timestamp.slice(0, 10);
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : String(value);
}

async function writeArtifact(filePath: string, content: string): Promise<void> {
  await writeFile(filePath, content, "utf8");
}

async function appendSection(filePath: string, section: string): Promise<void> {
  let current = "";
  try {
    current = await readFile(filePath, "utf8");
  } catch {
    current = "";
  }

  await writeFile(filePath, `${current}\n${section}`.trimStart(), "utf8");
}
