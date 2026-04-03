# SPEC-001: Automated Scrum Flow - Technical Specification

**Date**: 2026-04-02  
**Status**: Draft  
**ADR Reference**: ADR-001  
**Issue**: #1

---

## 1. Overview

ScrumFlow ist eine lokale Web-Applikation, die alle Scrum-Zeremonien eines Teams (PO, SM,
Lead Dev/Architect, Full Stack Dev, DevOps Engineer, Tester) dateibasiert orchestriert.
Die Anwendung steuert den Prozessfluss, erzwingt Rollenrechte und dokumentiert alle
Entscheidungen als auditierbare Artefakte auf dem lokalen Dateisystem.

---

## 2. Selected Tech Stack

| Schicht | Technologie | Begruendung |
|---------|-------------|-------------|
| Backend Runtime | Node.js >= 20 LTS | Constraint, ausgewählt durch Nutzer |
| Backend Framework | Express 4.x | Minimal, stabil, kein Overhead |
| Frontend Framework | React 18 + Vite | Standard SPA, schnelles Dev-Setup |
| State-Serialisierung | NDJSON (Newline Delimited JSON) | Append-only, menschenlesbar, zeilenweise parsebar |
| Dokumentformat | Markdown (.md) | Menschenlesbar, diff-faehig, kein Vendor-Lock |
| Read-Models | JSON-Dateien | Schneller Read-Zugriff ohne Event-Replay |
| Realtime-Push | Server-Sent Events (SSE) | Unidirektional, kein WebSocket-Overhead |
| Datei-Locking | proper-lockfile (npm) | Verhindert Concurrent Write Corruption |
| Build-Tool | Vite | Schneller HMR, kein Eject-Problem |
| Styling | Tailwind CSS | Utility-first, kein CSS-Bundle-Problem |

---

## 3. System Architecture

### 3.1 Komponentenuebersicht

```mermaid
graph TD
    subgraph "Client (Browser)"
        SPA["React SPA"]
        RM_C["Lokaler Read-Cache\n(React State)"]
        SSE_C["SSE Client\n(EventSource)"]
    end

    subgraph "Node.js Backend (localhost:3000)"
        API["REST API\nExpress Router"]
        AUTH["Role Resolver\n(Session Cookie)"]
        VALVE["Event Valve\n(validiert + appendet)"]
        STM["State Machine Registry\n(je Zeremonie eine Instanz)"]
        PROJ["Projector Service\n(Event -> Read-Model)"]
        SSE_S["SSE Broadcaster"]
        FW["Chokidar File Watcher"]
    end

    subgraph "File System"
        EVENTS["/data/events.ndjson"]
        READM["/data/read-models/\ncurrent-sprint.json\nbacklog.json\nceremony-state.json\nteam.json"]
        ARTS["/data/artifacts/\nSPRINT-{n}/\n  planning.md\n  review.md\n  retro.md\n  dailies/\n  backlog-refinement.md"]
        CFG["/config/scrum.json\n(Team, Rollen, Sprint-Config)"]
    end

    SPA -->|"POST /api/intent"| API
    API --> AUTH
    AUTH --> VALVE
    VALVE --> STM
    STM -->|gueltig| EVENTS
    EVENTS -->|watch| FW
    FW --> PROJ
    PROJ --> READM
    FW --> SSE_S
    SSE_S -->|SSE Stream| SSE_C
    SSE_C --> RM_C
    SPA -->|"GET /api/state/*"| API
    API --> READM
    VALVE -->|Markdown-Template| ARTS
```

### 3.2 Datenfluss: Human-in-the-Loop Intent

```mermaid
sequenceDiagram
    actor User as User (Rolle: SM)
    participant SPA
    participant API
    participant STM as State Machine
    participant FS as File System

    User->>SPA: Klickt "Sprint starten"
    SPA->>API: POST /api/intent {type: SPRINT_START, actor: sm, sprintId: 3}
    API->>STM: validate(currentState, intent)
    alt Uebergang erlaubt
        STM-->>API: OK + naechster State
        API->>FS: append event.ndjson
        API->>FS: create SPRINT-3/planning.md (Template)
        API-->>SPA: 200 {newState: PLANNING}
        FS-->>SPA: SSE: state_changed
    else Uebergang nicht erlaubt (z.B. falsche Rolle)
        STM-->>API: REJECTED + reason
        API-->>SPA: 409 {error: "Rolle SM darf diesen Schritt nicht ausfuehren"}
    end
```

