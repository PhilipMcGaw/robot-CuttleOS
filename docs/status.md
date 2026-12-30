# Cockpit current status

## Architecture

The application layer is FastAPI served by Uvicorn. NATS is accessed only by the server; the browser receives telemetry through `/ws/telemetry`. The TypeScript telemetry layer is under `frontend/src/`, and its browser output is emitted into `cockpit/src/rov_cockpit/static/dist/`. The ROV navigation display is the combined `<rov-hud>` Web Component; shared status instruments remain separate components.

## Implemented behaviour

- FastAPI startup with optional server-side NATS connectivity and read-only operation when NATS is unavailable.
- Browser telemetry through the FastAPI WebSocket endpoint.
- TypeScript state, topic mapping, parsing, and reconnecting WebSocket adapter.
- Independent `<rov-depth>` Web Component consuming shared cockpit state.
- Battery, voltage, NATS status, depth, and HUD instruments consuming the shared cockpit telemetry path.
- Shared translucent operator shell on every page: compact status bar, live NATS health indicator, 24-hour local clock with a 1 Hz flashing colon, and a hamburger-triggered navigation popover.
- The central shared-header status shows `Simulation mode` while simulation is enabled, `NATS offline` when the server-side NATS client is disconnected, and `No recent alerts.` otherwise.
- Collapsible left-hand live-view diagnostics tray. It currently holds the read-only estimated browser-to-Cockpit network transfer rate and leaves the primary flight display uncluttered.
- Live-view bottom dock presenting the selected camera and live depth, heading, roll, pitch, primary-light percentage, camera tilt, and water temperature without sending control commands.
- The HUD depth scale retains only its graduations and centre read-off line; live numeric depth is presented once in the bottom dock.
- Battery-percentage contract enforced as numeric `0–100` percent; legacy `0–10` and `0–1` scaling is not supported. Missing or invalid percentage telemetry uses the empty battery icon and `-- %` placeholder.
- Independent `<rov-network-status>` and `<rov-depth>` Web Components consuming shared cockpit state; NATS status polls server-side broker health and shows a red link-off indicator when offline.
- ROV combined `<rov-hud>` instrument presenting roll, pitch, depth, and heading in one navigation overlay. This is the intended navigation instrument for the ROV cockpit.
- The former standalone heading band and depth meter have been removed; heading and depth are rendered only within the combined HUD.
- The HUD presentation has been rebuilt toward the reference design: transparent central attitude arcs, side roll scales, a right-side depth scale, and a bottom heading tape. Heading marks are projected relative to the live heading in 3-degree increments: North/0° uses the largest tick, all other 15-degree divisions use an intermediate tick, and the remaining divisions use minor ticks, with a fixed centre pointer.
- Reusable HUD style editor with live colour and line-thickness controls; settings currently persist in browser local storage.
- Attitude HUD with viewport-centred open arcs, roll-rotated reference lines, outside pitch ladders from +/-10 through +/-50, live pitch/roll readouts, right-side depth graduations, and a centred heading tape.
- Battery icon fill states and green/amber/red charge colours, plus the shared amber instrument icon treatment and muted unavailable-value treatment.
- Development sensor simulator page with runtime enable/disable control and slider-driven browser telemetry injection.
- Profile-driven browser-assisted time relay: an authenticated driver/admin page publishes UTC Unix milliseconds to the active profile's Cockpit NATS subject on load and every 60 seconds; Control remains the sole service permitted to alter the RPi clock.
- K9/profile-enabled right-edge soundboard drawer. It displays the active profile's sound labels and lets an authenticated driver or administrator publish the validated selected ID to the profile-owned `sound.play` NATS command. ROV and PiWars profiles do not render this drawer.
- Standalone K9 Sidescreen prototype in `k9-sidescreen/`. It serves a full-viewport, read-only 40 × 25 teletext display for K-9's onboard side television, using a cached TelePage renderer, Bedstead font, and canvas CRT effects. Four fastext labels along the bottom navigate to Status, Power, Network, and System pages; each label has a full-quarter touch target, and keyboard keys 1–4 select the same pages. The System page renders an original side-on robot-dog silhouette with teletext mosaic cells. Browser chrome must be hidden by the browser's kiosk or full-screen session. Four independent margins are loaded from `k9-sidescreen/display_config.json` by the server and can be changed over SSH followed by a server restart. The static page can be previewed directly with `file://` using zero margins and clearly marked demo values. A standalone Python server subscribes to profile-mapped K9 telemetry and streams a snapshot plus incremental updates to the browser over WebSocket. When NATS is disconnected it supplies representative demo values marked `DEMO / NOT LIVE`; when NATS is connected, missing profile telemetry remains unavailable. Values not received for 30 seconds are labelled stale; the prototype threshold measures server receipt time and remains to be reviewed against agreed K-9 telemetry rates. It is not integrated into Cockpit navigation or deployment provisioning. The display has not been evaluated on the intended iPad or through the physical screen aperture.
- Shared-profile validation of Control-owned hardware adapters. K9 and PiWars now bind selected Adeept Robot HAT ADM133 functions to logical command and telemetry keys. K9 additionally maps the semantic aliases `head-pan` and `head-tilt` to stable `servo-00` and `servo-01` port aliases. The Control driver and all physical HAT behaviour remain planned and unbench-tested.
- macOS first-boot preparation helper and cloud-init/systemd wrapper for unattended profile-driven Raspberry Pi provisioning.
- Canonical Raspberry Pi provisioning for the co-installed Cockpit, Control, and Datalogger services. It renders service, Motion, and Nginx templates for the actual checkout paths; installs authenticated NATS configuration; invokes Control-owned network, SMB, and Avahi deployment; and creates the shared media/CSV directories.
- Canonical first-boot instructions with two source-installation routes: a read-only HTTPS route for normal robots, and Philip's Pi-specific GitHub SSH route for developer pull/push work. Both produce the same sibling checkout layout before Cockpit provisioning begins.
- Canonical Raspberry Pi provisioning installs Zsh, HyFetch, and Oh My Zsh for the selected runtime user, selects the `clean` theme, and adds an interactive-login greeting. It also creates a `visudo`-validated, passwordless-sudo policy for that user; this is intentional for a trusted robot/development machine, not evidence of a hardened multi-user host.
- Existing instruments, camera handling, media capture/download, CSV access, authentication, and Gamepad API support remain part of the application.

