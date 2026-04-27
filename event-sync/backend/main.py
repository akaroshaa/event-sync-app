"""
Event Sync Service — FastAPI Backend
"""

from fastapi import FastAPI, Query, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from functools import lru_cache
from reconciler import reconcile

app = FastAPI(title="Event Sync Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@lru_cache(maxsize=1)
def _get_data():
    """Cache reconciled data (reload server to refresh)."""
    return reconcile()


@app.get("/api/meetings")
def get_meetings(
    source: str = Query(None, description="Filter: 'both', 'crm_only', 'calendar_only'"),
    owner: str = Query(None, description="Filter by relationship owner (partial match)"),
    has_conflicts: bool = Query(None, description="Filter to only meetings with conflicts"),
    status: str = Query(None, description="Filter by status"),
    q: str = Query(None, description="Search title, client, company"),
):
    data = _get_data()
    meetings = data["meetings"]

    if source:
        meetings = [m for m in meetings if m["source"] == source]
    if owner:
        meetings = [m for m in meetings if owner.lower() in (m.get("relationship_owner") or "").lower()]
    if has_conflicts is not None:
        meetings = [m for m in meetings if bool(m["conflicts"]) == has_conflicts]
    if status:
        meetings = [m for m in meetings if (m.get("status") or "").lower() == status.lower()]
    if q:
        ql = q.lower()
        meetings = [
            m for m in meetings
            if ql in (m.get("title") or "").lower()
            or ql in (m.get("client_name") or "").lower()
            or ql in (m.get("client_company") or "").lower()
            or ql in (m.get("relationship_owner") or "").lower()
        ]

    return {"meetings": meetings, "count": len(meetings)}


@app.get("/api/meetings/{meeting_id:path}")
def get_meeting(meeting_id: str):
    data = _get_data()
    for m in data["meetings"]:
        if m["id"] == meeting_id:
            return m
    raise HTTPException(status_code=404, detail="Meeting not found")


@app.get("/api/summary")
def get_summary():
    return _get_data()["summary"]


@app.get("/api/health")
def health():
    return {"status": "ok"}
