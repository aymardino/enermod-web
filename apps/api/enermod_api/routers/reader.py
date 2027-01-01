"""Curation assistant: launch a round, settle the screening, drop a PDF, follow the reading, settle
the doubts, publish or refuse."""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session as DBSession

from enermod_api import models, schemas
from enermod_api.config import get_settings
from enermod_api.db import get_db
from enermod_api.deps import RequireRole
from enermod_api.services import discovery, openalex, reader, rounds
from enermod_api.services.data import get_corpus

curator = RequireRole("curator")
router = APIRouter(prefix="/admin/reader", tags=["admin"], dependencies=[Depends(curator)])


def _summary(r: models.Reading) -> dict:
    final = reader.final_values(r) if r.checks else {}
    return {"eligible": final.get("eligible", ""), "exclusion_reason": final.get("exclusion_reason", "") if final.get("eligible") == "no" else "",
            "found": r.candidate_id is not None, "id": r.id, "status": r.status, "step": r.step, "error": r.error, "error_detail": r.error_detail, "filename": r.filename,
            "title": r.title or r.filename, "pages": r.pages, "study_id": r.study_id, "created_study_id": r.created_study_id,
            "doubts": len(reader.open_doubts(r)) if r.status == "ready" and not r.study_id else 0, "model": r.model,
            "cost_usd": r.cost_usd, "estimate_usd": round(reader.estimate(r.pages), 2), "created_at": r.created_at,
            "finished_at": r.finished_at, "decided_at": r.decided_at}


def _detail(db: DBSession, r: models.Reading) -> dict:
    corpus = get_corpus(db)
    out = _summary(r)
    has_pdf = db.scalar(select(models.Reading.id).where(models.Reading.id == r.id, models.Reading.pdf.is_not(None))) is not None
    out |= {"has_pdf": has_pdf, "rows": [], "blockers": None}
    if not r.checks:
        return out
    final, names, doubts = reader.final_values(r), reader.applying(r), set(reader.open_doubts(r))
    against = reader.compare(r, corpus)
    for f in reader.form():
        c = r.checks.get(f["name"])
        if c is None:
            continue
        decided = (r.decisions or {}).get(f["name"])
        out["rows"].append({
            "name": f["name"], "kind": f["kind"], "options": f["options"], "applies": f["name"] in names,
            "value": final.get(f["name"], ""), "read": r.first["values"].get(f["name"], ""), "other": c["other"],
            "quote": c["quote"], "page": c["page"], "other_quote": c.get("other_quote", ""), "other_page": c.get("other_page"),
            "status": c["status"], "doubt": f["name"] in doubts, "decided": bool(decided),
            **({"inventory": against[f["name"]]["inventory"], "result": against[f["name"]]["result"]} if f["name"] in against else {})})
    if r.status == "ready" and not r.study_id:
        out["blockers"] = reader.blockers(r, corpus)
    return out


def _get(db: DBSession, rid: str) -> models.Reading:
    r = db.get(models.Reading, rid)
    if r is None:
        raise HTTPException(404, "Not found")
    return r


def _record(c: models.Candidate) -> dict:
    pdf = next((u for u in [*(c.pdf_urls or []), c.oa_url] if u and not u.startswith(openalex.CONTENT)), "")
    return {"id": c.id, "title": c.title, "authors": c.authors, "year": c.year, "venue": c.venue, "type": c.work_type,
            "url": f"https://doi.org/{c.doi}" if c.doi else c.url or c.oa_url, "pdf_url": pdf, "abstract": c.abstract[:3000], "verdict": c.verdict, "reason": c.reason,
            "reviews": c.reviews or [], "pdf_state": c.pdf_state}


def _round(db: DBSession, r: models.Round) -> dict:
    return {"id": r.id, "status": r.status, "step": r.step, "weekly": r.weekly, "since": r.since, "max_studies": r.max_studies,
            "budget_usd": r.budget_usd, "limited": r.limited, "stop": r.stop, "error": r.error, "error_detail": r.error_detail,
            "screening_usd": r.cost_usd, "cost_usd": round(r.cost_usd + float(db.scalar(select(func.sum(models.Reading.cost_usd))
                                                                                      .where(models.Reading.round_id == r.id)) or 0), 2),
            "control": r.control and {**r.control, "undone": rounds.undone(r.control)}, "created_at": r.created_at, "finished_at": r.finished_at, "flow": rounds.flow(db, r)}


@router.get("/waiting")
def waiting(db: DBSession = Depends(get_db)):
    """The number beside the assistant's name in the curation menu."""
    return {"n": rounds.to_see(db)}


@router.get("")
def overview(db: DBSession = Depends(get_db)):
    rounds.settle(db)
    st = get_settings()
    open_records = db.scalars(select(models.Candidate).where(models.Candidate.status == "new", models.Candidate.verdict.in_(("maybe", "conflict", "exclude")))
                              .order_by(models.Candidate.relevance.desc().nulls_last(), models.Candidate.id)).all()
    old = db.scalar(select(func.count()).select_from(models.Candidate).where(models.Candidate.status == "new", models.Candidate.round_id.is_(None)))
    rows = db.scalars(select(models.Reading).order_by(models.Reading.created_at.desc()).limit(200)).all()
    return {"available": reader.available(), "model": st.reader_model, "max_mb": st.reader_max_mb,
            "spent_usd": round(reader.spent_this_month(db), 2), "monthly_usd": st.reader_monthly_usd, "study_usd": st.reader_max_usd,
            "readings": [_summary(r) for r in rows], "test": reader.test_report(db, get_corpus(db)),
            "search_ready": bool(st.openalex_api_key), "since": rounds.default_since(db), "backlog": old or 0, "backlog_usd": round(rounds.sift_estimate(old or 0), 1), "reasons": list(reader.REASONS),
            "weekly": rounds.weekly(db), "next_weekly": rounds.next_weekly(db),
            "rounds": [_round(db, r) for r in db.scalars(select(models.Round).order_by(models.Round.created_at.desc()).limit(8)).all()],
            "unsettled": [_record(c) for c in open_records if c.verdict != "exclude"],
            "excluded": [_record(c) for c in open_records if c.verdict == "exclude"],
            "awaited": [_record(c) for c in rounds.awaited(db)]}


