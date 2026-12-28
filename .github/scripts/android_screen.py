"""Reads what an Android device shows, and presses it by its words.

Usage: android_screen.py tap TEXT [SECONDS] | wait PATTERN [SECONDS] | dump
"""

import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

REMOTE = "/sdcard/screen.xml"


def adb(*args: str) -> str:
    done = subprocess.run(["adb", *args], capture_output=True, text=True, timeout=90)
    return done.stdout


def nodes() -> list[ET.Element]:
    adb("shell", "rm", "-f", REMOTE)
    adb("shell", "uiautomator", "dump", REMOTE)
    xml = adb("shell", "cat", REMOTE)
    if "<hierarchy" not in xml:
        return []
    return list(ET.fromstring(xml[xml.index("<") :]).iter("node"))


def words(node: ET.Element) -> list[str]:
    return [said for name in ("text", "content-desc", "hint") if (said := node.get(name))]


def middle(node: ET.Element) -> tuple[int, int]:
    left, top, right, bottom = map(int, re.findall(r"\d+", node.get("bounds", "")))
    return (left + right) // 2, (top + bottom) // 2


def find(pattern: str, seconds: int) -> tuple[ET.Element, str]:
    until = time.monotonic() + seconds
    wanted = re.compile(pattern)
    seen: list[str] = []
    while time.monotonic() < until:
        shown = nodes()
        for node in reversed(shown):
            for said in words(node):
                if wanted.fullmatch(said):
                    return node, said
        seen = [said for node in shown for said in words(node)]
        time.sleep(1)
    sys.exit(f"nothing says {pattern!r} after {seconds} s, the screen says {seen}")


def main() -> None:
    command, *rest = sys.argv[1:]
    if command == "dump":
        for node in nodes():
            print(node.get("bounds"), node.get("class"), words(node), "focused" if node.get("focused") == "true" else "")
        return
    seconds = int(rest[1]) if len(rest) > 1 else 40
    node, said = find(rest[0], seconds)
    if command == "tap":
        x, y = middle(node)
        adb("shell", "input", "tap", str(x), str(y))
    print(said)


main()
