"""Copy the identified Genshin illustrations without changing their pixels.

The catalog is shared with the app. --check verifies complete source coverage,
unique names and byte-for-byte equality of the installed artwork.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "design" / "yuans-cut"
OUTPUT = ROOT / "src" / "assets" / "stickers"
CATALOG = ROOT / "src" / "data" / "genshin.json"


def import_plan() -> tuple[list[tuple[Path, Path]], int]:
    characters = json.loads(CATALOG.read_text(encoding="utf-8"))
    plan: list[tuple[Path, Path]] = []
    character_ids: set[str] = set()
    for character in characters:
        character_id = character["id"]
        if not re.fullmatch(r"genshin-[a-z0-9-]+", character_id):
            raise SystemExit(f"Invalid character id: {character_id}")
        if character_id in character_ids:
            raise SystemExit(f"Duplicate character id: {character_id}")
        character_ids.add(character_id)
        if not 1 <= len(character["artworks"]) <= 4:
            raise SystemExit(f"Expected 1..4 illustrations for {character_id}")
        for index, artwork in enumerate(character["artworks"]):
            source = (SOURCE / artwork["source"]).resolve()
            if not source.is_relative_to(SOURCE.resolve()) or not source.is_file():
                raise SystemExit(f"Invalid source: {artwork['source']}")
            suffix = "" if index == 0 else f"--artwork-{index + 1}"
            plan.append((source, OUTPUT / f"{character_id}{suffix}.webp"))

    sources = {source for source, _ in plan}
    available = {source.resolve() for source in SOURCE.rglob("*.webp")}
    if len(sources) != len(plan) or len({target for _, target in plan}) != len(plan):
        raise SystemExit("Each source and destination must appear exactly once")
    if sources != available:
        missing = sorted(str(path.relative_to(SOURCE)) for path in available - sources)
        raise SystemExit(f"Catalog does not cover the entire source folder: {missing}")
    return plan, len(characters)


def digest(path: Path) -> bytes:
    return hashlib.sha256(path.read_bytes()).digest()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify without copying")
    args = parser.parse_args()
    plan, characters = import_plan()
    if not args.check:
        OUTPUT.mkdir(parents=True, exist_ok=True)
        for source, target in plan:
            shutil.copy2(source, target)
    for source, target in plan:
        if not target.is_file() or digest(source) != digest(target):
            raise SystemExit(f"Missing or changed artwork: {target.name}")
    print(f"Verified {len(plan)} original WebP illustrations / {characters} characters")


if __name__ == "__main__":
    main()
