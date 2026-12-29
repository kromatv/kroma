import contextlib
import io
import runpy
import subprocess
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

SCRIPT = str(Path(__file__).with_name("android_screen.py"))


def node(bounds: str, **said: str) -> str:
    words = "".join(f' {name.replace("_", "-")}="{value}"' for name, value in said.items())
    return f'<node bounds="{bounds}"{words}/>'


def hierarchy(*nodes: str) -> str:
    return f"<?xml version='1.0' ?><hierarchy>{''.join(nodes)}</hierarchy>"


class FakeDevice:
    def __init__(self, *screens: str) -> None:
        self.screens = list(screens)
        self.taps: list[tuple[str, str]] = []

    def run(self, command: list[str], **_: object) -> subprocess.CompletedProcess[str]:
        said = ""
        if command[:3] == ["adb", "shell", "cat"]:
            said = self.screens.pop(0) if len(self.screens) > 1 else self.screens[0]
        if command[:4] == ["adb", "shell", "input", "tap"]:
            self.taps.append((command[4], command[5]))
        return subprocess.CompletedProcess(command, 0, stdout=said)


class AndroidScreenTests(unittest.TestCase):
    def asked(self, device: FakeDevice, *args: str) -> str:
        printed = io.StringIO()
        with patch.object(sys, "argv", [SCRIPT, *args]), \
                patch("subprocess.run", device.run), \
                patch("time.sleep"), \
                contextlib.redirect_stdout(printed):
            runpy.run_path(SCRIPT, run_name="__main__")
        return printed.getvalue()

    def test_presses_the_middle_of_what_says_the_words(self):
        device = FakeDevice(hierarchy(node("[0,0][90,20]", text="Back"), node("[10,40][110,80]", text="Play")))

        printed = self.asked(device, "tap", "Play")

        self.assertEqual(device.taps, [("60", "60")])
        self.assertEqual(printed, "Play\n")

    def test_reads_a_label_and_a_hint_as_well_as_a_text(self):
        device = FakeDevice(hierarchy(node("[0,0][10,10]", content_desc="Rate"), node("[0,0][10,10]", hint="Password")))

        self.assertEqual(self.asked(device, "find", "Rate"), "Rate\n")
        self.assertEqual(self.asked(device, "find", "Password"), "Password\n")
        self.assertEqual(device.taps, [])

    def test_takes_what_is_in_front_when_two_say_the_same(self):
        device = FakeDevice(hierarchy(node("[0,0][10,10]", text="Home"), node("[100,100][120,120]", text="Home")))

        self.asked(device, "tap", "Home")

        self.assertEqual(device.taps, [("110", "110")])

    def test_takes_the_words_as_they_are_written(self):
        device = FakeDevice(hierarchy(node("[0,0][10,10]", text="Whox"), node("[0,40][10,50]", text="Who?")))

        self.assertEqual(self.asked(device, "tap", "Who?"), "Who?\n")
        self.assertEqual(device.taps, [("5", "45")])

    def test_waits_for_a_screen_that_cannot_be_read_yet(self):
        device = FakeDevice("cat: /sdcard/screen.xml: No such file", hierarchy(node("[0,0][10,10]", text="4821")))

        self.assertEqual(self.asked(device, "read", "[0-9]{4}"), "4821\n")

    def test_types_on_keys_that_move_as_the_screen_changes(self):
        device = FakeDevice(
            hierarchy(node("[0,0][10,10]", text="1"), node("[20,0][30,10]", text=".")),
            hierarchy(node("[0,40][10,50]", text="1"), node("[20,40][30,50]", text=".")),
        )

        self.asked(device, "type", "1.")

        self.assertEqual(device.taps, [("5", "5"), ("25", "45")])

    def test_says_what_the_screen_shows_when_the_words_never_come(self):
        device = FakeDevice(hierarchy(node("[0,0][10,10]", text="Try again")))

        with self.assertRaises(SystemExit) as stopped:
            self.asked(device, "tap", "Play")

        self.assertEqual(str(stopped.exception), "Nothing on the screen says Play. It says ['Try again'].")


if __name__ == "__main__":
    unittest.main()
