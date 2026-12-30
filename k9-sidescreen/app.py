"""Standalone, read-only K9 telemetry display."""

import asyncio
import json
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import nats
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parents[1]
STATIC_DIR = Path(__file__).resolve().parent / "static"
PROFILE_PATH = Path(os.getenv("K9_SIDESCREEN_PROFILE", str(ROOT / "configs" / "profiles" / "k9.json")))
DISPLAY_CONFIG_PATH = Path(os.getenv("K9_SIDESCREEN_CONFIG", str(Path(__file__).resolve().parent / "display_config.json")))
NATS_URL = os.getenv("NATS_URL", "nats://localhost:4222")


def load_display_config() -> dict[str, float]:
    config = json.loads(DISPLAY_CONFIG_PATH.read_text(encoding="utf-8"))
    sides = ("top", "right", "bottom", "left")
    margins = {f"margin_{side}_percent": config.get(f"margin_{side}_percent", 0) for side in sides}
    for key, value in margins.items():
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 <= value <= 45:
            raise ValueError(f"{DISPLAY_CONFIG_PATH}: {key} must be a number from 0 to 45")
        margins[key] = float(value)
    if margins["margin_top_percent"] + margins["margin_bottom_percent"] >= 100:
        raise ValueError(f"{DISPLAY_CONFIG_PATH}: top and bottom margins leave no display area")
    if margins["margin_left_percent"] + margins["margin_right_percent"] >= 100:
        raise ValueError(f"{DISPLAY_CONFIG_PATH}: left and right margins leave no display area")
    return margins


display_config = load_display_config()

profile = json.loads(PROFILE_PATH.read_text(encoding="utf-8"))
if profile.get("profile_id") != "k9":
    raise RuntimeError(f"K9 Sidescreen requires a K9 profile: {PROFILE_PATH}")

telemetry_by_subject = {
    item["subject"]: {"name": name, **item}
    for name, item in profile.get("telemetry", {}).items()
}
latest: dict[str, dict[str, str]] = {}
stream_clients: set[asyncio.Queue[dict[str, Any]]] = set()
nats_connected = False
nats_client: Any = None


def current_snapshot() -> dict[str, Any]:
    if nats_connected:
        telemetry = {name: latest.get(name) for name in telemetry_by_subject}
        return {"type": "snapshot", "data_source": "live", "nats_connected": True, "telemetry": telemetry, "display_config": display_config}

    timestamp = datetime.now(timezone.utc).isoformat()
    demo_values = {
        "battery_percentage": "76",
        "battery_voltage": "12.3",
        "network_status": "LOCAL LINK OK",
    }
    telemetry = {
        name: {"value": demo_values[name], "received_at": timestamp}
        if name in demo_values
        else None
        for name in telemetry_by_subject
    }
    return {"type": "snapshot", "data_source": "demo", "nats_connected": False, "telemetry": telemetry, "display_config": display_config}


def publish_to_clients(message: dict[str, Any]) -> None:
    for queue in tuple(stream_clients):
        if queue.full():
            try:
                queue.get_nowait()
            except asyncio.QueueEmpty:
                pass
        queue.put_nowait(message)


async def on_telemetry(message: Any) -> None:
    field = telemetry_by_subject.get(message.subject)
    if field is None:
        return
    latest[field["name"]] = {
        "value": message.data.decode("utf-8", errors="replace"),
        "received_at": datetime.now(timezone.utc).isoformat(),
    }
    publish_to_clients({"type": "telemetry", "name": field["name"], **latest[field["name"]]})


async def maintain_nats_connection() -> None:
    global nats_client, nats_connected
    subject = f"{profile['namespace']}.telemetry.>"
    while True:
        try:
            nats_client = await nats.connect(NATS_URL, connect_timeout=3)
            await nats_client.subscribe(subject, cb=on_telemetry)
            latest.clear()
            nats_connected = True
            publish_to_clients(current_snapshot())
            while nats_client.is_connected:
                await asyncio.sleep(1)
        except asyncio.CancelledError:
            raise
        except Exception:
            nats_connected = False
        finally:
            client, nats_client = nats_client, None
            nats_connected = False
            publish_to_clients(current_snapshot())
            if client is not None and not client.is_closed:
                await client.close()
        await asyncio.sleep(3)


@asynccontextmanager
async def lifespan(_: FastAPI):
    task = asyncio.create_task(maintain_nats_connection())
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(title="K9 Sidescreen", docs_url=None, redoc_url=None, lifespan=lifespan)
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/", include_in_schema=False)
async def home() -> RedirectResponse:
    return RedirectResponse("/static/index.html")


@app.websocket("/ws/telemetry")
async def telemetry_stream(websocket: WebSocket) -> None:
    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=100)
    await websocket.accept()
    stream_clients.add(queue)
    try:
        await websocket.send_json(current_snapshot())
        while True:
            try:
                message = await asyncio.wait_for(queue.get(), timeout=20)
            except asyncio.TimeoutError:
                message = {"type": "keepalive"}
            await websocket.send_json(message)
    except WebSocketDisconnect:
        pass
    finally:
        stream_clients.discard(queue)