---

## 4. Dateistruktur (File System Layout)

```mermaid
graph TD
    ROOT["/scrumflow-data/"]
    ROOT --> CFG_DIR["config/"]
    ROOT --> DATA["data/"]
    ROOT --> ART["artifacts/"]

    CFG_DIR --> SCRUM_CFG["scrum.json\n(Team, Rollen, Velocity, SprintLaenge)"]

    DATA --> EVENTS_F["events.ndjson\n(append-only Event Log)"]
    DATA --> RM["read-models/"]
    RM --> CUR_SPRINT["current-sprint.json"]
    RM --> BACKLOG_F["backlog.json"]
    RM --> CEREMONY_F["ceremony-state.json"]
    RM --> TEAM_F["team.json"]

    ART --> S1["SPRINT-1/"]
    S1 --> PL["planning.md"]
    S1 --> REV["review.md"]
    S1 --> RET["retro.md"]
    S1 --> DAI["dailies/"]
    DAI --> D1["2026-04-07.md"]
    S1 --> REF["backlog-refinement.md"]
    S1 --> BL_SNAP["backlog-snapshot.json"]
```

---

## 5. Zeremonien-State-Machines

Jede Zeremonie ist eine eigene endliche Zustandsmaschine. Uebergaenge sind streng
an Rollen gebunden.

### 5.1 Sprint Planning

```mermaid
stateDiagram-v2
    [*] --> BACKLOG_READY : Sprint existiert, Backlog gefuellt
    BACKLOG_READY --> PLANNING_OPEN : SM: open_planning
    PLANNING_OPEN --> GOAL_SET : PO: set_sprint_goal
    GOAL_SET --> STORIES_SELECTED : PO: commit_stories
    STORIES_SELECTED --> CAPACITY_SET : SM: set_team_capacity
    CAPACITY_SET --> TASKS_BROKEN_DOWN : LeadDev: confirm_breakdown
    TASKS_BROKEN_DOWN --> PLANNING_DONE : SM: close_planning
    PLANNING_DONE --> [*]
```

### 5.2 Daily Standup

```mermaid
stateDiagram-v2
    [*] --> DAILY_OPEN : SM: open_daily
    DAILY_OPEN --> UPDATES_COLLECTED : Alle Rollen: submit_update
    UPDATES_COLLECTED --> BLOCKERS_REVIEWED : SM: review_blockers
    BLOCKERS_REVIEWED --> DAILY_CLOSED : SM: close_daily
    DAILY_CLOSED --> [*]
```

### 5.3 Sprint Review

```mermaid
stateDiagram-v2
    [*] --> REVIEW_OPEN : SM: open_review
    REVIEW_OPEN --> DEMOS_DONE : LeadDev: mark_demos_complete
    DEMOS_DONE --> FEEDBACK_COLLECTED : PO: record_feedback
    FEEDBACK_COLLECTED --> VELOCITY_RECORDED : SM: record_velocity
    VELOCITY_RECORDED --> REVIEW_CLOSED : PO: accept_increment
    REVIEW_CLOSED --> [*]
```

### 5.4 Retrospektive

```mermaid
stateDiagram-v2
    [*] --> RETRO_OPEN : SM: open_retro
    RETRO_OPEN --> ITEMS_COLLECTED : Alle Rollen: submit_retro_item
    ITEMS_COLLECTED --> ITEMS_VOTED : Alle Rollen: vote_on_items
    ITEMS_VOTED --> ACTIONS_DEFINED : SM: define_actions
    ACTIONS_DEFINED --> RETRO_CLOSED : SM: close_retro
    RETRO_CLOSED --> [*]
```

### 5.5 Backlog Refinement

