"""EnerMod Africa Hub API application."""
from __future__ import annotations

import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from enermod_api import __version__
from enermod_api.config import get_settings
from enermod_api.db import create_all
from enermod_api.routers import admin, auth, chat, contributions, events, public, reader, recommend
from enermod_api.seed import fix_origin_codes, seed_if_empty, tidy_studies
from enermod_api.services import screening
from enermod_api.services.corrections import apply_corrections, apply_pool_fixes, sync_corrected_dois

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_all()           # idempotent, adds missing columns; migrations can take over once the schema stabilises
    seed_if_empty()        # loads data/enermod.db the first time an empty database is used
    try:
        from enermod_api.db import session_factory
        with session_factory()() as db:
            fix_origin_codes(db)
            try:
                apply_corrections(db)    # December 2026 content corrections, once (services/corrections.py)
            except Exception:            # noqa: BLE001  nothing half-written: roll back, keep the other maintenance
                db.rollback()
                logging.getLogger("enermod").exception("content corrections failed, nothing written")
            try:
                sync_corrected_dois(db)  # doi of the studies whose link the corrections changed
                apply_pool_fixes(db)     # name of a power pool in the reference table
            except Exception:            # noqa: BLE001
                db.rollback()
                logging.getLogger("enermod").exception("follow-up corrections failed")
            tidy_studies(db)         # one spelling per value (case, link prefixes, stray line breaks)
            screening.backfill(db)   # scores the candidates found before the screening aid existed
    except Exception:                # noqa: BLE001
        logging.getLogger("enermod").exception("start-up maintenance failed")
    if get_settings().embedded_worker:   # one service instead of API + worker (render.yaml)
        from enermod_api.services.jobs import run_embedded_worker
        threading.Thread(target=run_embedded_worker, name="enermod-worker", daemon=True).start()
    yield


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(title="EnerMod Africa Hub API", version=__version__, lifespan=lifespan,
                  docs_url="/docs" if s.debug else None, redoc_url=None, openapi_url="/openapi.json" if s.debug else None)
    app.add_middleware(CORSMiddleware, allow_origins=s.cors_origins, allow_credentials=True, allow_methods=["*"],
                       allow_headers=["*"])
    for r in (public.router, recommend.router, chat.router, contributions.router, events.router, auth.router, admin.router,
              reader.router):
        app.include_router(r)

    @app.get("/health")
    def health():
        return {"ok": True, "version": __version__}

    return app


app = create_app()
