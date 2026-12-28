import contextlib
import datetime
import io
import runpy
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import asc_api

SCRIPT = str(Path(__file__).with_name("asc-mint-profiles.py"))
APP = "tv.kroma.app"
TOP_SHELF = "tv.kroma.app.TopShelf"
WIDGETS = "tv.kroma.app.Widgets"
NOTIFICATIONS = "tv.kroma.app.NotificationService"
POSTERS = "tv.kroma.app.FilmPosters"


def profile_name(bundle: str, profile_type: str) -> str:
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d")
    return f"KROMA {bundle} {profile_type} CI {stamp}"


def certificate(cert_id: str, kind: str, expires: str) -> dict:
    return {
        "id": cert_id,
        "attributes": {"certificateType": kind, "expirationDate": expires, "displayName": cert_id},
    }


def profile(profile_id: str, name: str, state: str) -> dict:
    return {
        "id": profile_id,
        "attributes": {"name": name, "profileState": state, "profileContent": f"kept {profile_id}"},
    }


class FakeAsc:
    def __init__(self, **account):
        self.bundles = account.get(
            "bundles",
            {APP: "B1", TOP_SHELF: "B2", WIDGETS: "B3", NOTIFICATIONS: "B4", POSTERS: "B5"},
        )
        self.capabilities = account.get(
            "capabilities", ["PUSH_NOTIFICATIONS", "ASSOCIATED_DOMAINS"]
        )
        self.enabled_meanwhile = account.get("enabled_meanwhile", set())
        self.certificates = account.get(
            "certificates", [certificate("C1", "DISTRIBUTION", "2027-01-01")]
        )
        self.profiles = account.get("profiles", [])
        self.gone = account.get("gone", set())
        self.calls = []

    def get(self, path: str, _jwt: str) -> dict:
        self.calls.append(("GET", path))
        if path.startswith("bundleIds?"):
            found = self.bundles.items()
            return {"data": [{"id": i, "attributes": {"identifier": b}} for b, i in found]}
        if path.startswith("bundleIds/"):
            return {"data": [{"attributes": {"capabilityType": c}} for c in self.capabilities]}
        if path.startswith("certificates"):
            return {"data": self.certificates}
        return {"data": self.profiles}

    def post(self, path: str, _jwt: str, body: dict) -> dict:
        self.calls.append(("POST", path))
        if path == "bundleIds":
            self.bundles[body["data"]["attributes"]["identifier"]] = "B9"
            return {"data": {"id": "B9"}}
        name = body["data"]["attributes"]["name"]
        minted = {"profileContent": f"minted {name}", "profileState": "ACTIVE"}
        return {"data": {"attributes": minted}}

    def post_unless_there(self, path: str, _jwt: str, body: dict) -> bool:
        capability = body["data"]["attributes"]["capabilityType"]
        self.calls.append(("POST", f"{path} {capability}"))
        return capability not in self.enabled_meanwhile

    def delete(self, path: str, _jwt: str) -> bool:
        self.calls.append(("DELETE", path))
        return path not in self.gone


