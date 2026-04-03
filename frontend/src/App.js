import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { INTENTS } from "./intents";
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000/api";
const DEFAULT_SESSION = {
    id: "sm-scrum-master",
    name: "Scrum Master",
    role: "sm"
};
export default function App() {
    const [session, setSession] = useState(() => loadSession());
    const [selectedIntent, setSelectedIntent] = useState(INTENTS[0]);
    const [payloadText, setPayloadText] = useState(JSON.stringify(INTENTS[0].samplePayload, null, 2));
    const [snapshot, setSnapshot] = useState({
        sprint: {},
        backlog: {},
        ceremony: {},
        team: {}
    });
    const [events, setEvents] = useState([]);
    const [artifact, setArtifact] = useState("");
    const [message, setMessage] = useState("");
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
    async function refreshState(activeSession) {
        const [sprint, backlog, ceremony, team, eventLog] = await Promise.all([
            apiGet("/state/sprint", activeSession),
            apiGet("/state/backlog", activeSession),
            apiGet("/state/ceremony", activeSession),
            apiGet("/state/team", activeSession),
            apiGet("/events", activeSession)
        ]);
        setSnapshot({ sprint, backlog, ceremony, team });
        setEvents(eventLog.reverse());
    }
    async function handleSessionSubmit(formData) {
        const nextSession = {
            role: formData.get("role"),
            name: String(formData.get("name") ?? ""),
            id: String(formData.get("id") ?? "") || undefined
        };
        const result = await apiPost("/session", nextSession, DEFAULT_SESSION);
        setSession(result.session);
        localStorage.setItem("scrumflow-session", JSON.stringify(result.session));
        setMessage(`Session switched to ${result.session.role}`);
    }
    async function handleIntentSubmit() {
        try {
            const payload = JSON.parse(payloadText);
            await apiPost("/intent", { type: selectedIntent.type, payload }, session);
            setMessage(`Intent ${selectedIntent.type} accepted.`);
            await refreshState(session);
        }
        catch (error) {
            setMessage(error instanceof Error ? error.message : "Intent failed.");
        }
    }
    async function loadArtifact(type) {
        const currentSprintId = typeof snapshot.sprint.currentSprintId === "string"
            ? snapshot.sprint.currentSprintId
            : null;
        if (!currentSprintId) {
            setArtifact("No sprint selected.");
            return;
        }
        const response = await apiGet(`/artifacts/${currentSprintId}/${type}`, session);
        setArtifact(response.markdown);
    }
    const allowedIntents = INTENTS.filter((intent) => intent.roles.includes(session.role));
    return (_jsxs("main", { className: "shell", children: [_jsxs("section", { className: "hero", children: [_jsxs("div", { children: [_jsx("p", { className: "eyebrow", children: "Automated Scrum Flow" }), _jsx("h1", { children: "ScrumFlow MVP" }), _jsx("p", { className: "lede", children: "Local, file-based Scrum orchestration with role-aware manual checkpoints." })] }), _jsxs("div", { className: "status-card", children: [_jsx("span", { children: "Active role" }), _jsx("strong", { children: session.role }), _jsx("small", { children: session.name })] })] }), _jsxs("section", { className: "grid two-up", children: [_jsxs("article", { className: "panel", children: [_jsx("h2", { children: "Session" }), _jsxs("form", { onSubmit: (event) => {
                                    event.preventDefault();
                                    void handleSessionSubmit(new FormData(event.currentTarget));
                                }, className: "stack", children: [_jsxs("label", { children: [_jsx("span", { children: "Name" }), _jsx("input", { name: "name", defaultValue: session.name, required: true })] }), _jsxs("label", { children: [_jsx("span", { children: "Role" }), _jsxs("select", { name: "role", defaultValue: session.role, children: [_jsx("option", { value: "po", children: "PO" }), _jsx("option", { value: "sm", children: "SM" }), _jsx("option", { value: "lead-dev", children: "Lead Dev" }), _jsx("option", { value: "dev", children: "Dev" }), _jsx("option", { value: "devops", children: "DevOps" }), _jsx("option", { value: "tester", children: "Tester" })] })] }), _jsxs("label", { children: [_jsx("span", { children: "Actor ID" }), _jsx("input", { name: "id", defaultValue: session.id })] }), _jsx("button", { type: "submit", children: "Use Session" })] })] }), _jsxs("article", { className: "panel", children: [_jsx("h2", { children: "Intent Console" }), _jsxs("label", { children: [_jsx("span", { children: "Intent" }), _jsx("select", { value: selectedIntent.type, onChange: (event) => {
                                            const next = allowedIntents.find((intent) => intent.type === event.target.value);
                                            if (next) {
                                                setSelectedIntent(next);
                                            }
                                        }, children: allowedIntents.map((intent) => (_jsx("option", { value: intent.type, children: intent.label }, intent.type))) })] }), _jsxs("label", { children: [_jsx("span", { children: "Payload JSON" }), _jsx("textarea", { value: payloadText, onChange: (event) => setPayloadText(event.target.value) })] }), _jsx("button", { onClick: () => void handleIntentSubmit(), children: "Submit Intent" }), _jsx("p", { className: "message", children: message })] })] }), _jsxs("section", { className: "grid three-up", children: [_jsxs("article", { className: "panel", children: [_jsx("h2", { children: "Current Sprint" }), _jsx("pre", { children: JSON.stringify(snapshot.sprint ?? {}, null, 2) })] }), _jsxs("article", { className: "panel", children: [_jsx("h2", { children: "Ceremonies" }), _jsx("pre", { children: JSON.stringify(snapshot.ceremony ?? {}, null, 2) })] }), _jsxs("article", { className: "panel", children: [_jsx("h2", { children: "Backlog" }), _jsx("pre", { children: JSON.stringify(snapshot.backlog ?? {}, null, 2) })] })] }), _jsxs("section", { className: "grid two-up", children: [_jsxs("article", { className: "panel", children: [_jsx("h2", { children: "Artifacts" }), _jsxs("div", { className: "button-row", children: [_jsx("button", { onClick: () => void loadArtifact("planning"), children: "Planning" }), _jsx("button", { onClick: () => void loadArtifact("review"), children: "Review" }), _jsx("button", { onClick: () => void loadArtifact("retro"), children: "Retro" }), _jsx("button", { onClick: () => void loadArtifact("backlog-refinement"), children: "Refinement" })] }), _jsx("pre", { children: artifact })] }), _jsxs("article", { className: "panel", children: [_jsx("h2", { children: "Event History" }), _jsx("div", { className: "event-list", children: events.map((event, index) => (_jsxs("div", { className: "event-item", children: [_jsx("strong", { children: String(event.type) }), _jsx("span", { children: String(event.timestamp ?? "") })] }, `${String(event.id)}-${index}`))) })] })] })] }));
}
function loadSession() {
    const raw = localStorage.getItem("scrumflow-session");
    if (!raw) {
        return DEFAULT_SESSION;
    }
    try {
        return JSON.parse(raw);
    }
    catch {
        return DEFAULT_SESSION;
    }
}
async function apiGet(path, session) {
    const response = await fetch(`${API_BASE_URL}${path}`, {
        headers: sessionHeaders(session)
    });
    if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`);
    }
    return (await response.json());
}
async function apiPost(path, body, session) {
    const response = await fetch(`${API_BASE_URL}${path}`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...sessionHeaders(session)
        },
        body: JSON.stringify(body)
    });
    if (!response.ok) {
        const errorBody = (await response.json());
        throw new Error(errorBody.error ?? `Request failed: ${response.status}`);
    }
    return (await response.json());
}
function sessionHeaders(session) {
    return {
        "x-scrum-role": session.role,
        "x-scrum-name": session.name,
        "x-scrum-id": session.id
    };
}
