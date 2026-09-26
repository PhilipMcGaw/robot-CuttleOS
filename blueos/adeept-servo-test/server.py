"""BlueOS-only bench test for the ADM133 PCA9685 channel 0 servo output.

This deliberately bypasses CuttleOS Control and must not be used on an
operational vehicle. Only channel 0 is exposed, with a narrow pulse range.
"""

from __future__ import annotations

import json
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

ADDRESS = 0x5F
CHANNEL = 0
FREQUENCY_HZ = 50
MIN_PULSE_US = 1400
MAX_PULSE_US = 1600
CENTRE_PULSE_US = 1500
DEVICE = os.environ.get("I2C_DEVICE", "/dev/i2c-1")
_lock = threading.Lock()


class PCA9685:
    """Minimal Linux i2c-dev PCA9685 access, with injectable device path."""

    def __init__(self, device: str = DEVICE, address: int = ADDRESS):
        self.device = device
        self.address = address
        self.fd: int | None = None

    def open(self) -> None:
        import fcntl

        self.fd = os.open(self.device, os.O_RDWR)
        fcntl.ioctl(self.fd, 0x0703, self.address)  # I2C_SLAVE

    def close(self) -> None:
        if self.fd is not None:
            os.close(self.fd)
            self.fd = None

    def write_register(self, register: int, value: int) -> None:
        if self.fd is None:
            self.open()
        assert self.fd is not None
        os.write(self.fd, bytes((register, value)))

    def read_register(self, register: int) -> int:
        if self.fd is None:
            self.open()
        assert self.fd is not None
        os.write(self.fd, bytes((register,)))
        return os.read(self.fd, 1)[0]

    def set_frequency(self, frequency_hz: int = FREQUENCY_HZ) -> None:
        # PCA9685 prescale formula, using its nominal 25 MHz oscillator.
        prescale = round(25_000_000 / (4096 * frequency_hz)) - 1
        mode1 = self.read_register(0x00)
        self.write_register(0x00, (mode1 & 0x7F) | 0x10)  # sleep
        self.write_register(0xFE, prescale)
        awake = (mode1 & 0xEF) | 0x20  # wake + auto-increment
        self.write_register(0x00, awake)
        time.sleep(0.001)
        self.write_register(0x00, awake | 0x80)  # restart

    def set_pulse(self, pulse_us: int) -> None:
        if not MIN_PULSE_US <= pulse_us <= MAX_PULSE_US:
            raise ValueError("pulse must be between 1400 and 1600 microseconds")
        off_count = round(pulse_us * FREQUENCY_HZ * 4096 / 1_000_000)
        base = 0x06 + 4 * CHANNEL
        self.write_register(base, 0)
        self.write_register(base + 1, 0)
        self.write_register(base + 2, off_count & 0xFF)
        self.write_register(base + 3, (off_count >> 8) & 0x0F)

    def release(self) -> None:
        base = 0x06 + 4 * CHANNEL
        self.write_register(base + 3, 0x10)  # full-off bit

    def status(self) -> dict[str, int | str]:
        mode1 = self.read_register(0x00)
        base = 0x06 + 4 * CHANNEL
        low = self.read_register(base + 2)
        high = self.read_register(base + 3)
        if high & 0x10:
            return {"device": self.device, "address": ADDRESS, "channel": CHANNEL, "output": "released"}
        count = ((high & 0x0F) << 8) | low
        pulse = round(count * 1_000_000 / (FREQUENCY_HZ * 4096))
        return {
            "device": self.device,
            "address": ADDRESS,
            "channel": CHANNEL,
            "frequency_hz": FREQUENCY_HZ,
            "pulse_us": pulse,
            "mode1": mode1,
        }


