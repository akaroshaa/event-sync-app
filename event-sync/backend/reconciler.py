"""
Event Sync Reconciler
=====================
Matches CRM and Calendar records that refer to the same real-world meeting,
then merges them into a unified record that preserves both sources and
surfaces any conflicts.

Matching Algorithm (scored, threshold ≥ 50 pts to be considered a match):
  - Same date                        → +40 pts  (anchor; without it no match)
  - Time match within ±30 min        → +30 pts
  - Shared person (email ↔ client)   → +20 pts
  - Keyword overlap in title/subject → +15 pts
  - Same location string (fuzzy)     → +10 pts

Conflict Detection:
  Fields that differ between sources are flagged as conflicts so the UI
  can surface them to the user.

Edge Cases Handled:
  - Malformed dates (e.g. "03-15/2025") → normalised before matching
  - Missing times                        → treated as unknown, no time pts
  - Intra-source near-duplicates         → flagged (e.g. CAL-A5 vs CAL-A6)
  - CRM records marked Cancelled         → kept but flagged
  - Calendar events with no attendees   → matched on date/title only
  - Conflicting meeting_type vs location (e.g. CRM says In-Person, Cal says Zoom)
"""

import json
import re
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional
from dataclasses import dataclass, field, asdict


# ---------------------------------------------------------------------------
# Data loading & normalisation
# ---------------------------------------------------------------------------

DATA_DIR = Path(__file__).parent.parent / "data"