```mermaid
stateDiagram-v2
    [*] --> REFINEMENT_OPEN : SM: open_refinement
    REFINEMENT_OPEN --> STORIES_DISCUSSED : PO: present_stories
    STORIES_DISCUSSED --> STORIES_ESTIMATED : Team: submit_estimates
    STORIES_ESTIMATED --> STORIES_ACCEPTED : PO: accept_refined_stories
    STORIES_ACCEPTED --> REFINEMENT_CLOSED : SM: close_refinement
    REFINEMENT_CLOSED --> [*]
```

---

## 6. Rollenberechtigungsmatrix

| Intent / Aktion | PO | SM | LeadDev | Dev | DevOps | Tester |
|-----------------|----|----|---------|-----|--------|--------|
| Sprint erstellen | - | X | - | - | - | - |
| Planning oeffnen | - | X | - | - | - | - |
| Sprint Goal setzen | X | - | - | - | - | - |
| Stories committen | X | - | - | - | - | - |
| Kapazitaet setzen | - | X | - | - | - | - |
| Breakdown bestaetigen | - | - | X | - | - | - |
| Daily oeffnen / schliessen | - | X | - | - | - | - |
| Daily Update abgeben | X | X | X | X | X | X |
| Blocker melden | X | X | X | X | X | X |
| Review oeffnen | - | X | - | - | - | - |
| Demos abzeichnen | - | - | X | - | - | - |
| Feedback erfassen | X | - | - | - | - | - |
| Increment abnehmen | X | - | - | - | - | - |
| Retro oeffnen / schliessen | - | X | - | - | - | - |
| Retro-Item einreichen | X | X | X | X | X | X |
| Retro-Abstimmung | X | X | X | X | X | X |
| Massnahmen definieren | - | X | - | - | - | - |
| Refinement oeffnen | - | X | - | - | - | - |
| Stories praesentieren | X | - | - | - | - | - |
| Estimates abgeben | - | - | X | X | X | X |
| Refined Stories akzeptieren | X | - | - | - | - | - |
| Story erstellen / bearbeiten | X | - | X | - | - | - |
| Story zu Sprint hinzufuegen | X | - | - | - | - | - |

---

## 7. Event Schema

Jede Zeile in `events.ndjson` entspricht einem Event-Objekt.

### Event-Struktur

| Feld | Typ | Pflicht | Beschreibung |
|------|-----|---------|--------------|
| id | UUID v4 | Ja | Eindeutige Event-ID |
| timestamp | ISO 8601 | Ja | UTC-Zeitstempel |
| type | string (Enum) | Ja | Event-Typ (z.B. SPRINT_STARTED) |
| actor | object | Ja | {id, role, name} des ausfuehrenden Nutzers |
| sprintId | string | Nein | Referenz auf Sprint (wenn relevant) |
| ceremonyType | string (Enum) | Nein | planning \| daily \| review \| retro \| refinement |
| payload | object | Nein | Event-spezifische Daten |
| correlationId | UUID v4 | Nein | Verknuepft zusammengehoerende Events |

### Event-Typ-Katalog

| Event-Typ | Ausloesende Intent | Erzeugte Artefakte |
|-----------|-------------------|-------------------|
| SPRINT_CREATED | create_sprint | SPRINT-{n}/ Verzeichnis |
| PLANNING_OPENED | open_planning | planning.md (Template) |
| SPRINT_GOAL_SET | set_sprint_goal | Update planning.md |
| STORIES_COMMITTED | commit_stories | Update planning.md, backlog-snapshot.json |
| PLANNING_CLOSED | close_planning | planning.md finalisiert |
| DAILY_OPENED | open_daily | dailies/{date}.md |
| DAILY_UPDATE_SUBMITTED | submit_update | Update dailies/{date}.md |
| BLOCKER_RAISED | report_blocker | Update dailies/{date}.md, blockers-section |
| DAILY_CLOSED | close_daily | dailies/{date}.md finalisiert |
| REVIEW_OPENED | open_review | review.md (Template) |
| DEMOS_COMPLETED | mark_demos_complete | Update review.md |
| FEEDBACK_RECORDED | record_feedback | Update review.md |
| INCREMENT_ACCEPTED | accept_increment | Update review.md, velocity gespeichert |
| REVIEW_CLOSED | close_review | review.md finalisiert |
| RETRO_OPENED | open_retro | retro.md (Template) |
| RETRO_ITEM_SUBMITTED | submit_retro_item | Update retro.md |
| RETRO_VOTED | vote_on_items | Update retro.md |
| RETRO_ACTIONS_DEFINED | define_actions | Update retro.md, action-items-section |
| RETRO_CLOSED | close_retro | retro.md finalisiert |
| REFINEMENT_OPENED | open_refinement | backlog-refinement.md |
| STORIES_ESTIMATED | submit_estimates | Update backlog.json (Estimate-Felder) |
| REFINEMENT_CLOSED | close_refinement | backlog-refinement.md finalisiert |

