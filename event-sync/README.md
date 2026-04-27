# Event Sync Service

A full-stack service that ingests meeting records from two upstream systems (a CRM and a Calendar API), reconciles records that refer to the same real-world meeting, and serves a unified view through a React frontend backed by a FastAPI REST API.

---

## Quick Start

```bash
# From the project root
chmod +x start.sh
./start.sh
```

| Service | URL |
|---|---|
| React Frontend | http://localhost:5173 |
| FastAPI Backend | http://localhost:8000 |
| Interactive API Docs | http://localhost:8000/docs |

Or start each manually:

```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Frontend (separate terminal)
cd frontend
npm install
npm run dev
```

**Requirements:** Python 3.10+, Node 18+

---

## Project Structure

```
event-sync/
├── data/
│   ├── calendar_events.json     # Source A — Calendar API
│   └── crm_events.json          # Source B — CRM API
├── backend/
│   ├── main.py                  # FastAPI app, routes, filtering
│   ├── reconciler.py            # Core matching + merging logic
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── App.jsx
│       └── components/
│           ├── Sidebar.jsx      # Filters panel
│           ├── SummaryBar.jsx   # Aggregate stats
│           ├── MeetingList.jsx  # Scrollable meeting list
│           └── MeetingDetail.jsx # Detail view + raw sources + conflicts
└── start.sh                     # Single-command startup
```

---

## REST API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/meetings` | List all reconciled meetings (supports filters) |
| GET | `/api/meetings/{id}` | Single meeting by ID |
| GET | `/api/summary` | Aggregate stats + intra-source duplicate flags |
| GET | `/api/health` | Health check |

**Query parameters for `/api/meetings`:**

| Param | Type | Description |
|---|---|---|
| `source` | string | `both` / `crm_only` / `calendar_only` |
| `owner` | string | Partial match on relationship owner name |
| `has_conflicts` | bool | `true` to return only conflicted records |
| `status` | string | `confirmed` / `tentative` / `cancelled` / `scheduled` |
| `q` | string | Full-text search on title, client name, company, owner |

---

## Reconciliation Approach

### The Core Problem

The two sources share no common identifier. A meeting that appears in both systems must be matched purely on content similarity.

### Matching Algorithm

Each (CRM record, Calendar event) pair is scored. A pair must reach **50 points** to be considered a match.

| Signal | Points | Rationale |
|---|---|---|
| Same date | +40 | Hard anchor — if dates differ there is no match |
| Time within ±30 min | +30 | Accounts for timezone normalisation drift |
| Shared person (email ↔ client name) | +20 | Client's name appears in attendee email address |
| Keyword overlap in title/subject | +15 | "Portfolio Review" ↔ "Q1 Portfolio Review" |
| Normalised location match | +10 | Both collapse to "zoom", "microsoft teams", etc. |

After scoring, matches are assigned greedily (highest score first, each record used at most once). Records with no match become `crm_only` or `calendar_only` entries in the unified list.

### Conflict Detection

When a pair is matched, the following fields are compared for conflicts and surfaced in the UI:

- **meeting_type vs location**: CRM says "In-Person" but calendar has a Zoom link, or vice versa
- **Time skew**: times both present but differ by >30 minutes
- **Status mismatch**: CRM marks cancelled but the calendar event is still confirmed

### Intra-Source Duplicate Detection

Calendar records on the same date, within 60 minutes of each other, with shared attendees or keyword overlap are flagged as probable duplicates. The detected case in this dataset: `CAL-A5` ("Investor Update - Pinnacle") and `CAL-A6` ("Pinnacle Group - Q1 Update") on 2025-03-17 — two entries for the same Pinnacle meeting created at different times, with different attendee lists. These are flagged in the sidebar warning panel rather than auto-merged, since the discrepancy (Sandra Mills attending one but not the other) could be intentional.

---

## Key Decisions & Trade-offs

### Why greedy matching instead of the Hungarian algorithm?

At this data scale (20 CRM × 22 Calendar records), a full optimal assignment is unnecessary. Greedy (highest score first) produces correct results and is trivially readable. For hundreds of thousands of records, a proper bipartite solver would be warranted.

