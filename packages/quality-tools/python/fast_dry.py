"""dryer, comparing only the pairs that can still reach the threshold.

dryer scores every pair of functions in the tree, which is quadratic: ten
minutes for some thirty thousand of them. Reading the files, the fingerprints,
the score and the report stay dryer's; only the choice of pairs changes, and it
leaves out none that dryer would report.

Two sets whose Jaccard score is at least `t` have sizes within a factor `t` of
each other, and share a fingerprint among the first `n - ceil(t * n) + 1` of
each, whatever the order as long as both use the same one. Taking the rarest
first keeps the list behind each fingerprint short.

    python -m fast_dry <dryer options and paths>

The threshold must be above 0.
"""

import math
from collections import Counter, defaultdict
from collections.abc import Iterator

import dryer.cli as cli
from dryer import scan
from dryer.model import Duplicate, Entry

ROUNDING = 1e-9


def _least_shared(size: int, threshold: float) -> int:
    return math.ceil(size * threshold - ROUNDING)


def _signatures(group: list[Entry], threshold: float) -> list[list[str]]:
    uses = Counter(one for entry in group for one in entry.fingerprints)
    signatures = []
    for entry in group:
        rarest_first = sorted(entry.fingerprints, key=lambda one: (uses[one], one))
        kept = len(rarest_first) - _least_shared(len(rarest_first), threshold) + 1
        signatures.append(rarest_first[:kept])
    return signatures


def _candidates(group: list[Entry], threshold: float) -> Iterator[tuple[int, int]]:
    signatures = _signatures(group, threshold)
    sizes = [len(entry.fingerprints) for entry in group]
    seen_with: dict[str, list[int]] = defaultdict(list)
    for index in sorted(range(len(group)), key=sizes.__getitem__):
        smallest = _least_shared(sizes[index], threshold)
        met = set()
        for one in signatures[index]:
            met.update(other for other in seen_with[one] if sizes[other] >= smallest)
            seen_with[one].append(index)
        yield from ((min(index, other), max(index, other)) for other in met)


def find_duplicates(entries: list[Entry], threshold: float) -> list[Duplicate]:
    by_language: dict[str, list[Entry]] = defaultdict(list)
    for entry in entries:
        by_language[entry.language].append(entry)
    found = []
    for group in by_language.values():
        for left, right in sorted(_candidates(group, threshold)):
            found.extend(scan.find_duplicates([group[left], group[right]], threshold))
    found.sort(key=scan._duplicate_key)
    return found


cli.find_duplicates = find_duplicates

if __name__ == "__main__":
    cli.main()