HTML = """<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Adeept servo bench test</title>
<style>
body{font:16px system-ui,sans-serif;max-width:34rem;margin:2rem auto;padding:0 1rem;color:#17212b}
main{border:1px solid #ccd4dc;border-radius:12px;padding:1.25rem}h1{font-size:1.35rem}
.warning{background:#fff2cf;padding:.8rem;border-radius:8px}.row{display:flex;gap:.7rem;margin:1rem 0}
button{font:inherit;padding:.65rem 1rem;cursor:pointer}input{width:100%}
output{font-variant-numeric:tabular-nums;font-weight:700}
</style>
<main><h1>Adeept servo bench test</h1>
<p class="warning"><strong>Bench test only.</strong> This directly controls ADM133 PCA9685 channel 0. Keep the servo mechanically unloaded.</p>
<p>Status: <output id="status">Checking…</output></p>
<label for="position">Servo pulse: <output id="pulse">1500</output> µs</label>
<input id="position" type="range" min="1400" max="1600" step="10" value="1500">
<div class="row"><button id="apply">Apply</button><button id="centre">Centre</button><button id="release">Release</button></div>
<p id="message" role="status"></p></main>
<script>
const endpoint = path => new URL(path, location.href);
const slider = document.querySelector('#position');
slider.addEventListener('input', () => document.querySelector('#pulse').value = slider.value);
async function call(path, body) {
  const response = await fetch(endpoint(path), {method: body ? 'POST' : 'GET',
    headers: {'Content-Type':'application/json'}, body: body ? JSON.stringify(body) : undefined});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || response.statusText);
  document.querySelector('#status').value = data.pulse_us ? `${data.pulse_us} µs` : data.output;
  document.querySelector('#message').textContent = 'Command accepted';
}
document.querySelector('#apply').onclick = () => call('api/position', {pulse_us:Number(slider.value)}).catch(showError);
document.querySelector('#centre').onclick = () => {slider.value=1500; slider.dispatchEvent(new Event('input')); call('api/position',{pulse_us:1500}).catch(showError)};
document.querySelector('#release').onclick = () => call('api/release', {}).catch(showError);
function showError(error){document.querySelector('#message').textContent=error.message}
call('api/status').catch(showError);
</script></html>"""


class Handler(BaseHTTPRequestHandler):
    driver_factory = PCA9685

    def send_json(self, status: int, value: dict) -> None:
        payload = json.dumps(value).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self) -> None:
        route = urlparse(self.path).path.rstrip("/")
        if route.endswith("/register_service"):
            return self.send_json(200, {
                "name": "Adeept Servo Test", "description": "Bench-test ADM133 servo channel 0",
                "icon": "mdi-robot-industrial", "company": "CuttleOS", "version": "0.1.0",
                "new_page": False, "works_in_relative_paths": True,
                "webpage": "https://github.com/PhilipMcGaw/robot-CuttleOS",
                "api": "https://github.com/PhilipMcGaw/robot-CuttleOS",
                "extras": {"cockpit": "cockpit_extras.json"},
            })
        if route.endswith("/cockpit_extras.json"):
            return self.send_json(200, COCKPIT_EXTRAS)
        if route.endswith("/api/status"):
            try:
                with _lock:
                    driver = self.driver_factory()
                    try:
                        return self.send_json(200, driver.status())
                    finally:
                        driver.close()
            except OSError as exc:
                return self.send_json(503, {"error": str(exc)})
        content = HTML.encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        return self.wfile.write(content)

    def do_POST(self) -> None:
        route = urlparse(self.path).path.rstrip("/")
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length > 1024:
                return self.send_json(413, {"error": "request too large"})
            body = json.loads(self.rfile.read(length) or b"{}")
        except (ValueError, json.JSONDecodeError):
            return self.send_json(400, {"error": "invalid JSON"})
        if route.endswith("/api/position"):
            pulse = body.get("pulse_us") if isinstance(body, dict) else None
            if type(pulse) is not int or not MIN_PULSE_US <= pulse <= MAX_PULSE_US:
                return self.send_json(400, {"error": "pulse_us must be an integer from 1400 to 1600"})
        elif not route.endswith("/api/release"):
            return self.send_json(404, {"error": "not found"})
        try:
            with _lock:
                driver = self.driver_factory()
                try:
                    if route.endswith("/api/release"):
                        driver.release()
                        return self.send_json(200, {"channel": CHANNEL, "output": "released"})
                    driver.set_frequency()
                    driver.set_pulse(pulse)
                    return self.send_json(200, {"channel": CHANNEL, "pulse_us": pulse})
                finally:
                    driver.close()
        except OSError as exc:
            self.send_json(503, {"error": str(exc)})

    def log_message(self, _format: str, *_args) -> None:
        return


COCKPIT_EXTRAS = {
    "targetSystem": "Cockpit",
    "targetCockpitApiVersion": "1.0.0",
    "widgets": [{
        "name": "Adeept Servo Bench Test", "iframeUrl": "/",
        "iframeIcon": "mdi-robot-industrial", "useExtensionPathAsBaseUrl": True,
    }],
    "actions": [],
}


def main() -> None:
    server = ThreadingHTTPServer(("0.0.0.0", int(os.environ.get("PORT", "80"))), Handler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        driver = PCA9685()
        try:
            driver.release()
        except OSError:
            pass
        finally:
            driver.close()


if __name__ == "__main__":
    main()
