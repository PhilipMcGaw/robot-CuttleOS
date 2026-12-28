# K9 Sidescreen

K9 Sidescreen is a separate, read-only web service for K-9's onboard side
television. It reads the K9 telemetry subjects defined in
`configs/profiles/k9.json` and does not call Cockpit or publish NATS messages.
The server subscribes to `k9.telemetry.>` and sends a telemetry snapshot and
incremental updates to the browser over a WebSocket. The browser does not
connect to NATS.

The first slice uses TelePage's cached 40-column by 25-row renderer with
original K-9 pages 100 (information), 101 (power), 102 (systems), and 900
(display test). It can show native teletext colours or warm-white,
subdued-green, and amber phosphor presentations. Picture tuning controls
adjust the gap between the television frame and image area, plus scanlines,
glow, barrel curve, colour bleed, vignette, noise, and flicker. The inset
setting is saved in the browser when storage is available. Bedstead is bundled
for the character renderer. The cached upstream
files and their separate licences are recorded in
`static/vendor/telepage/VENDORED.md`.

Battery percentage, battery voltage, robot network status, and the NATS
connection state are displayed when available. NATS connection state describes
this service's link to the broker; it does not prove that K-9 itself is
connected. Operating mode, drive health, and other sensor health show as
unavailable because the K9 profile does not currently define those telemetry
subjects. If NATS is disconnected, the server supplies representative demo
values (76 %, 12.3 V, and `LOCAL LINK OK`) and labels them **DEMO VALUES · NOT
LIVE**. Once NATS connects, those values are replaced by actual profile-mapped
telemetry; missing fields then show as unavailable. Values not received by
this service for more than 30 seconds are labelled stale. This is a prototype
display threshold and needs review against agreed K-9 telemetry rates; it
measures time since receipt, not the source measurement timestamp. Core NATS
does not replay earlier messages, so live values stay unavailable until the
corresponding subject publishes after the service subscribes.

## Run locally

From the repository root, create an environment, install the service
dependencies, and run the server on port 8081:

```bash
python3 -m venv k9-sidescreen/.venv
k9-sidescreen/.venv/bin/python -m pip install -r k9-sidescreen/requirements.txt
NATS_URL=nats://localhost:4222 k9-sidescreen/.venv/bin/python -m uvicorn app:app --app-dir k9-sidescreen --host 0.0.0.0 --port 8081
```

Open `http://<pi-address>:8081/` from the iPad or `http://127.0.0.1:8081/` on
the Pi. Set `NATS_URL` to the broker connection string used by the local NATS
service. The supplied NATS credentials need permission to subscribe to
`k9.telemetry.>`; K9 Sidescreen has no publish route or publishing code. The
server has no browser authentication, so run it only on a trusted local
network or behind an access-controlled proxy.

## Preview without the server

Open `k9-sidescreen/static/index.html` directly in a browser. Its local CSS,
JavaScript, renderer, and font use relative paths. In `file://` mode, the page
shows representative demo values marked `DEMO VALUES · NOT LIVE` and does not
attempt a NATS or WebSocket connection.

This service is not part of the current deployment scripts. It must be started
separately; no production service unit or provisioning change is included.
