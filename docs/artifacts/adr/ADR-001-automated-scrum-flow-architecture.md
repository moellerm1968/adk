# ADR-001: Automated Scrum Flow - Architecture Decision

**Date**: 2026-04-02  
**Status**: Accepted  
**Issue**: #1  
**Confidence**: HIGH

---

## Context

### Problem Statement

Ein lokales Team mit 6 Rollen (PO, SM, Lead Dev/Architect, Full Stack Dev, DevOps Engineer, Tester)
benoetigt einen vollstaendig dateibasierten, automatisierten Scrum-Flow. Der Flow soll alle
Scrum-Zeremonien abdecken (Sprint Planning, Daily, Review, Retro, Backlog Refinement) und als
Human-in-the-Loop-Prozess umgesetzt werden: Automatik uebernimmt Orchestrierung und
Dokumentenverwaltung, Menschen treffen Entscheidungen und geben Freigaben.

### Constraints

- Keine externen Tools, keine Cloud-APIs, kein Jira, kein GitHub Integration
- Dateibasiertes Backend: alle Artefakte als Markdown/JSON auf Disk
- Node.js Backend, lokale Web-App
- Greenfield, keine Altlast
- Human-in-the-Loop: Automatisierung unterstuetzt, ersetzt keine Entscheidungen
- Offline-faehig, keine externen Abhaengigkeiten zur Laufzeit

### Quality Attributes

| Attribut | Ziel |
|----------|------|
| Nachvollziehbarkeit | Jede Statusaenderung und Entscheidung ist in Dateien auditierbar |
| Einfachheit | Kein Deployment-Overhead, `npm start` reicht |
| Erweiterbarkeit | Neue Zeremonien und Rollenregeln ohne Architekturbruch hinzufuegbar |
| Offline-Faehigkeit | 100% lokal, kein Netzwerkzugriff benoetigt |
| Rollenbasierte UX | Jede Rolle sieht nur ihren relevanten Kontext |

---

## AI-First Assessment

**Bewertung**: AI/LLM-Einsatz wurde evaluiert und bewusst ausgeschlossen.

**Begruendung**: Der Scope verlangt klassische Workflow-Automatisierung mit menschlichen
Entscheidungspunkten. LLM-Integration wuerde externe API-Abhaengigkeiten erzeugen
(widerspricht Constraint "keine externen Tools") oder erhebliche Komplexitaet fuer lokale
Modelle hinzufuegen. Der Mehrwert rechtfertigt diese Komplexitaet fuer Phase 1 nicht.
KI-gestuetzte Funktionen (z.B. automatische Story-Schätzungshilfe) koennen in Phase 2 als
optionales Plugin nachgeruestet werden.

---

## Options

### Option A: Single-Process Monolith mit File-State

Ein einzelner Node.js HTTP-Server liest und schreibt alle Zustandsdaten direkt als JSON-Dateien.
Die Web-App kommuniziert per REST-API.

```mermaid
graph TD
    Browser["Browser (React SPA)"] -->|REST| Server["Node.js Express Server"]
    Server -->|read/write| FS["File System\n/data/sprints/\n/data/backlog/\n/data/ceremonies/"]
    Server -->|watch| FS
```

**Vorteile**:
- Minimale Komplexitaet
- Kein Build-Step fuer Backend
- Direktes File-Debugging moeglich

**Nachteile**:
- Concurrent Writes ohne Lock-Mechanismus fehleranfaellig
- State-Management und API-Layer wachsen unkontrolliert zusammen
- Schwergewichtig fuer spaetere Rollenberechtigungen

**Confidence**: MEDIUM

---

### Option B: Event-Sourced File Store mit rollenbasiertem State-Machine (EMPFOHLEN)

Der Kern ist eine dateibasierte Event-Log-Datei (append-only NDJSON). Der aktuelle
Prozessstand wird als Read-Model aus dem Event-Log projiziert. Die Zustandsmaschine
definiert erlaubte Uebergaenge pro Zeremonie und Rolle.