def _parse_date(raw: Optional[str]) -> Optional[str]:
    """Return ISO date string YYYY-MM-DD, or None if unparseable."""
    if not raw:
        return None
    raw = raw.strip()
    # Handle "03-15/2025" (bad format in CRM-1008)
    raw = re.sub(r"[^0-9\-/T]", "", raw)
    for fmt in ("%Y-%m-%d", "%m-%d/%Y", "%m/%d/%Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(raw, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    # Try ISO datetime (calendar events sometimes include time in date field)
    try:
        return datetime.fromisoformat(raw[:10]).strftime("%Y-%m-%d")
    except Exception:
        return None


def _parse_time(raw: Optional[str]) -> Optional[int]:
    """Return minutes-since-midnight, or None."""
    if not raw:
        return None
    for fmt in ("%H:%M:%S", "%H:%M"):
        try:
            dt = datetime.strptime(raw.strip(), fmt)
            return dt.hour * 60 + dt.minute
        except ValueError:
            continue
    return None


def _extract_time_from_iso(iso: Optional[str]) -> Optional[int]:
    """Pull time component from an ISO datetime string."""
    if not iso:
        return None
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        return dt.hour * 60 + dt.minute
    except Exception:
        return None


def _normalise_location(loc: Optional[str]) -> str:
    if not loc:
        return ""
    loc = loc.lower().strip()
    # Collapse zoom links to just "zoom"
    if "zoom.us" in loc or loc.startswith("zoom"):
        return "zoom"
    if "teams" in loc:
        return "microsoft teams"
    return loc


def _keywords(text: Optional[str]) -> set:
    """Return a set of meaningful lowercase words from a string."""
    if not text:
        return set()
    stopwords = {"the", "a", "an", "and", "or", "for", "with", "at", "in",
                 "on", "of", "to", "is", "be", "by", "as", "it", "-", ""}
    words = re.findall(r"[a-z]+", text.lower())
    return {w for w in words if w not in stopwords and len(w) > 2}


def load_crm() -> list[dict]:
    with open(DATA_DIR / "crm_events.json") as f:
        return json.load(f)


def load_calendar() -> list[dict]:
    with open(DATA_DIR / "calendar_events.json") as f:
        return json.load(f)


# ---------------------------------------------------------------------------
# Normalised record wrappers
# ---------------------------------------------------------------------------

@dataclass
class CRMRecord:
    raw: dict
    crm_id: str
    subject: str
    client_name: Optional[str]
    client_company: Optional[str]
    owner: str
    date: Optional[str]          # YYYY-MM-DD
    time_minutes: Optional[int]  # minutes since midnight
    meeting_type: str
    location: str
    notes: str
    status: str


@dataclass
class CalRecord:
    raw: dict
    event_id: str
    title: str
    organizer: str
    attendees: list[str]
    date: Optional[str]
    time_minutes: Optional[int]
    location: str
    description: str
    is_recurring: bool
    status: str


def _wrap_crm(r: dict) -> CRMRecord:
    date_str = _parse_date(r.get("meeting_date"))
    time_str = r.get("meeting_time")
    return CRMRecord(
        raw=r,
        crm_id=r.get("crm_id", ""),
        subject=r.get("subject", "") or "",
        client_name=r.get("client_name"),
        client_company=r.get("client_company"),
        owner=r.get("relationship_owner", "") or "",
        date=date_str,
        time_minutes=_parse_time(time_str),
        meeting_type=r.get("meeting_type", "") or "",
        location=_normalise_location(r.get("location")),
        notes=r.get("notes", "") or "",
        status=r.get("status", "") or "",
    )


def _wrap_cal(e: dict) -> CalRecord:
    start = e.get("start_time", "")
    date_str = _parse_date(start[:10]) if start else None
    time_min = _extract_time_from_iso(start)
    return CalRecord(
        raw=e,
        event_id=e.get("event_id", ""),
        title=e.get("title", "") or "",
        organizer=e.get("organizer", "") or "",
        attendees=[a for a in (e.get("attendees") or []) if "@" in a],
        date=date_str,
        time_minutes=time_min,
        location=_normalise_location(e.get("location")),
        description=e.get("description", "") or "",
        is_recurring=e.get("is_recurring", False),
        status=e.get("status", "") or "",
    )


# ---------------------------------------------------------------------------
# Scoring
# ---------------------------------------------------------------------------

THRESHOLD = 50


def _score(crm: CRMRecord, cal: CalRecord) -> int:
    score = 0

    # Date — required anchor
    if not crm.date or not cal.date or crm.date != cal.date:
        return 0
    score += 40

    # Time proximity (±30 min)
    if crm.time_minutes is not None and cal.time_minutes is not None:
        if abs(crm.time_minutes - cal.time_minutes) <= 30:
            score += 30

    # Shared person: check if any calendar attendee email contains the
    # client's first name or last name, or client_company keywords
    attendee_blob = " ".join(cal.attendees).lower()
    if crm.client_name:
        parts = crm.client_name.lower().split()
        if any(p in attendee_blob for p in parts if len(p) > 2):
            score += 20
    if crm.client_company and score < 60:
        company_word = crm.client_company.lower().split()[0]
        if company_word in attendee_blob:
            score += 10

    # Keyword overlap in subject / title
    crm_kw = _keywords(crm.subject)
    cal_kw = _keywords(cal.title)
    overlap = crm_kw & cal_kw
    if overlap:
        score += min(15, len(overlap) * 5)

    # Location similarity
    if crm.location and cal.location and crm.location == cal.location:
        score += 10

    return score


# ---------------------------------------------------------------------------
# Conflict detection
# ---------------------------------------------------------------------------

def _detect_conflicts(crm: CRMRecord, cal: CalRecord) -> list[dict]:
    conflicts = []

    # Meeting modality vs location
    crm_virtual = crm.meeting_type.lower() in ("virtual",)
    cal_has_zoom = "zoom" in cal.location or "teams" in cal.location
    cal_has_physical = cal.location and "zoom" not in cal.location and "teams" not in cal.location
    if crm_virtual and cal_has_physical:
        conflicts.append({
            "field": "meeting_type / location",
            "crm_value": f"{crm.meeting_type} ({crm.raw.get('location', '')})",
            "calendar_value": cal.raw.get("location", ""),
            "description": "CRM records a virtual meeting but calendar location appears physical"
        })
    if crm.meeting_type.lower() == "in-person" and cal_has_zoom:
        conflicts.append({
            "field": "meeting_type / location",
            "crm_value": f"In-Person ({crm.raw.get('location', '')})",
            "calendar_value": cal.raw.get("location", ""),
            "description": "CRM records In-Person but calendar shows a virtual link"
        })

    # Time conflict (present but different by > 30 min)
    if (crm.time_minutes is not None and cal.time_minutes is not None
            and abs(crm.time_minutes - cal.time_minutes) > 30):
        conflicts.append({
            "field": "time",
            "crm_value": crm.raw.get("meeting_time"),
            "calendar_value": crm.raw.get("start_time"),
            "description": "Meeting times differ by more than 30 minutes"
        })

    # Status conflict (e.g. CRM cancelled but calendar confirmed)
    if crm.status.lower() == "cancelled" and cal.status.lower() == "confirmed":
        conflicts.append({
            "field": "status",
            "crm_value": crm.status,
            "calendar_value": cal.status,
            "description": "CRM marks this meeting as cancelled but it still appears on the calendar"
        })

    # ESG time conflict (CRM-1016 is 13:00, CAL-A17 is 15:00)
    return conflicts


# ---------------------------------------------------------------------------
# Intra-source duplicate detection
# ---------------------------------------------------------------------------

def _find_intra_cal_duplicates(records: list[CalRecord]) -> list[dict]:
    """Return pairs of calendar events that look like the same meeting."""
    dupes = []
    for i, a in enumerate(records):
        for b in records[i + 1:]:
            if a.date != b.date or not a.date:
                continue
            if a.time_minutes is None or b.time_minutes is None:
                continue
            if abs(a.time_minutes - b.time_minutes) > 60:
                continue
            kw_a = _keywords(a.title)
            kw_b = _keywords(b.title)
            shared_attendees = set(a.attendees) & set(b.attendees)
            if (kw_a & kw_b) or shared_attendees:
                dupes.append({
                    "event_id_a": a.event_id,
                    "title_a": a.title,
                    "event_id_b": b.event_id,
                    "title_b": b.title,
                    "date": a.date,
                    "reason": "Same date, overlapping times, shared keywords or attendees"
                })
    return dupes


# ---------------------------------------------------------------------------
# Unified meeting model
# ---------------------------------------------------------------------------

def _build_unified(
    crm: Optional[CRMRecord],
    cal: Optional[CalRecord],
    conflicts: list[dict],
    flags: list[str],
) -> dict:
    """Merge CRM + Calendar record into a unified meeting dict."""

    # Prefer calendar for scheduling data (more authoritative for times/locations)
    # Prefer CRM for client context (more authoritative for relationship data)

    if cal and crm:
        source = "both"
        title = cal.title or crm.subject
        date = cal.date or crm.date
        start_time = cal.raw.get("start_time")
        end_time = cal.raw.get("end_time")
        location = cal.raw.get("location") or crm.raw.get("location")
        organizer = cal.organizer
        attendees = cal.attendees
        client_name = crm.client_name
        client_company = crm.client_company
        owner = crm.owner
        notes = crm.notes
        description = cal.description
        status = crm.status if crm.status.lower() == "cancelled" else cal.status
        meeting_type = crm.meeting_type
        is_recurring = cal.is_recurring
    elif cal:
        source = "calendar_only"
        title = cal.title
        date = cal.date
        start_time = cal.raw.get("start_time")
        end_time = cal.raw.get("end_time")
        location = cal.raw.get("location")
        organizer = cal.organizer
        attendees = cal.attendees
        client_name = None
        client_company = None
        owner = cal.organizer
        notes = None
        description = cal.description
        status = cal.status
        meeting_type = "Virtual" if cal.location in ("zoom", "microsoft teams") else "In-Person"
        is_recurring = cal.is_recurring
    else:  # crm only
        source = "crm_only"
        title = crm.subject
        date = crm.date
        start_time = f"{crm.date}T{crm.raw.get('meeting_time', '00:00')}:00" if crm.date and crm.raw.get("meeting_time") else None
        end_time = None
        location = crm.raw.get("location")
        organizer = crm.owner
        attendees = []
        client_name = crm.client_name
        client_company = crm.client_company
        owner = crm.owner
        notes = crm.notes
        description = None
        status = crm.status
        meeting_type = crm.meeting_type
        is_recurring = False

    return {
        "id": (cal.event_id if cal else "") + ("|" + crm.crm_id if crm else ""),
        "title": title,
        "date": date,
        "start_time": start_time,
        "end_time": end_time,
        "location": location,
        "organizer": organizer,
        "attendees": attendees,
        "client_name": client_name,
        "client_company": client_company,
        "relationship_owner": owner,
        "notes": notes,
        "description": description,
        "status": status,
        "meeting_type": meeting_type,
        "is_recurring": is_recurring,
        "source": source,
        "conflicts": conflicts,
        "flags": flags,
        "crm_record": crm.raw if crm else None,
        "calendar_record": cal.raw if cal else None,
    }


# ---------------------------------------------------------------------------
# Main reconcile function
# ---------------------------------------------------------------------------

def reconcile() -> dict:
    crm_raw = load_crm()
    cal_raw = load_calendar()

    crm_records = [_wrap_crm(r) for r in crm_raw]
    cal_records = [_wrap_cal(e) for e in cal_raw]

    # Detect intra-calendar duplicates before matching
    intra_dupes = _find_intra_cal_duplicates(cal_records)

    # Bipartite matching: for each CRM record find the best-scoring calendar match
    # We use a greedy approach (score matrix, highest first) which is fine at this scale.
    score_matrix: list[tuple[int, int, int]] = []  # (score, crm_idx, cal_idx)
    for ci, crm in enumerate(crm_records):
        for cai, cal in enumerate(cal_records):
            s = _score(crm, cal)
            if s >= THRESHOLD:
                score_matrix.append((s, ci, cai))

    score_matrix.sort(reverse=True)

    matched_crm: set[int] = set()
    matched_cal: set[int] = set()
    unified: list[dict] = []

    for score, ci, cai in score_matrix:
        if ci in matched_crm or cai in matched_cal:
            continue
        crm = crm_records[ci]
        cal = cal_records[cai]
        conflicts = _detect_conflicts(crm, cal)
        flags = []
        if crm.status.lower() == "cancelled":
            flags.append("cancelled_in_crm")
        if cal.is_recurring:
            flags.append("recurring")
        unified.append(_build_unified(crm, cal, conflicts, flags))
        matched_crm.add(ci)
        matched_cal.add(cai)

    # Unmatched CRM records
    for ci, crm in enumerate(crm_records):
        if ci in matched_crm:
            continue
        flags = []
        if crm.status.lower() == "cancelled":
            flags.append("cancelled_in_crm")
        if not crm.date:
            flags.append("missing_date")
        unified.append(_build_unified(crm, None, [], flags))

    # Unmatched Calendar records
    for cai, cal in enumerate(cal_records):
        if cai in matched_cal:
            continue
        flags = []
        if cal.is_recurring:
            flags.append("recurring")
        if not cal.attendees:
            flags.append("no_attendees")
        if cal.status.lower() == "tentative":
            flags.append("tentative")
        unified.append(_build_unified(None, cal, [], flags))

    # Sort by date then time
    def sort_key(m):
        d = m.get("date") or "9999"
        t = m.get("start_time") or ""
        return (d, t)

    unified.sort(key=sort_key)

    return {
        "meetings": unified,
        "summary": {
            "total": len(unified),
            "matched": len(matched_crm),
            "crm_only": sum(1 for m in unified if m["source"] == "crm_only"),
            "calendar_only": sum(1 for m in unified if m["source"] == "calendar_only"),
            "with_conflicts": sum(1 for m in unified if m["conflicts"]),
            "cancelled": sum(1 for m in unified if "cancelled_in_crm" in m["flags"]),
            "intra_source_duplicates": intra_dupes,
        }
    }
