"""Reads what an Android device shows, and presses it by its words.

Usage: android_screen.py find|tap PATTERN, android_screen.py type TEXT

`find` prints the words it found. `type` presses one key of an on-screen
keyboard after the other. PATTERN is a regular expression for the whole of a
text, a label or a hint, and is waited for. Nothing can be read while the
screen moves, so the device's animations have to be off.
"""

import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

REMOTE = "/sdcard/screen.xml"
TRIES = 20


def adb(*args: str) -> str:
    return subprocess.run(
        ["adb", *args], capture_output=True, text=True, timeout=90, check=False
    ).stdout


def shown() -> list[tuple[str, str]]:
    """Every text on the screen with its bounds, what is in front first."""
    adb("shell", "rm", "-f", REMOTE)
    adb("shell", "uiautomator", "dump", REMOTE)
    xml = adb("shell", "cat", REMOTE)
    if "<hierarchy" not in xml:
        return []
    nodes = reversed(list(ET.fromstring(xml[xml.index("<") :]).iter("node")))
    return [
        (said, node.get("bounds", ""))
        for node in nodes
        for name in ("text", "content-desc", "hint")
        if (said := node.get(name))
    ]


def find(pattern: str) -> tuple[str, str]:
    screen: list[tuple[str, str]] = []
    for _ in range(TRIES):
        screen = shown()
        for said, bounds in screen:
            if re.fullmatch(pattern, said):
                return said, bounds
        time.sleep(1)
    sys.exit(f"Nothing on the screen says {pattern!r}. It says {[said for said, _ in screen]}.")


def tap(bounds: str) -> None:
    left, top, right, bottom = map(int, re.findall(r"\d+", bounds))
    adb("shell", "input", "tap", str((left + right) // 2), str((top + bottom) // 2))


def main() -> None:
    command, text = sys.argv[1:]
    if command == "type":
        find(re.escape(text[0]))
        keys = dict(reversed(shown()))
        for key in text:
            tap(keys[key])
        return
    said, bounds = find(text)
    if command == "tap":
        tap(bounds)
    print(said)


if __name__ == "__main__":
    main()
