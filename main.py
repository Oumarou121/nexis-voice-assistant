"""Local web/API control for the Nexis LiveKit voice assistant demo."""

from __future__ import annotations

import asyncio
import os
import re
from contextlib import asynccontextmanager
from datetime import timedelta
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from livekit import api

from agent_runner import run_agent

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")
ROOM_NAME = os.getenv("LIVEKIT_ROOM", "demo-room")
IDENTITY_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")

agent_task: asyncio.Task[None] | None = None
agent_stop: asyncio.Event | None = None
agent_state = "stopped"
agent_error: str | None = None


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    if agent_stop is not None:
        agent_stop.set()
    if agent_task is not None and not agent_task.done():
        try:
            await asyncio.wait_for(agent_task, timeout=10)
        except (TimeoutError, asyncio.CancelledError):
            agent_task.cancel()


app = FastAPI(title="Nexis Voice Assistant", version="2.0.0", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")


def credentials() -> tuple[str, str, str]:
    url = os.getenv("LIVEKIT_URL", "").strip()
    key = os.getenv("LIVEKIT_API_KEY", "").strip()
    secret = os.getenv("LIVEKIT_API_SECRET", "").strip()
    if not (url and key and secret):
        raise HTTPException(
            status_code=503,
            detail="Configure LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET in .env.",
        )
    return url, key, secret


def create_token(identity: str) -> str:
    _url, key, secret = credentials()
    token = api.AccessToken(key, secret)
    token.identity = identity
    token.name = identity
    token.ttl = timedelta(minutes=15)
    token.grants = api.VideoGrants(
        room_join=True,
        room=ROOM_NAME,
        can_publish=True,
        can_subscribe=True,
    )
    return token.to_jwt()


@app.get("/", include_in_schema=False)
def home() -> FileResponse:
    return FileResponse(ROOT / "index.html")


@app.get("/script.js", include_in_schema=False)
def javascript() -> FileResponse:
    return FileResponse(ROOT / "script.js", media_type="text/javascript")


@app.get("/styles.css", include_in_schema=False)
def styles() -> FileResponse:
    return FileResponse(ROOT / "styles.css", media_type="text/css")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "Nexis Voice Assistant"}


@app.get("/token")
def generate_token(identity: str = Query(default="browser-user", min_length=1, max_length=64)) -> dict[str, str]:
    if not IDENTITY_PATTERN.fullmatch(identity):
        raise HTTPException(status_code=422, detail="Identity may contain letters, digits, dot, underscore, and hyphen.")
    url, _key, _secret = credentials()
    return {"url": url, "token": create_token(identity), "room": ROOM_NAME}


async def run_managed_agent(stop_event: asyncio.Event) -> None:
    global agent_state, agent_error
    try:
        url, _key, _secret = credentials()
        token = create_token("nexis-voice-agent")
        agent_state = "starting"
        await run_agent(url, token, stop_event, on_started=lambda: _set_state("running"))
        agent_state = "stopped"
        agent_error = None
    except asyncio.CancelledError:
        agent_state = "stopped"
        raise
    except Exception as exc:
        agent_state = "failed"
        agent_error = str(exc)
        raise


def _set_state(state: str) -> None:
    global agent_state
    agent_state = state


@app.post("/start_agent")
async def start_agent() -> dict[str, str]:
    global agent_task, agent_stop, agent_state, agent_error
    if agent_task is not None and not agent_task.done():
        return {"message": "Agent is already running", "state": agent_state}
    credentials()
    if not os.getenv("OPENAI_API_KEY"):
        raise HTTPException(status_code=503, detail="Configure OPENAI_API_KEY in .env to enable speech and language models.")
    agent_stop = asyncio.Event()
    agent_error = None
    agent_task = asyncio.create_task(run_managed_agent(agent_stop), name="livekit-voice-agent")
    agent_state = "starting"
    return {"message": "Agent startup requested", "state": agent_state}


@app.post("/stop_agent")
async def stop_agent() -> dict[str, str]:
    global agent_task, agent_stop, agent_state
    if agent_task is None or agent_task.done():
        agent_state = "stopped"
        return {"message": "Agent is already stopped", "state": agent_state}
    agent_state = "stopping"
    assert agent_stop is not None
    agent_stop.set()
    try:
        await asyncio.wait_for(agent_task, timeout=15)
    except TimeoutError:
        agent_task.cancel()
        raise HTTPException(status_code=504, detail="Agent did not stop within 15 seconds.")
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Agent stopped with an error: {exc}") from exc
    finally:
        if agent_task.done():
            agent_task = None
            agent_stop = None
    agent_state = "stopped"
    return {"message": "Agent stopped", "state": agent_state}


@app.get("/status")
def status() -> dict[str, Any]:
    if agent_task is not None and agent_task.done() and agent_state not in {"failed", "stopped"}:
        agent_state_local = "failed" if agent_task.exception() else "stopped"
    else:
        agent_state_local = agent_state
    return {
        "state": agent_state_local,
        "agent_running": agent_state_local in {"starting", "running", "stopping"},
        "error": agent_error,
        "room": ROOM_NAME,
    }