### Why FastAPI over Django?

The service is stateless (reads two JSON files, reconciles on startup, caches in memory). Django's ORM and admin infrastructure would be dead weight here. FastAPI's automatic OpenAPI docs at `/docs` are a free win for reviewers.

### Caching strategy

`reconcile()` is wrapped with `@lru_cache`. It runs once on first request and the result is reused for all subsequent calls. To refresh (e.g. after modifying the data files), restart the server. A production version would replace this with a scheduled job writing to a database.

### Data normalisation decisions

| Issue | How handled |
|---|---|
| Malformed date `"03-15/2025"` (CRM-1008) | Parsed by trying multiple format strings |
| Missing `meeting_time` (CRM-1007) | Treated as unknown; no time score awarded, record still eligible to match on other signals |
| Timezone suffix `Z` on Crestview event (CAL-A4) | Stripped before date parsing; time extracted correctly |
| Malformed email `raj.patel[at]atlasvc.com` (CAL-A16) | Excluded from attendee list (no `@` present) — does not affect matching since client name still matches |
| Empty attendee list (CAL-A11) | Matched on date + title keywords only |
| CRM-1009 cancelled + rescheduled note | Status "Cancelled" is preserved in the unified record; the note text is retained |

### What I would do with more time

- **Persist to a database** (SQLite or Postgres) so the reconciliation result survives restarts and can be queried with SQL
- **Confidence scores in the UI** — show why two records were matched (which signals fired, what score they achieved)
- **Manual override** — let a user confirm or reject a match, and store that decision so it survives re-reconciliation
- **Webhook / polling** to re-ingest when source data changes rather than requiring a server restart
- **Tests** — unit tests for each scoring signal, integration tests for the API endpoints, and snapshot tests for known tricky cases (the malformed date, the duplicate Pinnacle entries, the Crestview timezone)
- **Pagination** on the meetings list endpoint

---

## Reconciliation Results Summary

From the provided data files:

| Metric | Count |
|---|---|
| Total unified meetings | 25 |
| Matched (both sources) | 17 |
| CRM only | 3 |
| Calendar only | 5 |
| Meetings with conflicts | 4 |
| Intra-source duplicates flagged | 1 pair |

Notable findings:
- **CRM-1002 vs CAL-A2** (Summit Advisors): CRM records "In-Person / NYC Office" but the calendar location is a Zoom link — flagged as a meeting-type conflict
- **CRM-1016 vs CAL-A17** (Redwood Institutional / ESG): CRM time is 13:00, calendar is 15:00 — two-hour discrepancy flagged
- **CRM-1009** (Board Prep): cancelled in CRM with a reschedule note, but the corresponding calendar event (CAL-A10) is still confirmed — status conflict surfaced
- **CAL-A5 / CAL-A6** (Pinnacle): intra-calendar duplicate, flagged in sidebar warning

---

## Time Spent

~3.5 hours:
- 30 min: reading the data, planning the matching strategy, sketching edge cases
- 1.5 hrs: `reconciler.py` — normalisation, scoring, conflict detection, duplicate flagging
- 45 min: FastAPI backend, endpoints, filtering
- 45 min: React frontend — layout, components, filter wiring

---

## AI Collaboration Notes

Claude (claude-sonnet-4-6) was used throughout:

**Planning / brainstorming:**
- Talked through matching strategies (exact key lookup vs. scored similarity) and why scored similarity was the right choice given no shared ID
- Explored edge cases in the data: what to do with missing times, malformed dates, the cancelled+rescheduled CRM note, the intra-source Pinnacle duplicate

**Code generation:**
- First drafts of `reconciler.py`, `main.py`, and all React components were AI-generated, then reviewed and adjusted
- The scoring threshold (50 pts) and point values were tuned by running the reconciler against the data and inspecting which pairs were correctly matched vs missed

**Documentation:**
- This README was drafted collaboratively and reflects actual decisions made during development, not post-hoc justification

The reconciliation logic, edge case handling, and UI decisions were all reasoned through explicitly — AI accelerated the writing, not the thinking.
