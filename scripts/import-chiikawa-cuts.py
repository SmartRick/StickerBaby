"""Copy the identified Chiikawa illustrations without changing their pixels.

The catalog is shared with the app. --check verifies complete source coverage,
unique names and byte-for-byte equality of the installed artwork. The source
folder lives in the local design/ workspace and is intentionally not committed.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "design" / "chiikawa-2026-11-30" / "webp"
OUTPUT = ROOT / "src" / "assets" / "stickers"
CATALOG = ROOT / "src" / "data" / "chiikawa.json"


def import_plan() -> tuple[list[tuple[Path, Path]], int]:
    cards = json.loads(CATALOG.read_text(encoding="utf-8"))
    plan: list[tuple[Path, Path]] = []
    card_ids: set[str] = set()
    for card in cards:
        card_id = card["id"]
        if not re.fullmatch(r"(chiikawa|hachiware|usagi)-[a-z]+", card_id):
            raise SystemExit(f"Invalid card id: {card_id}")
        if card_id in card_ids:
            raise SystemExit(f"Duplicate card id: {card_id}")
        card_ids.add(card_id)
        if len(card["artworks"]) != 4:
            raise SystemExit(f"Expected 4 illustrations for {card_id}")
        for index, artwork in enumerate(card["artworks"]):
            source = (SOURCE / artwork["source"]).resolve()
            if not source.is_relative_to(SOURCE.resolve()) or not source.is_file():
                raise SystemExit(f"Invalid source: {artwork['source']}")
            suffix = "" if index == 0 else f"--artwork-{index + 1}"
            plan.append((source, OUTPUT / f"{card_id}{suffix}.webp"))

    sources = {source for source, _ in plan}
    available = {source.resolve() for source in SOURCE.glob("*.webp")}
    if len(sources) != len(plan) or len({target for _, target in plan}) != len(plan):
        raise SystemExit("Each source and destination must appear exactly once")
    if sources != available:
        missing = sorted(path.name for path in available - sources)
        raise SystemExit(f"Catalog does not cover the entire source folder: {missing}")
    return plan, len(cards)


def digest(path: Path) -> bytes:
    return hashlib.sha256(path.read_bytes()).digest()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify without copying")
    args = parser.parse_args()
    plan, cards = import_plan()
    if not args.check:
        OUTPUT.mkdir(parents=True, exist_ok=True)
        for source, target in plan:
            shutil.copy2(source, target)
    for source, target in plan:
        if not target.is_file() or digest(source) != digest(target):
            raise SystemExit(f"Missing or changed artwork: {target.name}")
    print(f"Verified {len(plan)} original WebP illustrations / {cards} cards")


if __name__ == "__main__":
    main()
