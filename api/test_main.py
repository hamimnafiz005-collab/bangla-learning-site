import json
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from pydantic import ValidationError

import main


class FakeResponse:
    def __init__(self, payload: str):
        self.payload = payload

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        return False

    def read(self) -> bytes:
        return self.payload.encode("utf-8")


class OtpHelpersTest(unittest.TestCase):
    def test_phone_requires_bangladesh_e164_format(self):
        self.assertEqual(main.PhoneRequest(phone="+8801712345678").phone, "+8801712345678")
        with self.assertRaises(ValidationError):
            main.PhoneRequest(phone="01712345678")
        with self.assertRaises(ValidationError):
            main.PhoneRequest(phone="+880১৭১২৩৪৫৬৭৮")

    def test_otp_digest_is_bound_to_phone_and_code(self):
        first = main.otp_digest("+8801712345678", "012345", "test-secret")
        self.assertEqual(first, main.otp_digest("+8801712345678", "012345", "test-secret"))
        self.assertNotEqual(first, main.otp_digest("+8801812345678", "012345", "test-secret"))
        self.assertNotEqual(first, main.otp_digest("+8801712345678", "012346", "test-secret"))

    def test_sms_uses_https_and_expected_ssl_wireless_v3_payload(self):
        with patch.object(main.urllib.request, "urlopen", return_value=FakeResponse('{"status":"SUCCESS"}')) as send:
            main.send_sslwireless_otp("+8801712345678", "012345", "fake-token", "TEST-SID")

        request = send.call_args.args[0]
        payload = json.loads(request.data)
        self.assertTrue(request.full_url.startswith("https://"))
        self.assertEqual(payload["api_token"], "fake-token")
        self.assertEqual(payload["sid"], "TEST-SID")
        self.assertEqual(payload["msisdn"], "8801712345678")
        self.assertIn("012345", payload["sms"])
        self.assertEqual(send.call_args.kwargs["timeout"], 12)

    def test_sms_rejects_non_success_provider_response(self):
        with patch.object(main.urllib.request, "urlopen", return_value=FakeResponse('{"status":"FAILED"}')):
            with self.assertRaises(HTTPException) as error:
                main.send_sslwireless_otp("+8801712345678", "012345", "fake-token", "TEST-SID")
        self.assertEqual(error.exception.status_code, 502)


if __name__ == "__main__":
    unittest.main()
