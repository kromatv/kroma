import contextlib
import io
import runpy
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

SCRIPT = str(Path(__file__).with_name("pin-target-signing.py"))
APP = "tv.kroma.app"


def block(bundle: str, *settings: str) -> str:
    lines = [f"PRODUCT_BUNDLE_IDENTIFIER = {bundle};", *settings, "SDKROOT = appletvos;"]
    return "buildSettings = {" + "".join(f"\n\t\t\t\t{line}" for line in lines) + "\n\t\t\t};\n"


PINNED = (
    "CODE_SIGN_STYLE = Manual;",
    'CODE_SIGN_IDENTITY = "Apple Distribution";',
    'PROVISIONING_PROFILE_SPECIFIER = "KROMA CI";',
)
AUTOMATIC = ("CODE_SIGN_STYLE = Automatic;", 'CODE_SIGN_IDENTITY = "Apple Development";')
SHELF = block(f"{APP}.TopShelf", *AUTOMATIC)


class PinTargetSigningTests(unittest.TestCase):
    def pinned(self, project: str) -> tuple[int, str, str]:
        with tempfile.TemporaryDirectory() as scratch:
            path = Path(scratch) / "project.pbxproj"
            path.write_text(project, encoding="utf-8")
            printed = io.StringIO()
            with patch.object(sys, "argv", ["pin", str(path), APP, "KROMA CI"]), \
                    contextlib.redirect_stdout(printed), \
                    self.assertRaises(SystemExit) as stopped:
                runpy.run_path(SCRIPT, run_name="__main__")
            return stopped.exception.code, path.read_text(encoding="utf-8"), printed.getvalue()

    def test_pins_every_configuration_of_one_target_and_leaves_the_other_alone(self):
        pinned = block(APP, *PINNED) + SHELF + block(APP, *PINNED)

        code, project, printed = self.pinned(block(APP, *AUTOMATIC) + SHELF + block(APP))

        self.assertEqual((code, project), (0, pinned))
        self.assertIn("pinned 2 configuration(s) for tv.kroma.app -> 'KROMA CI'", printed)
        self.assertEqual(self.pinned(pinned)[1], pinned)

    def test_fails_when_no_configuration_builds_the_target(self):
        code, project, printed = self.pinned(SHELF)

        self.assertEqual((code, project), (1, SHELF))
        self.assertIn(f"::error::no build configuration found for {APP}", printed)


if __name__ == "__main__":
    unittest.main()