```mermaid
graph TD
    Browser["Browser (React SPA)"]

    subgraph "Node.js Backend"
        API["REST API Layer\n(Express)"]
        SM["State Machine\n(per Ceremony)"]
        EP["Event Processor\n(projiziert Read Models)"]
        FW["File Watcher\n(SSE Push an Browser)"]
    end

    subgraph "File System"
        EVT["/data/events.ndjson\n(append-only Event Log)"]
        RM["/data/read-models/\n*.json"]
        ART["/data/artifacts/\n*.md (Dokumente)"]
        CFG["/config/scrum.json\n(Team, Sprints, Rollen)"]
    end

    Browser -->|"POST /api/events"| API
    API -->|validate + append| SM
    SM -->|append event| EVT
    EVT -->|on change| EP
    EP -->|write| RM
    RM -->|GET /api/state/*| Browser
    FW -->|SSE| Browser
    API -->|create/update| ART
```

**Vorteile**:
- Vollstaendiges Audit-Log aller Aktionen (jede Entscheidung rückverfolgbar)
- Zustandsmaschine erzwingt valide Prozessuebergaenge
- Read-Models ermöglichen schnelle Abfragen ohne Event-Replay im Request-Pfad
- Deterministisches Replay: State kann jederzeit neu rekonstruiert werden
- Concurrent-Write-Safety durch append-only Semantik

**Nachteile**:
- Hoeherer initialer Implementierungsaufwand als Option A
- Entwickler muessen Event-Sourcing-Pattern verstehen

**Confidence**: HIGH

---

### Option C: SQLite als lokale Datenbank

Statt Flat Files wird SQLite als lokale Datenbank verwendet.

```mermaid
graph TD
    Browser["Browser (React SPA)"] -->|REST| API["Node.js API"]
    API -->|SQL| DB["SQLite\nscrumflow.db"]
```

**Vorteile**:
- ACID-Transaktionen
- Leistungsstarke Abfragen
- Weit verbreitetes Muster

**Nachteile**:
- Binaere Datenbankdatei -- nicht menschenlesbar, kein einfaches Git-Diff
- Widerspricht dem Prinzip "dateibasierte Dokumentation"
- Kein auditierbar lesbares Protokoll ohne spezielle Tools
- Sperrt Filebasierte-Artefakte (Markdown) aus

**Confidence**: MEDIUM (technisch solide, aber fachlich falsch fuer diesen Kontext)

---

## Evaluation Matrix

| Kriterium | Gewicht | Option A | Option B | Option C |
|-----------|---------|----------|----------|----------|
| Nachvollziehbarkeit | 25% | 2 | 5 | 3 |
| Concurrent Safety | 20% | 1 | 4 | 5 |
| Einfachheit (Setup) | 20% | 5 | 3 | 3 |
| Erweiterbarkeit | 20% | 2 | 5 | 4 |
| Menschenlesbare Dateien | 15% | 3 | 5 | 1 |
| **Gewichteter Score** | | **2.6** | **4.4** | **3.2** |

*(1 = schlecht, 5 = sehr gut)*

---

## Decision

**Option B: Event-Sourced File Store mit rollenbasierter State Machine**

Die append-only Event-Log-Architektur ist die einzige Option, die gleichzeitig vollstaendige
Auditierbarkeit, sichere Concurrent Writes, menschenlesbare Dateien und eine erzwingbare
Prozesssteuerung bietet. Der hoehere initiale Aufwand ist durch die signifikant bessere
Qualitaet des Prozess-Audit-Trails und die strukturierte Zustandssteuerung gerechtfertigt.

---

## Consequences

### Positive

- Jede Rollenentscheidung ist im Event Log mit Timestamp und User dauerhaft gespeichert
- Bugs im State koennen durch Event-Replay debuggt werden
- Neue Zeremonien werden als neue State-Machine-Definitionen hinzugefuegt, kein Umbau des Kerns

### Risiken und Mitigationen

| Risiko | Mitigation |
|--------|-----------|
| Event Log waechst sehr gross | Log-Compaction nach abgeschlossenem Sprint |
| Komplexitaet des Event-Sourcings fuer Einsteiger | Klare Konventionen und Typen-Definitionen im Spec |
| SSE-Verbindungen bei langer Inaktivitaet | Heartbeat alle 30s, Client-seitiger Reconnect |

### Migration

Greenfield -- keine bestehenden Daten zu migrieren.