---

## 8. REST API Kontrakt

Basis-URL: `http://localhost:3000/api`

### Authentifizierung / Rolle

| Endpunkt | Methode | Beschreibung |
|----------|---------|--------------|
| /session | POST | Rolle und Name setzen (kein Passwort -- lokale Benutzung) |
| /session | GET | Aktuelle Rolle/Session lesen |
| /session | DELETE | Session beenden |

### State Abfragen

| Endpunkt | Methode | Beschreibung |
|----------|---------|--------------|
| /state/sprint | GET | Aktueller Sprint (Read-Model) |
| /state/backlog | GET | Vollstaendiger Backlog |
| /state/ceremony | GET | Aktueller Zeremonienstatus |
| /state/team | GET | Team-Konfiguration und Kapazitaet |
| /events | GET | Event-Log (paginiert, optional filter by sprintId) |

### Intent (Aktionen ausloesen)

| Endpunkt | Methode | Beschreibung |
|----------|---------|--------------|
| /intent | POST | Universeller Intent-Endpunkt, body: {type, payload} |

### Artefakte

| Endpunkt | Methode | Beschreibung |
|----------|---------|--------------|
| /artifacts/:sprintId/:type | GET | Markdown-Artefakt lesen (HTML-rendered) |
| /artifacts/:sprintId/backlog-snapshot | GET | Backlog-Snapshot als JSON |

### Realtime

| Endpunkt | Methode | Beschreibung |
|----------|---------|--------------|
| /stream | GET | SSE-Stream fuer State-Aenderungen (Content-Type: text/event-stream) |

---

## 9. Frontend-Struktur (komponentenbasiert)

```mermaid
graph TD
    APP["App.tsx\n(Routing, Session-Provider)"]

    APP --> DASH["Dashboard\n(Rolle-spezifisch)"]
    APP --> SPRINT["SprintBoard\n(Backlog + Stories)"]
    APP --> CER["CeremonyView\n(aktuell aktive Zeremonie)"]
    APP --> ART["ArtifactViewer\n(Markdown-Anzeige)"]
    APP --> HIST["EventHistory\n(Audit Log)"]

    DASH --> ROLE_CTX["RoleContext\n(welche Aktionen sind sichtbar)"]

    CER --> PLANNING["PlanningView"]
    CER --> DAILY["DailyView"]
    CER --> REVIEW["ReviewView"]
    CER --> RETRO["RetroView"]
    CER --> REFINEMENT["RefinementView"]

    SPRINT --> STORY_CARD["StoryCard"]
    SPRINT --> STORY_FORM["StoryForm"]
```

### Rollenbasierte Sichtbarkeit

Die UI rendert Aktions-Buttons nur, wenn die aktuelle Session-Rolle die jeweilige
Intent-Aktion laut Berechtigungsmatrix (Abschnitt 6) ausfuehren darf. Die Validierung
erfolgt DOPPELT: im Frontend (UX) und im Backend (Valve).

---

## 10. Markdown-Artefakt-Templates

Jede Zeremonie erzeugt beim Oeffnen ein vorbefuelltes Markdown-Dokument.

### Template-Variablen (Beispiel: planning.md)

