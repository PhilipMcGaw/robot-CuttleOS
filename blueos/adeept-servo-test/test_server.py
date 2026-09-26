import json
import unittest
from email.message import Message
from io import BytesIO

from server import Handler


class FakePCA9685:
    pulse = None
    released = False

    def __init__(self, *_args, **_kwargs):
        pass

    def status(self):
        return {"channel": 0, "pulse_us": self.pulse} if not self.released else {"channel": 0, "output": "released"}

    def set_frequency(self):
        pass

    def set_pulse(self, pulse):
        type(self).pulse = pulse
        type(self).released = False

    def release(self):
        type(self).released = True

    def close(self):
        pass


class ExtensionHTTPTests(unittest.TestCase):
    def setUp(self):
        Handler.driver_factory = FakePCA9685
        FakePCA9685.pulse = None
        FakePCA9685.released = False

    def request(self, method, path, payload=None):
        handler = Handler.__new__(Handler)
        handler.path = path
        handler.headers = Message()
        body = b"" if payload is None else json.dumps(payload).encode()
        handler.headers["Content-Length"] = str(len(body))
        handler.rfile = BytesIO(body)
        handler.wfile = BytesIO()
        handler.send_response = lambda code: setattr(handler, "response_code", code)
        handler.send_header = lambda *_args: None
        handler.end_headers = lambda: None
        getattr(handler, method)()
        return handler.response_code, json.loads(handler.wfile.getvalue())

    def test_registration_advertises_cockpit_extras(self):
        status, registration = self.request("do_GET", "/register_service")
        self.assertEqual(status, 200)
        self.assertEqual(registration["extras"]["cockpit"], "cockpit_extras.json")

    def test_position_is_limited_and_applied_to_channel_zero(self):
        status, value = self.request("do_POST", "/api/position", {"pulse_us": 1550})
        self.assertEqual((status, value["channel"], value["pulse_us"]), (200, 0, 1550))
        self.assertEqual(FakePCA9685.pulse, 1550)

    def test_rejects_out_of_range_and_non_integer_positions(self):
        for pulse in (1390, 1610, 1500.5, True):
            with self.subTest(pulse=pulse):
                status, _ = self.request("do_POST", "/api/position", {"pulse_us": pulse})
                self.assertEqual(status, 400)

    def test_release_turns_channel_off(self):
        status, value = self.request("do_POST", "/api/release", {})
        self.assertEqual((status, value["output"]), (200, "released"))
        self.assertTrue(FakePCA9685.released)


if __name__ == "__main__":
    unittest.main()
