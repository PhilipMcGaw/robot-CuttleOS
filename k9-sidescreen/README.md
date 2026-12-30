# K9 Sidescreen

K9 Sidescreen is a separate, read-only web service for K-9's onboard side
television. It reads the K9 telemetry subjects defined in
`configs/profiles/k9.json` and does not call Cockpit or publish NATS messages.
The server subscribes to `k9.telemetry.>` and sends a telemetry snapshot and
incremental updates to the browser over a WebSocket. The browser does not
connect to NATS.

The display fills the browser viewport. Four coloured fastext labels along
the bottom open the Status, Power, Network, and System pages; each label has a
full-quarter touch target. Keys 1–4 select the same pages on a keyboard. The
System page includes an original side-on robot-dog silhouette made from
teletext mosaic cells. Use a kiosk or
full-screen browser session to hide browser chrome. The 40 × 25
teletext image is centred in a black screen area. Its four margins are set on
the server in `k9-sidescreen/display_config.json`; the top and bottom values
are percentages of viewport height, and the left and right values are
percentages of viewport width. Each value must be from 0 to 45. The display
configuration is read when the server starts, so restart the server after
editing it over SSH. For example:

```json
{
  "margin_top_percent": 8,
  "margin_right_percent": 5,
  "margin_bottom_percent": 8,
  "margin_left_percent": 5
}
```

The first slice uses TelePage's cached renderer with Bedstead and canvas CRT
effects. It presents page 100 with live or clearly labelled demo telemetry.
The renderer, CRT effects, and font are loaded from
`static/vendor/teletext-generator/`.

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
dependencies, and launch the server:

```bash
python3 -m venv k9-sidescreen/.venv
k9-sidescreen/.venv/bin/python -m pip install -r k9-sidescreen/requirements.txt
./k9-sidescreen/run-mac.sh
```

The launcher defaults to `NATS_URL=nats://localhost:4222`, host `0.0.0.0`,
and port `8081`. Override these when launching if needed, for example:

```bash
NATS_URL=nats://192.168.1.20:4222 K9_SIDESCREEN_PORT=8090 ./k9-sidescreen/run-mac.sh
```

Open `http://<server-address>:8081/` from the iPad or
`http://127.0.0.1:8081/` on the Mac. Set `NATS_URL` to the broker connection
string used by the local NATS service. The supplied NATS credentials need permission to subscribe to
`k9.telemetry.>`; K9 Sidescreen has no publish route or publishing code. The
server has no browser authentication, so run it only on a trusted local
network or behind an access-controlled proxy.

## Preview without the server

Open `k9-sidescreen/static/index.html` directly in a browser. Its local CSS,
JavaScript, renderer, and font use relative paths. In `file://` mode, the page
uses zero margins, shows representative values marked `DEMO / NOT LIVE`, and
does not attempt a NATS or WebSocket connection.

This service is not part of the current deployment scripts. It must be started
separately; no production service unit or provisioning change is included.
