import base64
import io
import json
import os
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import Mock, patch

import asc_api as asc


def http_error(code: int, body: bytes = b"") -> urllib.error.HTTPError:
    return urllib.error.HTTPError(f"{asc.API}/x", code, "error", {}, io.BytesIO(body))


def signer(key: Mock) -> dict:
    primitives = Mock()
    primitives.serialization.load_pem_private_key.side_effect = lambda pem, password: {b"the key": key}[pem]
    asymmetric = Mock()
    asymmetric.utils.decode_dss_signature.side_effect = {b"a DER signature": (1, 2)}.pop
    return {
        "cryptography": Mock(),
        "cryptography.hazmat": Mock(),
        "cryptography.hazmat.primitives": primitives,
        "cryptography.hazmat.primitives.asymmetric": asymmetric,
    }


def decoded(part: str) -> bytes:
    return base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))


class AscApiTests(unittest.TestCase):
    def test_a_token_lasts_ten_minutes_and_carries_the_raw_signature_pair(self):
        key = Mock()
        key.sign.return_value = b"a DER signature"

        with tempfile.TemporaryDirectory() as scratch:
            Path(scratch, "asc.p8").write_bytes(b"the key")
            env = {"ASC_KEY_ID": "K1", "ASC_ISSUER_ID": "I1", "RUNNER_TEMP": scratch}
            with patch.dict(sys.modules, signer(key)), patch.dict(os.environ, env, clear=True), \
                    patch.object(asc.time, "time", return_value=1000.5):
                header, claims, signature = asc.token().split(".")

        self.assertEqual(json.loads(decoded(header)), {"alg": "ES256", "kid": "K1", "typ": "JWT"})
        self.assertEqual(
            json.loads(decoded(claims)),
            {"iss": "I1", "iat": 1000, "exp": 1600, "aud": "appstoreconnect-v1"},
        )
        self.assertEqual(decoded(signature), bytes(31) + b"\x01" + bytes(31) + b"\x02")
        self.assertEqual(key.sign.call_args.args[0], f"{header}.{claims}".encode())

    def test_a_get_sends_the_bearer_token_and_answers_the_parsed_json(self):
        answer = io.BytesIO(b'{"data": [1]}')

        with patch.object(asc.urllib.request, "urlopen", return_value=answer) as open_url:
            got = asc.get("certificates?limit=200", "jwt")

        req = open_url.call_args.args[0]
        self.assertEqual(got, {"data": [1]})
        self.assertEqual(req.get_method(), "GET")
        self.assertEqual(req.full_url, f"{asc.API}/certificates?limit=200")
        self.assertEqual(req.get_header("Authorization"), "Bearer jwt")
        self.assertIsNone(req.data)
        self.assertEqual(open_url.call_args.kwargs["timeout"], 30)

    def test_a_post_sends_its_body_as_json(self):
        body = {"data": {"type": "profiles"}}
        answer = io.BytesIO(b"{}")

        with patch.object(asc.urllib.request, "urlopen", return_value=answer) as open_url:
            asc.post("profiles", "jwt", body)

        req = open_url.call_args.args[0]
        self.assertEqual(req.get_method(), "POST")
        self.assertEqual(json.loads(req.data), body)
        self.assertEqual(req.get_header("Content-type"), "application/json")

    def test_an_http_error_exits_with_the_call_and_what_apple_answered(self):
        error = http_error(500, b'{"errors": "boom"}')

        with patch.object(asc.urllib.request, "urlopen", side_effect=error), \
                self.assertRaises(SystemExit) as stopped:
            asc.get("certificates", "jwt")

        self.assertEqual(
            str(stopped.exception), '::error::GET certificates -> HTTP 500\n{"errors": "boom"}'
        )

    def test_an_addition_the_account_already_holds_is_no_error(self):
        body = {"data": {"type": "bundleIdCapabilities"}}

        with patch.object(asc.urllib.request, "urlopen", return_value=io.BytesIO(b"{}")):
            added = asc.post_unless_there("bundleIdCapabilities", "jwt", body)
        with patch.object(asc.urllib.request, "urlopen", side_effect=http_error(409)):
            again = asc.post_unless_there("bundleIdCapabilities", "jwt", body)

        self.assertTrue(added)
        self.assertFalse(again)

    def test_any_other_refusal_of_an_addition_exits(self):
        with patch.object(asc.urllib.request, "urlopen", side_effect=http_error(403)), \
                self.assertRaises(SystemExit) as stopped:
            asc.post_unless_there("bundleIdCapabilities", "jwt", {})

        self.assertIn("POST bundleIdCapabilities -> HTTP 403", str(stopped.exception))

    def test_delete_answers_true_once_apple_deleted(self):
        with patch.object(asc.urllib.request, "urlopen", return_value=io.BytesIO(b"")) as open_url:
            deleted = asc.delete("profiles/P1", "jwt")

        self.assertTrue(deleted)
        self.assertEqual(open_url.call_args.args[0].get_method(), "DELETE")

    def test_delete_answers_false_on_an_http_error_instead_of_exiting(self):
        with patch.object(asc.urllib.request, "urlopen", side_effect=http_error(404)):
            deleted = asc.delete("profiles/P1", "jwt")

        self.assertFalse(deleted)


if __name__ == "__main__":
    unittest.main()