class MintProfilesTests(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.out = Path(scratch.name)

    def run_mint(self, fake: FakeAsc, *args: str) -> tuple[int, str]:
        printed = io.StringIO()
        with patch.object(sys, "argv", ["asc-mint-profiles.py", "--out", str(self.out), *args]), \
                patch.object(asc_api, "token", return_value="jwt"), \
                patch.object(asc_api, "get", fake.get), \
                patch.object(asc_api, "post", fake.post), \
                patch.object(asc_api, "post_unless_there", fake.post_unless_there), \
                patch.object(asc_api, "delete", fake.delete), \
                contextlib.redirect_stdout(printed), \
                self.assertRaises(SystemExit) as stopped:
            runpy.run_path(SCRIPT, run_name="__main__")
        return stopped.exception.code, printed.getvalue()

    def written(self) -> dict:
        return {path.name: path.read_text(encoding="utf-8") for path in sorted(self.out.iterdir())}

    def test_mints_every_profile_with_the_newest_distribution_certificate(self):
        fake = FakeAsc(certificates=[
            certificate("C1", "DISTRIBUTION", "2027-01-01"),
            certificate("C2", "IOS_DISTRIBUTION", "2028-01-01"),
            certificate("C3", "DEVELOPMENT", "2030-01-01"),
        ])

        code, printed = self.run_mint(fake)

        self.assertEqual(code, 0)
        self.assertIn("using certificate C2", printed)
        self.assertEqual(self.written(), {
            "ios-notifications.b64": f"minted {profile_name(NOTIFICATIONS, 'IOS_APP_STORE')}",
            "ios-posters.b64": f"minted {profile_name(POSTERS, 'IOS_APP_STORE')}",
            "ios-widgets.b64": f"minted {profile_name(WIDGETS, 'IOS_APP_STORE')}",
            "ios.b64": f"minted {profile_name(APP, 'IOS_APP_STORE')}",
            "tvos-topshelf.b64": f"minted {profile_name(TOP_SHELF, 'TVOS_APP_STORE')}",
            "tvos.b64": f"minted {profile_name(APP, 'TVOS_APP_STORE')}",
        })
        update = f"TVOS_TOPSHELF_PROVISIONING_PROFILE --env release < {self.out}/tvos-topshelf.b64"
        self.assertIn(f"gh secret set {update}", printed)
        self.assertFalse([path for _, path in fake.calls if "bundleIdCapabilities " in path])
        self.assertNotIn(("POST", "bundleIds"), fake.calls)

    def test_enables_a_missing_capability_before_minting_any_profile(self):
        fake = FakeAsc(capabilities=[])

        code, printed = self.run_mint(fake, "--only", "ios")

        self.assertEqual(code, 0)
        self.assertIn(f"enabled PUSH_NOTIFICATIONS on {APP}", printed)
        self.assertIn(f"enabled ASSOCIATED_DOMAINS on {APP}", printed)
        posts = [path for verb, path in fake.calls if verb == "POST"]
        self.assertEqual(posts, [
            "bundleIdCapabilities PUSH_NOTIFICATIONS",
            "bundleIdCapabilities ASSOCIATED_DOMAINS",
            "profiles",
        ])
        self.assertEqual(list(self.written()), ["ios.b64"])

    def test_goes_on_when_the_other_platform_enabled_the_capability_meanwhile(self):
        fake = FakeAsc(
            capabilities=["PUSH_NOTIFICATIONS"], enabled_meanwhile={"ASSOCIATED_DOMAINS"}
        )

        code, printed = self.run_mint(fake, "--only", "tvos")

        self.assertEqual(code, 0)
        self.assertNotIn("enabled ASSOCIATED_DOMAINS", printed)
        self.assertEqual(list(self.written()), ["tvos.b64"])

    def test_reuses_the_active_profile_and_removes_every_other_of_that_name(self):
        name = profile_name(APP, "IOS_APP_STORE")
        fake = FakeAsc(
            profiles=[
                profile("P3", name, "INVALID"),
                profile("P1", name, "ACTIVE"),
                profile("P2", name, "INVALID"),
                profile("P0", name, "ACTIVE"),
                profile("P9", "another name", "ACTIVE"),
            ],
            gone={"profiles/P2"},
        )

        code, printed = self.run_mint(fake, "--only", "ios")

        self.assertEqual(code, 0)
        self.assertEqual(self.written(), {"ios.b64": "kept P0"})
        deleted = [path for verb, path in fake.calls if verb == "DELETE"]
        self.assertEqual(deleted, ["profiles/P1", "profiles/P2", "profiles/P3"])
        self.assertIn("(removed a spare profile of this name: P1)", printed)
        self.assertIn("(a spare profile of this name was already gone: P2)", printed)
        self.assertIn("(reusing the still-ACTIVE profile of this name)", printed)
        self.assertNotIn(("POST", "profiles"), fake.calls)

    def test_mints_a_new_profile_once_the_spares_of_that_name_are_removed(self):
        name = profile_name(APP, "TVOS_APP_STORE")
        fake = FakeAsc(profiles=[profile("P1", name, "INVALID")])

        code, _ = self.run_mint(fake, "--only", "tvos")

        self.assertEqual(code, 0)
        self.assertEqual(self.written(), {"tvos.b64": f"minted {name}"})
        removed = fake.calls.index(("DELETE", "profiles/P1"))
        self.assertLess(removed, fake.calls.index(("POST", "profiles")))

    def test_stops_before_any_call_on_an_unknown_profile_name(self):
        fake = FakeAsc()

        code, printed = self.run_mint(fake, "--only", "ios,watch")

        self.assertEqual(code, 1)
        self.assertIn("::error::--only names no profile: watch", printed)
        self.assertEqual(fake.calls, [])

    def test_stops_when_the_account_holds_no_distribution_certificate(self):
        fake = FakeAsc(certificates=[certificate("C3", "DEVELOPMENT", "2030-01-01")])

        code, printed = self.run_mint(fake)

        self.assertEqual(code, 1)
        self.assertIn("::error::no distribution certificate on the account", printed)
        self.assertEqual(self.written(), {})

    def test_stops_on_a_profile_whose_app_id_is_not_registered(self):
        fake = FakeAsc(bundles={APP: "B1"})

        code, printed = self.run_mint(fake, "--only", "tvos-topshelf")

        self.assertEqual(code, 1)
        self.assertIn(f"::error::no App ID registered for {TOP_SHELF}", printed)
        self.assertEqual(self.written(), {})

    def test_registers_the_widget_app_id_the_account_lacks_and_mints_its_profile(self):
        fake = FakeAsc(bundles={APP: "B1"})

        code, printed = self.run_mint(fake, "--only", "ios,ios-widgets")

        self.assertEqual(code, 0)
        self.assertIn(f"registered the App ID {WIDGETS}", printed)
        self.assertEqual(fake.bundles[WIDGETS], "B9")
        self.assertEqual(self.written(), {
            "ios-widgets.b64": f"minted {profile_name(WIDGETS, 'IOS_APP_STORE')}",
            "ios.b64": f"minted {profile_name(APP, 'IOS_APP_STORE')}",
        })

    def test_registers_the_notification_service_app_id_and_mints_its_profile(self):
        fake = FakeAsc(bundles={APP: "B1", WIDGETS: "B3"})

        code, printed = self.run_mint(fake, "--only", "ios,ios-widgets,ios-notifications")

        self.assertEqual(code, 0)
        self.assertIn(f"registered the App ID {NOTIFICATIONS}", printed)
        self.assertEqual(
            sorted(self.written()), ["ios-notifications.b64", "ios-widgets.b64", "ios.b64"]
        )

    def test_registers_the_film_posters_app_id_and_mints_its_profile(self):
        fake = FakeAsc(bundles={APP: "B1"})

        code, printed = self.run_mint(fake, "--only", "ios,ios-posters")

        self.assertEqual(code, 0)
        self.assertIn(f"registered the App ID {POSTERS}", printed)
        self.assertEqual(sorted(self.written()), ["ios-posters.b64", "ios.b64"])

    def test_registers_no_app_id_the_run_does_not_mint(self):
        fake = FakeAsc(bundles={APP: "B1"})

        code, _ = self.run_mint(fake, "--only", "ios")

        self.assertEqual(code, 0)
        self.assertNotIn(("POST", "bundleIds"), fake.calls)


if __name__ == "__main__":
    unittest.main()