| Variable | Quelle |
|----------|--------|
| {{sprint_id}} | Event payload |
| {{sprint_goal}} | Event SPRINT_GOAL_SET.payload.goal |
| {{start_date}} | Sprint-Config |
| {{end_date}} | Sprint-Config + Laenge |
| {{team_capacity}} | Event CAPACITY_SET.payload |
| {{committed_stories}} | Event STORIES_COMMITTED.payload (Liste) |
| {{created_at}} | Event timestamp |

---

## 11. Sicherheitsbetrachtung

Da die Anwendung ausschliesslich lokal laeuft (localhost), sind die Sicherheitsanforderungen
gegenueber einem Produktionssystem reduziert. Folgende Massnahmen sind dennoch vorgesehen:

| Bereich | Massnahme |
|---------|-----------|
| Input Validation | Alle Intent-Payloads werden gegen ein JSON Schema validiert (ajv) |
| Rolle-Enforcement | Double-Validation: Frontend filtert, Backend blockiert (State Machine als einzige Authority) |
| Path Traversal | Artefakt-Pfade werden normalisiert und gegen das Data-Verzeichnis geprueft |
| CSRF | Nicht anwendbar (kein Cookie-Auth fuer State-aendernde Requests, Session ist zustandslos per Role-Header) |
| Datei-Encoding | Alle Markdown/JSON-Inhalte werden als UTF-8 geschrieben und gelesen |

---

## 12. Performance-Ziele

| Metrik | Ziel | Messbare Bedingung |
|--------|------|-------------------|
| Intent-Response-Zeit | < 200ms | Fuer Event-Append + Read-Model-Update |
| SSE-Push-Latenzy | < 500ms | Von Event-Append bis Browser-Benachrichtigung |
| Initiales Laden | < 2s | SPA + initiales State-Laden auf lokalem Rechner |
| Event-Log-Groesse | < 10MB / Sprint | Log-Compaction nach Sprint-Abschluss |
| Gleichzeitige Benutzer | 6 | Entspricht Teamgroesse |

---

## 13. Verzeichnisstruktur des Projekts

```mermaid
graph TD
    ROOT["scrumflow/"]
    ROOT --> BE["backend/"]
    ROOT --> FE["frontend/"]
    ROOT --> DATA_DIR["scrumflow-data/\n(auserhalb des Repos, gitignored)"]
    ROOT --> CFG_ROOT["config/\n(scrum.json)"]

    BE --> ROUTES["routes/\nintent.js, state.js, stream.js, artifacts.js"]
    BE --> SM_DIR["state-machines/\nplanning.js, daily.js, review.js, retro.js, refinement.js"]
    BE --> PROJ_DIR["projector/\nindex.js (Event->ReadModel)"]
    BE --> TMPL["templates/\nplanning.md, daily.md, review.md, retro.md, refinement.md"]
    BE --> STORE["store/\nevent-store.js, read-model-store.js"]
    BE --> SERVER["server.js"]

    FE --> COMP["src/components/"]
    FE --> HOOKS["src/hooks/\nuseSSE.ts, useRole.ts, useCeremony.ts"]
    FE --> VIEWS["src/views/"]
    FE --> VITE["vite.config.ts"]
```

---

## 14. Offene Fragen / Entscheidungspunkte fuer Engineer

| Nr | Frage | Empfehlung |
|----|-------|-----------|
| 1 | Wie werden mehrere gleichzeitige Intent-Requests gehandhabt? | Schreib-Queue per Sprint-ID (async Queue) |
| 2 | Multi-Browser-Session: kann eine Rolle mehrfach eingeloggt sein? | Ja, Session ist zustandslos (kein Multiplizitaets-Enforcement in Phase 1) |
| 3 | Soll der Event-Log komprimiert werden (gzip)? | Nein in Phase 1, NDJSON ist bereits zeilenweise streambar |
| 4 | Versionierung von Artefakten (mehrere Versionen eines planning.md)? | Nicht in Phase 1 -- Git des Data-Verzeichnisses optional durch Nutzer |