## Automated-test verification

The repository documentation checks are implemented in `tests/test_control_documentation.py`, `control/tests/test_documentation.py`, and `datalogger/tests/test_documentation.py`. `tests/test_raspberry_pi_provisioning.py` statically checks the provisioner's Zsh, HyFetch, Oh My Zsh, and validated-sudo-policy contract, and checks Bash syntax when Bash is available. Python source compilation and the documentation checks can run without application dependencies. The TypeScript source and generated browser artefacts are checked during development; a complete browser build requires the frontend toolchain.

## Bench-tested and Production-validated status

The current repository state is not recorded as bench-tested or production-validated against a physical ROV. Camera devices, sensors, propulsion hardware, the production NATS link, and reverse-proxy deployment require separate evidence before those statuses may be claimed.

## Planned or unverified

- Profile-driven selection of instrument modules beyond the current ROV HUD and shared status instruments.
- Robot-backed persistence for instrument visual settings.
- Profile-defined live-dock controls, including properly authorised arm/mode/camera actions and live Control status.
- A depth-scale configuration GUI, with robot-backed minimum, maximum, graduation-step, visibility-window, and presentation settings.
- Complete profile-driven instrument selection and further TypeScript frontend migration.
- A profile-compatible icon-system migration: introduce library-neutral icon IDs and a locally bundled, curated SVG registry for new Vue components; assess Lucide as the preferred candidate, then retire Font Awesome only after all remaining template and legacy-component uses have migrated.
- Reproducible TypeScript generation in every supported development environment.
- Complete production authentication and authorisation hardening.
- Raspberry Pi bench validation of browser-assisted clock synchronisation, including the deployed `CAP_SYS_TIME` systemd capability and NATS status result.
- Raspberry Pi 3B+ Trixie Lite 64-bit bench validation of the canonical provisioner, NATS service override, Wi-Fi/hotspot failover, SMB share, Motion camera configuration, and co-installed service restart behaviour.
- Raspberry Pi bench validation of the runtime-user shell, Oh My Zsh installation, HyFetch greeting, and passwordless-sudo policy on a clean target image.
- Control-side K9 sound-file resolution and speaker playback. The Cockpit drawer publishes the logical request, but it does not yet prove that a robot sound was produced.
- USB microphone capture and live browser audio streaming. `alsa-utils` is installed for all profiles and provides device inspection tools, but capture service, streaming, authentication, and K9/ROV voice behaviour remain planned.
- Common synchronised stereo-video acquisition and recording for K9 and ROV.
- Low-latency WebRTC video distribution, including on-demand activation and adaptive quality for constrained links.
- K9 live microphone audio for operator situational awareness and microphone audio embedded in saved recordings.
- Low-latency operator-to-K9 audio return through the robot speaker/soundboard path.
- Vehicle storage capability discovery, including K9's planned dedicated 1 TB SSD and ROV operation with optional high-capacity storage.
- Common timestamping and provenance across stereo video, audio, NATS telemetry, and control logs.
- Telemetry subtitle/export generation and optional permanent rendered overlays.
- Meta Quest/WebXR stereoscopic Cockpit presentation.

