import contextlib
import io
import runpy
import unittest
from pathlib import Path
from unittest.mock import patch

import asc_api

SCRIPT = str(Path(__file__).with_name("asc-signing-report.py"))


def profile(name: str, state: str, bundle: str) -> dict:
    return {
        "attributes": {"name": name, "profileType": "IOS_APP_STORE", "profileState": state},
        "relationships": {"bundleId": {"data": {"id": bundle}}},
    }


def printed(certificates: list[dict], profiles: dict) -> str:
    out = io.StringIO()
    answers = [{"data": certificates}, profiles]
    with patch.object(asc_api, "token", return_value="jwt"), \
            patch.object(asc_api, "get", side_effect=answers), \
            contextlib.redirect_stdout(out):
        runpy.run_path(SCRIPT, run_name="__main__")
    return out.getvalue()


class SigningReportTests(unittest.TestCase):
    def test_lists_the_certificates_and_the_profiles_of_the_app_alone(self):
        certificates = [
            {"attributes": {"certificateType": kind, "expirationDate": "2027-01-01T00:00:00"}}
            for kind in ("DISTRIBUTION", "DEVELOPMENT")
        ]
        included = [
            {"id": "B1", "type": "bundleIds", "attributes": {"identifier": "tv.kroma.app"}},
            {"id": "B2", "type": "bundleIds", "attributes": {"identifier": "tv.kroma.app.TopShelf"}},
        ]
        profiles = [
            profile("Current", "ACTIVE", "B1"),
            profile("Outdated", "INVALID", "B1"),
            profile("Shelf", "INVALID", "B2"),
        ]

        said = printed(certificates, {"data": profiles, "included": included})

        self.assertIn("expires 2027-01-01\n", said)
        self.assertIn("=> 1 distribution certificate(s)", said)
        self.assertRegex(said, r"IOS_APP_STORE +Current  state=ACTIVE")
        self.assertNotIn("Shelf ", said)
        self.assertIn("::warning::1 profile(s) are not ACTIVE", said)

    def test_says_so_when_the_account_holds_nothing(self):
        said = printed([], {})

        self.assertIn("(none)", said)
        self.assertIn("(no profiles at all for tv.kroma.app)", said)
        self.assertNotIn("::warning::", said)


if __name__ == "__main__":
    unittest.main()
