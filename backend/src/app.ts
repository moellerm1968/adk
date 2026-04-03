import path from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import express, { type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import { z } from "zod";
import type { AppPaths, ReadModels, Role, ScrumEvent, SessionActor } from "./domain.js";
import { ROLES } from "./domain.js";
import { readArtifact, updateArtifacts } from "./artifacts.js";
import { replayEvents, applyEvent } from "./projector.js";
import { SseBroker } from "./sse-broker.js";
import {
  appendEvent,
  createPaths,
  ensureReadModels,
  ensureStorage,
  readAllEvents,
  readAllReadModels,
  readTeamConfig,
  writeAllReadModels
} from "./store.js";
import { ValidationError, type IntentRequest, validateIntent } from "./state-machine.js";

const sessionSchema = z.object({
  role: z.enum(ROLES),
  name: z.string().min(1),
  id: z.string().optional()
});

const intentSchema = z.object({
  type: z.string().min(1),
  payload: z.record(z.unknown()).default({})
});

export interface AppContext {
  readonly app: express.Express;
  readonly paths: AppPaths;
}

export async function createApp(workspaceRoot?: string): Promise<AppContext> {
  const resolvedWorkspaceRoot = workspaceRoot ?? defaultWorkspaceRoot();
  const paths = createPaths(resolvedWorkspaceRoot);
  await ensureStorage(paths);

  const team = await readTeamConfig(paths);
  await ensureReadModels(paths, team);

  const events = await readAllEvents(paths);
  const initialState = replayEvents(team, events);
  await writeAllReadModels(paths, initialState);

  const app = express();
  const broker = new SseBroker();

  // Serializes the full read -> validate -> append -> apply -> write -> artifact pipeline
  // so concurrent intent requests never interleave their read-model updates.
  let intentPipeline: Promise<void> = Promise.resolve();

  app.use(
    cors({
      origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
      credentials: false
    })
  );
  app.use(helmet());
  app.use(express.json());

  app.get("/api/health", (_request, response) => {
    response.json({ ok: true });
  });

  app.post("/api/session", (request, response) => {
    const session = sessionSchema.parse(request.body);
    response.json({
      session: {
        role: session.role,
        name: session.name,
        id: session.id ?? `${session.role}-${session.name.toLowerCase().replace(/\s+/g, "-")}`
      }
    });
  });

  app.get("/api/session", (request, response) => {
    const session = actorFromHeaders(request);
    response.json({ session });
  });

  app.delete("/api/session", (_request, response) => {
    response.status(204).end();
  });

  app.get("/api/state/:model", async (request, response, next) => {
    try {
      const state = await readAllReadModels(paths);
      const model = request.params.model;
      if (model === "sprint") {
        response.json(state.sprint);
        return;
      }
      if (model === "backlog") {
        response.json(state.backlog);
        return;
      }
      if (model === "ceremony") {
        response.json(state.ceremony);
        return;
      }
      if (model === "team") {
        response.json(state.team);
        return;
      }

      response.status(404).json({ error: `Unknown model ${model}` });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/events", async (request, response, next) => {
    try {
      const sprintId = typeof request.query.sprintId === "string" ? request.query.sprintId : undefined;
      const events = await readAllEvents(paths);
      response.json(
        sprintId ? events.filter((event) => event.sprintId === sprintId) : events
      );
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/intent", async (request, response, next) => {
    try {
      const actor = actorFromHeaders(request);
      const body = intentSchema.parse(request.body);

      // Pre-validate actor + payload before queueing to fail fast on bad requests.
      // State-aware validation and all writes are serialized inside the pipeline so
      // concurrent requests never interleave their read-model updates (fixes M-1, M-2).
      let pipelineResolve!: (value: { event: ScrumEvent; nextState: ReadModels }) => void;
      let pipelineReject!: (error: unknown) => void;
      const pipelineResult = new Promise<{ event: ScrumEvent; nextState: ReadModels }>(
        (resolve, reject) => {
          pipelineResolve = resolve;
          pipelineReject = reject;
        }
      );

      intentPipeline = intentPipeline
        .then(async () => {
          const state = await readAllReadModels(paths);
          const event = validateIntent(state, actor, body as IntentRequest);
          await appendEvent(paths, event);
          const nextState = applyEvent(state, event);
          await writeAllReadModels(paths, nextState);
          await updateArtifacts(paths, nextState, event);
          pipelineResolve({ event, nextState });
        })
        .catch((error) => {
          pipelineReject(error);
          // Absorb so the tail stays resolved and subsequent requests can proceed.
        });

      const { event, nextState } = await pipelineResult;
      broker.broadcast({
        type: "state_changed",
        payload: {
          eventType: event.type,
          sprintId: event.sprintId,
          ceremonyType: event.ceremonyType
        }
      });
      response.status(200).json({ event, state: summarize(nextState) });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/artifacts/:sprintId/:type", async (request, response, next) => {
    try {
      const content = await readArtifact(paths, request.params.sprintId, request.params.type);
      response.json({
        markdown: content,
        html: renderArtifactHtml(content)
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/stream", (request, response) => {
    response.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive"
    });

    response.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    broker.addClient(response);

    const heartbeat = setInterval(() => {
      response.write(`event: heartbeat\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    }, 30000);

    request.on("close", () => {
      clearInterval(heartbeat);
      broker.removeClient(response);
      response.end();
    });
  });

  if (existsSync(path.join(paths.frontendDistRoot, "index.html"))) {
    app.use(express.static(paths.frontendDistRoot));
    app.get("*", (request, response, next) => {
      if (request.path.startsWith("/api/")) {
        next();
        return;
      }

      response.sendFile(path.join(paths.frontendDistRoot, "index.html"));
    });
  }

  app.use(errorHandler);

  return { app, paths };
}

function summarize(readModels: ReadModels): Record<string, unknown> {
  return {
    sprint: readModels.sprint,
    ceremony: readModels.ceremony,
    backlogCount: readModels.backlog.stories.length
  };
}

function actorFromHeaders(request: Request): SessionActor {
  const roleHeader = request.header("x-scrum-role");
  const nameHeader = request.header("x-scrum-name");
  const idHeader = request.header("x-scrum-id");

  if (!roleHeader || !nameHeader || !ROLES.includes(roleHeader as Role)) {
    throw new ValidationError("Missing x-scrum-role or x-scrum-name headers", 401);
  }

  return {
    id: idHeader ?? `${roleHeader}-${nameHeader.toLowerCase().replace(/\s+/g, "-")}`,
    role: roleHeader as Role,
    name: nameHeader
  };
}

function renderArtifactHtml(markdown: string): string {
  return markdown
    .split("\n")
    .map((line) => {
      const escaped = line
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
      if (escaped.startsWith("# ")) {
        return `<h1>${escaped.slice(2)}</h1>`;
      }
      if (escaped.startsWith("## ")) {
        return `<h2>${escaped.slice(3)}</h2>`;
      }
      if (escaped.length === 0) {
        return "";
      }
      return `<p>${escaped}</p>`;
    })
    .join("\n");
}

function errorHandler(error: unknown, _request: Request, response: Response, _next: unknown): void {
  if (error instanceof ValidationError) {
    response.status(error.statusCode).json({ error: error.message });
    return;
  }

  if (error instanceof z.ZodError) {
    response.status(400).json({ error: error.flatten() });
    return;
  }

  response.status(500).json({ error: error instanceof Error ? error.message : "Unexpected error" });
}

function defaultWorkspaceRoot(): string {
  const currentFile = fileURLToPath(import.meta.url);
  return path.resolve(path.dirname(currentFile), "..", "..");
}