# ── Rounds ───────────────────────────────────────────────────────────────────────
@router.post("/rounds", status_code=201)
def launch(body: schemas.RoundIn, db: DBSession = Depends(get_db), user: models.User = Depends(curator)):
    """Refusals: no_key, no_search, busy."""
    if not reader.available():
        raise HTTPException(503, "no_key")
    if not get_settings().openalex_api_key:
        raise HTTPException(503, "no_search")
    try:
        r = rounds.launch(db, user.id, since=body.since, max_studies=body.max_studies, budget_usd=body.budget_usd, backlog=body.backlog)
    except ValueError as e:
        raise HTTPException(409, str(e))
    return _round(db, r)


def _get_round(db: DBSession, rid: str) -> models.Round:
    r = db.get(models.Round, rid)
    if r is None:
        raise HTTPException(404, "Not found")
    return r


@router.post("/rounds/{rid}/stop")
def stop(rid: str, db: DBSession = Depends(get_db)):
    r = _get_round(db, rid)
    try:
        rounds.stop(db, r)
    except ValueError as e:
        raise HTTPException(409, str(e))
    return _round(db, r)


@router.get("/rounds/{rid}/prisma.svg")
def prisma_diagram(rid: str, lang: str = "en", db: DBSession = Depends(get_db)):
    return Response(rounds.diagram(db, _get_round(db, rid), lang), media_type="image/svg+xml",
                    headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"})


@router.put("/weekly")
def set_weekly(body: schemas.WeeklyIn, db: DBSession = Depends(get_db)):
    discovery.set_setting(db, rounds.SETTING, body.model_dump())
    return {"weekly": rounds.weekly(db), "next_weekly": rounds.next_weekly(db)}


@router.post("/records/exclusions")
def confirm_exclusions(db: DBSession = Depends(get_db)):
    return {"confirmed": rounds.confirm_exclusions(db)}


@router.post("/records/retry")
def retry_downloads(db: DBSession = Depends(get_db)):
    if not reader.available():
        raise HTTPException(503, "no_key")
    return {"trying": rounds.retry(db)}


@router.post("/records/{cid}")
def judge(cid: int, body: schemas.RecordDecision, db: DBSession = Depends(get_db)):
    c = db.get(models.Candidate, cid)
    if c is None:
        raise HTTPException(404, "Not found")
    try:
        if body.decision == "give_up":
            rounds.give_up(db, c)
        else:
            rounds.judge(db, c, body.decision, body.reason)
    except ValueError as e:
        raise HTTPException(422, str(e))
    db.refresh(c)
    return _record(c)


# ── Readings ─────────────────────────────────────────────────────────────────────


@router.post("/readings", status_code=201)
async def submit(file: UploadFile = File(...), db: DBSession = Depends(get_db), user: models.User = Depends(curator)):
    """The refusals are codes the page has a sentence for: no_key, too_big, not_pdf, protected, scan,
    over_study, over_month."""
    if not reader.available():
        raise HTTPException(503, "no_key")
    limit = get_settings().reader_max_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, "too_big")
    try:
        return _summary(rounds.drop(db, data, file.filename or "study.pdf", user.id))
    except reader.UnreadablePDF as e:
        raise HTTPException(422, e.code)
    except reader.OverBudget as e:
        raise HTTPException(409, f"over_{e.code}")


@router.get("/readings/{rid}")
def detail(rid: str, db: DBSession = Depends(get_db)):
    return _detail(db, _get(db, rid))


@router.get("/readings/{rid}/pdf")
def pdf(rid: str, db: DBSession = Depends(get_db)):
    data = _get(db, rid).pdf
    if data is None:
        raise HTTPException(404, "The file is no longer kept")
    return Response(data, media_type="application/pdf", headers={"Content-Disposition": 'inline; filename="study.pdf"',
                                                                 "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"})


@router.patch("/readings/{rid}")
def settle(rid: str, body: schemas.ReadingEdit, db: DBSession = Depends(get_db)):
    r = _get(db, rid)
    try:
        reader.decide(db, r, body.values)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return _detail(db, r)


@router.post("/readings/{rid}/retry")
def retry(rid: str, db: DBSession = Depends(get_db)):
    if not reader.available():
        raise HTTPException(503, "no_key")
    try:
        return _summary(reader.retry(db, _get(db, rid)))
    except reader.OverBudget as e:
        raise HTTPException(409, f"over_{e.code}")
    except ValueError as e:
        raise HTTPException(422, str(e))


@router.post("/readings/{rid}/approve")
def approve(rid: str, body: schemas.ReviewIn, db: DBSession = Depends(get_db), user: models.User = Depends(curator)):
    r = _get(db, rid)
    try:
        reader.approve(db, r, user, body.note)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return _detail(db, r)


@router.post("/readings/{rid}/close")
def close(rid: str, body: schemas.CloseIn | None = None, db: DBSession = Depends(get_db), user: models.User = Depends(curator)):
    r = _get(db, rid)
    try:
        reader.close(db, r, user, body.reason if body else "")
    except ValueError as e:
        raise HTTPException(422, str(e))
    return _detail(db, r)