## Media capability status

The following status applies to the architecture, not to physical validation:

| Capability | Current status |
|---|---|
| Existing mono camera handling | Implemented; physical deployment requires validation |
| Local Motion video recording | Implemented; physical deployment requires validation |
| Stereo camera abstraction | Planned |
| Stereo master recording | Planned |
| On-demand live video | Planned |
| WebRTC live video | Planned |
| Adaptive live video | Planned |
| K9 USB microphone capture | Planned |
| K9 live audio to operator | Planned |
| K9 recorded microphone audio | Planned |
| K9 operator-to-robot audio | Planned |
| K9 dedicated SSD recording | Planned |
| ROV optional high-capacity storage | Planned |
| Video/audio/telemetry timestamp alignment | Planned |
| Telemetry subtitle generation | Planned |
| Meta Quest/WebXR stereo presentation | Planned |

## Important references

- `MASTER_CONTEXT.md`
- `ROADMAP.md`
- `docs/documentation-policy.md`
- `docs/development.md`
- `docs/deployment.md`
- `docs/testing.md`
- `docs/robot-profile-requirements.md`
- `tests/documentation_change_policy.py`
- `tests/documentation_change_policy.json`
- `frontend/src/`
- `cockpit/src/rov_cockpit/static/dist/main.js`
- `cockpit/src/rov_cockpit/static/dist/components/instruments/rov-depth.js`
- `configs/nats.env.example`
- `scripts/0_provision_rpi.sh`
- `tests/test_raspberry_pi_provisioning.py`
- `tests/test_k9_soundboard.py`
- `scripts/1_install_dependencies.bat`
- `scripts/2_start_app.bat`

## Documentation audit references

The maintained implementation and deployment artefacts covered by the
documentation checks include:

- control/src/rov_control/main.py
- configs/cockpit.service
- scripts/1_install_dependencies.bat
- scripts/2_start_app.bat

Datalogger documentation audit references:
- datalogger/src/rov_datalogger/main.py
- datalogger/src/rov_datalogger/store.py
- datalogger/tests/test_store.py
