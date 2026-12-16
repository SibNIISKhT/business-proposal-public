"""Собирает фото сортов для каталога: лёгкие превью, полноразмерные копии и манифест.

Оригиналы лежат в приватном репозитории, по папке на сорт:

    business-proposal/photos/<slug>/01.jpg
    business-proposal/photos/<slug>/02.jpg
    business-proposal/photos/<slug>/captions.txt   (необязательно: «01.jpg: Подпись»)

<slug> совпадает с атрибутом data-variety у карточки сорта в index.html.
Скрипт пишет в photos/<slug>/ файлы <имя>-thumb.webp (превью 480×360) и <имя>.webp
(до 1600 px по длинной стороне), а также photos/manifest.js. EXIF, в том числе
координаты съёмки, в результат не попадает.

Запуск из корня публичного репозитория:

    python tools/build_photos.py --src ../business-proposal/photos
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SOURCE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}
SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
THUMB_SIZE = (480, 360)
THUMB_QUALITY = 70
FULL_LONG_SIDE = 1600
FULL_QUALITY = 82


def read_captions(folder: Path) -> dict[str, str]:
    path = folder / "captions.txt"
    if not path.exists():
        return {}
    captions = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        name, sep, caption = line.partition(":")
        if sep and caption.strip():
            captions[name.strip()] = caption.strip()
    return captions


def page_path(path: Path) -> str:
    """Путь от index.html до файла, как его запросит браузер."""
    return Path(os.path.relpath(path, ROOT)).as_posix()


def is_fresh(target: Path, source: Path) -> bool:
    return target.exists() and target.stat().st_mtime >= source.stat().st_mtime


def build_one(source: Path, out_dir: Path) -> dict:
    full_path = out_dir / f"{source.stem}.webp"
    thumb_path = out_dir / f"{source.stem}-thumb.webp"

    if is_fresh(full_path, source) and is_fresh(thumb_path, source):
        with Image.open(full_path) as full:
            width, height = full.size
        return {"full": full_path, "thumb": thumb_path, "w": width, "h": height, "built": False}

    with Image.open(source) as original:
        image = ImageOps.exif_transpose(original).convert("RGB")

    full = image.copy()
    full.thumbnail((FULL_LONG_SIDE, FULL_LONG_SIDE), Image.Resampling.LANCZOS)
    full.save(full_path, "WEBP", quality=FULL_QUALITY, method=6)

    thumb = ImageOps.fit(image, THUMB_SIZE, Image.Resampling.LANCZOS)
    thumb.save(thumb_path, "WEBP", quality=THUMB_QUALITY, method=6)

    return {"full": full_path, "thumb": thumb_path, "w": full.width, "h": full.height, "built": True}


def remove_stale(out_root: Path, expected: set[Path]) -> int:
    removed = 0
    for path in out_root.glob("*/*.webp"):
        if path not in expected:
            path.unlink()
            removed += 1
    for folder in out_root.iterdir():
        if folder.is_dir() and not any(folder.iterdir()):
            folder.rmdir()
    return removed


def write_manifest(out_root: Path, manifest: dict) -> None:
    body = json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=True)
    text = (
        "// Сгенерировано tools/build_photos.py. Не редактировать вручную.\n"
        f"window.CATALOG_PHOTOS = {body};\n"
    )
    (out_root / "manifest.js").write_text(text, encoding="utf-8", newline="\n")


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--src", type=Path, default=ROOT.parent / "business-proposal" / "photos",
                        help="папка с оригиналами, по подпапке на сорт")
    parser.add_argument("--out", type=Path, default=ROOT / "photos",
                        help="куда писать webp и manifest.js")
    args = parser.parse_args()

    src_root = args.src.resolve()
    out_root = args.out.resolve()
    out_root.mkdir(parents=True, exist_ok=True)

    manifest: dict[str, list[dict]] = {}
    expected: set[Path] = set()
    built = 0

    if src_root.exists():
        folders = sorted(p for p in src_root.iterdir() if p.is_dir())
    else:
        print(f"Папки с оригиналами нет: {src_root}. Манифест будет пустым.")
        folders = []

    for folder in folders:
        if not SLUG.match(folder.name):
            print(f"Пропускаю «{folder.name}»: имя папки должно совпадать с data-variety (латиница, цифры, дефисы).")
            continue
        sources = sorted(p for p in folder.iterdir() if p.suffix.lower() in SOURCE_SUFFIXES)
        if not sources:
            continue

        captions = read_captions(folder)
        out_dir = out_root / folder.name
        out_dir.mkdir(exist_ok=True)
        items = []
        for source in sources:
            result = build_one(source, out_dir)
            built += result["built"]
            expected.update({result["full"], result["thumb"]})
            items.append({
                "full": page_path(result["full"]),
                "thumb": page_path(result["thumb"]),
                "w": result["w"],
                "h": result["h"],
                "caption": captions.get(source.name, ""),
            })
        manifest[folder.name] = items

    removed = remove_stale(out_root, expected)
    write_manifest(out_root, manifest)

    photos = sum(len(items) for items in manifest.values())
    print(f"Сортов с фото: {len(manifest)}, фото: {photos}, пересобрано: {built}, удалено устаревших файлов: {removed}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
