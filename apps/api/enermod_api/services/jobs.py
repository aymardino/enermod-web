"""Database-backed job queue: discovery runs, metrics refreshes, survey syncs, PDF readings, rounds of the
curation assistant. Jobs run in
the worker process, or in a thread of the API with EMBEDDED_WORKER=1; in development and tests
they run inline."""
from __future__ import annotations

import datetime as dt
import logging
import time
import traceback

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from enermod_api import models
from enermod_api.config import get_settings
from enermod_api.db import session_factory

log = logging.getLogger("enermod.jobs")


def enqueue(db: Session, kind: str, payload: dict | None = None, user_id: str | None = None) -> models.Job:
    job = models.Job(kind=kind, payload=payload or {}, user_id=user_id)
    db.add(job)
    db.commit()
    db.refresh(job)
    if get_settings().inline_jobs:
        run_job(job.id)
        db.refresh(job)
    return job


def _run_discovery(db: Session, job: models.Job) -> dict:
    from enermod_api.services.discovery import run_discovery
    p = job.payload or {}
    run = run_discovery(db, mode=p.get("mode", "since"), since=p.get("since"))
    return {"run_id": run.id, "status": run.status, "fetched": run.n_fetched, "new": run.n_new, "known": run.n_known,
            "error": run.error}


def _run_metrics(db: Session, job: models.Job) -> dict:
    from enermod_api.services.metrics import refresh_all
    return refresh_all(db)


def _run_survey(db: Session, job: models.Job) -> dict:
    from enermod_api.services import contributions
    from enermod_api.services.imports import fetch_survey_csv, parse_survey
    s = get_settings()
    url = (job.payload or {}).get("url") or s.survey_csv_url
    if not url:
        raise RuntimeError("No survey URL configured (SURVEY_CSV_URL)")
    data = fetch_survey_csv(url)
    payloads, mapping = parse_survey(data, "survey.csv", s.survey_field_map)
    created = skipped = 0
    seen = {c.payload.get("link_doi") or c.payload.get("full_title") for c in
            db.scalars(select(models.Contribution).where(models.Contribution.source == "survey")).all()}
    for p in payloads:
        key = p.get("link_doi") or p.get("full_title")
        if key in seen:
            skipped += 1
            continue
        try:
            contributions.create(db, "study", p, source="survey", submitter_name=p.get("submitter_name", ""),
                                 submitter_email=p.get("submitter_email", ""), submitter_org=p.get("submitter_org", ""),
                                 message="Imported from the validation survey")
            created += 1
            seen.add(key)
        except ValueError as e:
            skipped += 1
            log.info("survey row skipped: %s", e)
    return {"rows": len(payloads), "created": created, "skipped": skipped, "mapping": mapping}


def _run_reading(db: Session, job: models.Job) -> dict:
    from enermod_api.services import reader
    r = reader.run(db, (job.payload or {})["reading_id"])
    return {"reading_id": r.id, "status": r.status, "cost_usd": r.cost_usd}


def _run_round(db: Session, job: models.Job) -> dict:
    from enermod_api.services import rounds
    r = rounds.run(db, (job.payload or {})["round_id"])
    return {"round_id": r.id, "status": r.status, "cost_usd": r.cost_usd}


def _run_fetch(db: Session, job: models.Job) -> dict:
    """One article a curator kept: its PDF is looked for, then read."""
    from enermod_api.services import reader, rounds
    c = db.get(models.Candidate, (job.payload or {})["candidate_id"])
    try:
        found = c is not None and rounds.fetch(db, c)
    except reader.OverBudget:                       # the next round comes back to it, or it waits for its PDF as "costly"
        found = None
        if c.pdf_state == "trying":
            c.pdf_state = ""
            db.commit()
    except Exception:
        db.rollback()
        if c.pdf_state == "trying":
            c.pdf_state = "missing"
            db.commit()
        raise
    return {"found": bool(found), "state": c.pdf_state if c else ""}


RUNNERS = {"discovery": _run_discovery, "metrics": _run_metrics, "survey_sync": _run_survey, "reading": _run_reading,
           "round": _run_round, "fetch": _run_fetch}


def run_job(job_id: str) -> None:
    db: Session = session_factory()()
    try:
        job = db.get(models.Job, job_id)
        if not job or job.status not in ("queued", "running"):
            return
        job.status, job.started_at = "running", models.now()
        db.commit()
        try:
            result = RUNNERS[job.kind](db, job)
            job.status, job.result = "done", result
        except Exception as e:                      # noqa: BLE001
            db.rollback()
            job = db.get(models.Job, job_id)
            job.status, job.error = "failed", f"{type(e).__name__}: {e}"
            log.error("job %s failed\n%s", job_id, traceback.format_exc())
        job.finished_at = models.now()
        db.commit()
    finally:
        db.close()


def _due(db: Session, kind: str, interval_days: int) -> bool:
    last = db.scalar(select(models.Job).where(models.Job.kind == kind, models.Job.status.in_(("done", "running", "queued")))
                     .order_by(models.Job.created_at.desc()).limit(1))
    return last is None or (models.now() - last.created_at) > dt.timedelta(days=interval_days)


def schedule_periodic(db: Session) -> None:
    """Enqueue the periodic jobs the deployment opted into (DISCOVERY_AUTO, METRICS_AUTO)."""
    s = get_settings()
    from enermod_api.services import reader, rounds
    if s.discovery_auto and not rounds.weekly(db)["on"] and _due(db, "discovery", s.discovery_interval_days):
        db.add(models.Job(kind="discovery", payload={"mode": "since"}))
    if s.metrics_auto and _due(db, "metrics", s.metrics_interval_days):
        db.add(models.Job(kind="metrics"))
    if s.survey_csv_url and _due(db, "survey_sync", s.discovery_interval_days):
        db.add(models.Job(kind="survey_sync"))
    db.commit()
    rounds.schedule(db)
    reader.forget_old_pdfs(db)


def claim_next(db: Session) -> str | None:
    """Mark the oldest queued job as running and return its id. The conditional update makes the
    claim atomic, so two loops (a worker and an embedded one during a switch) never run the same job."""
    job_id = db.scalar(select(models.Job.id).where(models.Job.status == "queued").order_by(models.Job.created_at).limit(1))
    if job_id is None:
        return None
    claimed = db.execute(update(models.Job).where(models.Job.id == job_id, models.Job.status == "queued")
                         .values(status="running")).rowcount
    db.commit()
    return job_id if claimed == 1 else None


def worker_loop(poll_seconds: float = 10.0) -> None:
    """`python -m enermod_api.worker`: picks queued jobs one at a time and schedules the periodic ones."""
    log.info("worker started")
    last_schedule = 0.0
    while True:
        db: Session = session_factory()()
        try:
            if time.time() - last_schedule > 600:
                schedule_periodic(db)
                last_schedule = time.time()
            job_id = claim_next(db)
        finally:
            db.close()
        if job_id:
            run_job(job_id)
        else:
            time.sleep(poll_seconds)


def run_embedded_worker() -> None:
    """EMBEDDED_WORKER=1: the job loop in a daemon thread of the API, restarted if it ever fails
    (a separate worker process would be restarted by its host instead)."""
    while True:
        try:
            worker_loop()
        except Exception:
            log.exception("embedded worker stopped; restarting in 60 s")
            time.sleep(60)
