import { useEffect, useState } from "react";
import { INTENTS } from "./intents";
import type { IntentDefinition, Role, Session } from "./types";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000/api";

type JsonRecord = Record<string, unknown>;

interface SnapshotState {
  readonly sprint: JsonRecord;
  readonly backlog: JsonRecord;
  readonly ceremony: JsonRecord;
  readonly team: JsonRecord;
}

const DEFAULT_SESSION: Session = {
  id: "sm-scrum-master",
  name: "Scrum Master",
  role: "sm"
};

export default function App() {
  const [session, setSession] = useState<Session>(() => loadSession());
  const [selectedIntent, setSelectedIntent] = useState<IntentDefinition>(INTENTS[0]);
  const [payloadText, setPayloadText] = useState(JSON.stringify(INTENTS[0].samplePayload, null, 2));
  const [snapshot, setSnapshot] = useState<SnapshotState>({
    sprint: {},
    backlog: {},
    ceremony: {},
    team: {}
  });
  const [events, setEvents] = useState<JsonRecord[]>([]);
  const [artifact, setArtifact] = useState<string>("");
  const [message, setMessage] = useState<string>("");

  useEffect(() => {
    void refreshState(session);
  }, [session]);

  useEffect(() => {
    setPayloadText(JSON.stringify(selectedIntent.samplePayload, null, 2));
  }, [selectedIntent]);

  useEffect(() => {
    const source = new EventSource(`${API_BASE_URL}/stream`);
    source.addEventListener("state_changed", () => {
      void refreshState(session);
    });
    return () => {
      source.close();
    };
  }, [session]);

  async function refreshState(activeSession: Session) {
    const [sprint, backlog, ceremony, team, eventLog] = await Promise.all([
      apiGet<JsonRecord>("/state/sprint", activeSession),
      apiGet<JsonRecord>("/state/backlog", activeSession),
      apiGet<JsonRecord>("/state/ceremony", activeSession),
      apiGet<JsonRecord>("/state/team", activeSession),
      apiGet<JsonRecord[]>("/events", activeSession)
    ]);

    setSnapshot({ sprint, backlog, ceremony, team });
    setEvents(eventLog.reverse());
  }

  async function handleSessionSubmit(formData: FormData) {
    const nextSession = {
      role: formData.get("role") as Role,
      name: String(formData.get("name") ?? ""),
      id: String(formData.get("id") ?? "") || undefined
    };
    const result = await apiPost<{ session: Session }>("/session", nextSession, DEFAULT_SESSION);
    setSession(result.session);
    localStorage.setItem("scrumflow-session", JSON.stringify(result.session));
    setMessage(`Session switched to ${result.session.role}`);
  }

  async function handleIntentSubmit() {
    try {
      const payload = JSON.parse(payloadText) as JsonRecord;
      await apiPost("/intent", { type: selectedIntent.type, payload }, session);
      setMessage(`Intent ${selectedIntent.type} accepted.`);
      await refreshState(session);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Intent failed.");
    }
  }

  async function loadArtifact(type: string) {
    const currentSprintId =
      typeof snapshot.sprint.currentSprintId === "string"
        ? snapshot.sprint.currentSprintId
        : null;

    if (!currentSprintId) {
      setArtifact("No sprint selected.");
      return;
    }

    const response = await apiGet<{ markdown: string }>(`/artifacts/${currentSprintId}/${type}`, session);
    setArtifact(response.markdown);
  }

  const allowedIntents = INTENTS.filter((intent: IntentDefinition) =>
    intent.roles.includes(session.role)
  );

  return (
    <main className="shell">
      <section className="hero">
        <div>
          <p className="eyebrow">Automated Scrum Flow</p>
          <h1>ScrumFlow MVP</h1>
          <p className="lede">
            Local, file-based Scrum orchestration with role-aware manual checkpoints.
          </p>
        </div>
        <div className="status-card">
          <span>Active role</span>
          <strong>{session.role}</strong>
          <small>{session.name}</small>
        </div>
      </section>

      <section className="grid two-up">
        <article className="panel">
          <h2>Session</h2>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleSessionSubmit(new FormData(event.currentTarget));
            }}
            className="stack"
          >
            <label>
              <span>Name</span>
              <input name="name" defaultValue={session.name} required />
            </label>
            <label>
              <span>Role</span>
              <select name="role" defaultValue={session.role}>
                <option value="po">PO</option>
                <option value="sm">SM</option>
                <option value="lead-dev">Lead Dev</option>
                <option value="dev">Dev</option>
                <option value="devops">DevOps</option>
                <option value="tester">Tester</option>
              </select>
            </label>
            <label>
              <span>Actor ID</span>
              <input name="id" defaultValue={session.id} />
            </label>
            <button type="submit">Use Session</button>
          </form>
        </article>

        <article className="panel">
          <h2>Intent Console</h2>
          <label>
            <span>Intent</span>
            <select
              value={selectedIntent.type}
              onChange={(event) => {
                const next = allowedIntents.find(
                  (intent: IntentDefinition) => intent.type === event.target.value
                );
                if (next) {
                  setSelectedIntent(next);
                }
              }}
            >
              {allowedIntents.map((intent: IntentDefinition) => (
                <option key={intent.type} value={intent.type}>
                  {intent.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Payload JSON</span>
            <textarea value={payloadText} onChange={(event) => setPayloadText(event.target.value)} />
          </label>
          <button onClick={() => void handleIntentSubmit()}>Submit Intent</button>
          <p className="message">{message}</p>
        </article>
      </section>

      <section className="grid three-up">
        <article className="panel">
          <h2>Current Sprint</h2>
          <pre>{JSON.stringify(snapshot.sprint ?? {}, null, 2)}</pre>
        </article>
        <article className="panel">
          <h2>Ceremonies</h2>
          <pre>{JSON.stringify(snapshot.ceremony ?? {}, null, 2)}</pre>
        </article>
        <article className="panel">
          <h2>Backlog</h2>
          <pre>{JSON.stringify(snapshot.backlog ?? {}, null, 2)}</pre>
        </article>
      </section>

      <section className="grid two-up">
        <article className="panel">
          <h2>Artifacts</h2>
          <div className="button-row">
            <button onClick={() => void loadArtifact("planning")}>Planning</button>
            <button onClick={() => void loadArtifact("review")}>Review</button>
            <button onClick={() => void loadArtifact("retro")}>Retro</button>
            <button onClick={() => void loadArtifact("backlog-refinement")}>Refinement</button>
          </div>
          <pre>{artifact}</pre>
        </article>
        <article className="panel">
          <h2>Event History</h2>
          <div className="event-list">
            {events.map((event, index) => (
              <div key={`${String(event.id)}-${index}`} className="event-item">
                <strong>{String(event.type)}</strong>
                <span>{String(event.timestamp ?? "")}</span>
              </div>
            ))}
          </div>
        </article>
      </section>
    </main>
  );
}

function loadSession(): Session {
  const raw = localStorage.getItem("scrumflow-session");
  if (!raw) {
    return DEFAULT_SESSION;
  }

  try {
    return JSON.parse(raw) as Session;
  } catch {
    return DEFAULT_SESSION;
  }
}

async function apiGet<T>(path: string, session: Session): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: sessionHeaders(session)
  });

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }

  return (await response.json()) as T;
}

async function apiPost<T>(path: string, body: unknown, session: Session): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...sessionHeaders(session)
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errorBody = (await response.json()) as { error?: string };
    throw new Error(errorBody.error ?? `Request failed: ${response.status}`);
  }

  return (await response.json()) as T;
}

function sessionHeaders(session: Session): Record<string, string> {
  return {
    "x-scrum-role": session.role,
    "x-scrum-name": session.name,
    "x-scrum-id": session.id
  };
}
