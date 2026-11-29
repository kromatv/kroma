import io
import json
import unittest
import urllib.error
from unittest.mock import patch

import asc_api as asc


def http_error(code: int, body: bytes = b"") -> urllib.error.HTTPError:
    return urllib.error.HTTPError(f"{asc.API}/x", code, "error", {}, io.BytesIO(body))


class AscApiTests(unittest.TestCase):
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
