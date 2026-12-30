"""Curation assistant: drop a PDF, follow the reading, settle the doubts, publish or refuse."""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session as DBSession

from enermod_api import models, schemas
from enermod_api.config import get_settings
from enermod_api.db import get_db
from enermod_api.deps import RequireRole
from enermod_api.services import reader
from enermod_api.services.data import get_corpus

curator = RequireRole("curator")
router = APIRouter(prefix="/admin/reader", tags=["admin"], dependencies=[Depends(curator)])


def _summary(r: models.Reading) -> dict:
    return {"id": r.id, "status": r.status, "step": r.step, "error": r.error, "error_detail": r.error_detail, "filename": r.filename,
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


@router.get("")
def overview(db: DBSession = Depends(get_db)):
    reader.settle_interrupted(db)
    st = get_settings()
    rows = db.scalars(select(models.Reading).order_by(models.Reading.created_at.desc()).limit(200)).all()
    return {"available": reader.available(), "model": st.reader_model, "max_mb": st.reader_max_mb,
            "spent_usd": round(reader.spent_this_month(db), 2), "monthly_usd": st.reader_monthly_usd, "study_usd": st.reader_max_usd,
            "readings": [_summary(r) for r in rows], "test": reader.test_report(db, get_corpus(db))}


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
        return _summary(reader.submit(db, data, file.filename or "study.pdf", user.id))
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
def close(rid: str, db: DBSession = Depends(get_db), user: models.User = Depends(curator)):
    r = _get(db, rid)
    try:
        reader.close(db, r, user)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return _detail(db, r)
