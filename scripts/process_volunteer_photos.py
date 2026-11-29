#!/usr/bin/env python3
"""Photo and video pipeline for the Varri Green Farm site.

Photo albums (photos/volunteers, photos/farm, photos/workshops):
- Images in each album's upload/ folder are resized into large/
  (1600px long edge) and thumbs/ (400px square, center crop), saved as
  JPEG q80 with EXIF/GPS stripped, then the upload file is deleted.
- large/ is the source of truth: a thumb with no matching large file is
  removed (so deleting just the large file deletes the photo); a large
  file with no thumb gets its thumb rebuilt.
- list.json is regenerated. New photos go first. Older photos stay in
  their previous order.

Video lists (media/videos/list-farm.json, list-books.json):
- If a listed video file is gone, the entry is dropped and an orphan
  poster is removed.

Stills lists (workshops, farm projects, events):
- If a listed still file is gone, the entry is dropped.

Usage: python3 scripts/process_volunteer_photos.py [--src DIR] [--keep-src]
  --src still applies only to the volunteers album (backward compatible).
"""
import argparse, json, os, re, sys
from PIL import Image, ImageOps

try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except Exception:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXTS = (".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".gif", ".bmp", ".tif", ".tiff")
LARGE_EDGE, THUMB_EDGE, QUALITY = 1600, 400, 80
ALBUMS = ("volunteers", "farm", "workshops")
VIDEO_LISTS = (
    os.path.join("media", "videos", "list-farm.json"),
    os.path.join("media", "videos", "list-books.json"),
)
STILLS_LISTS = (
    os.path.join("media", "workshops-stills.json"),
    os.path.join("media", "projects-solar-rv.json"),
    os.path.join("media", "projects-tree-candy.json"),
    os.path.join("media", "projects-compost.json"),
    os.path.join("media", "events-stills.json"),
)


def clean_name(fn):
    stem = os.path.splitext(os.path.basename(fn))[0].lower()
    stem = re.sub(r"[^a-z0-9_-]+", "-", stem).strip("-_") or "photo"
    return stem


def unique(large_dir, stem):
    name, i = stem + ".jpg", 2
    while os.path.exists(os.path.join(large_dir, name)):
        name, i = f"{stem}-{i}.jpg", i + 1
    return name


def load_rgb(path):
    im = Image.open(path)
    im = ImageOps.exif_transpose(im)
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGB", im.size, (255, 255, 255))
        bg.paste(im, mask=im.split()[-1])
        im = bg
    return im.convert("RGB")


def save(im, path):
    im.save(path, "JPEG", quality=QUALITY, optimize=True, progressive=True)


def make_thumb(im, path):
    save(ImageOps.fit(im, (THUMB_EDGE, THUMB_EDGE), Image.LANCZOS, centering=(0.5, 0.4)), path)


def process_one(src, large_dir, thumbs_dir, name):
    im = load_rgb(src)
    big = im.copy()
    big.thumbnail((LARGE_EDGE, LARGE_EDGE), Image.LANCZOS)
    save(big, os.path.join(large_dir, name))
    make_thumb(im, os.path.join(thumbs_dir, name))


def write_json(path, data):
    new = json.dumps(data, separators=(",", ":")) + "\n"
    old = ""
    if os.path.exists(path):
        with open(path, encoding="utf-8") as fh:
            old = fh.read()
    try:
        old_data = json.loads(old) if old else None
    except Exception:
        old_data = None
    if old_data == data:
        return False
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(new)
    return True


def process_album(album, src=None, keep_src=False):
    base = os.path.join(ROOT, "photos", album)
    upload = src if src is not None else os.path.join(base, "upload")
    thumbs = os.path.join(base, "thumbs")
    large = os.path.join(base, "large")
    for d in (thumbs, large, os.path.join(base, "upload")):
        os.makedirs(d, exist_ok=True)
    added = 0
    added_names = []
    if os.path.isdir(upload):
        for fn in sorted(os.listdir(upload)):
            p = os.path.join(upload, fn)
            if not os.path.isfile(p) or not fn.lower().endswith(EXTS):
                continue
            if fn.startswith("."):
                continue
            name = unique(large, clean_name(fn))
            try:
                process_one(p, large, thumbs, name)
                added += 1
                added_names.append(name)
            except Exception as e:
                print(f"SKIP {album}/{fn}: {e}", file=sys.stderr)
                continue
            if not keep_src:
                os.remove(p)
    larges = {f for f in os.listdir(large) if f.lower().endswith(".jpg")}
    removed = 0
    for f in os.listdir(thumbs):
        if f not in larges and not f.startswith("."):
            os.remove(os.path.join(thumbs, f))
            removed += 1
    rebuilt = 0
    for f in larges:
        if not os.path.exists(os.path.join(thumbs, f)):
            make_thumb(load_rgb(os.path.join(large, f)), os.path.join(thumbs, f))
            rebuilt += 1
    list_path = os.path.join(base, "list.json")
    old = []
    if os.path.exists(list_path):
        try:
            with open(list_path, encoding="utf-8") as fh:
                loaded = json.load(fh)
            if isinstance(loaded, list):
                old = [n for n in loaded if isinstance(n, str)]
        except Exception:
            old = []
    seen = set()
    names = []
    old_set = set(old)
    for n in list(reversed(added_names)) + sorted(f for f in larges if f not in old_set):
        if n in larges and n not in seen:
            names.append(n)
            seen.add(n)
    for n in old:
        if n in larges and n not in seen:
            names.append(n)
            seen.add(n)
    for n in sorted(larges):
        if n not in seen:
            names.append(n)
            seen.add(n)
    changed = write_json(list_path, names)
    print(f"{album}: added={added} orphan_thumbs_removed={removed} thumbs_rebuilt={rebuilt} total={len(names)} list_changed={changed}")
    return added, removed, rebuilt, len(names)


def process_video_list(rel):
    path = os.path.join(ROOT, rel)
    if not os.path.exists(path):
        print(f"{rel}: missing")
        return 0
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    if not isinstance(data, list):
        print(f"{rel}: not a list")
        return 0
    kept = []
    dropped = 0
    for item in data:
        if not isinstance(item, dict):
            continue
        src = item.get("src") or item.get("file") or ""
        if not src or src.startswith("/") or ".." in src:
            dropped += 1
            continue
        src_path = os.path.join(ROOT, src)
        if os.path.isfile(src_path):
            kept.append(item)
            continue
        dropped += 1
        poster = item.get("poster") or ""
        if poster and not poster.startswith("/") and ".." not in poster:
            poster_path = os.path.join(ROOT, poster)
            if os.path.isfile(poster_path):
                os.remove(poster_path)
                print(f"  removed orphan poster {poster}")
    changed = write_json(path, kept)
    print(f"{rel}: kept={len(kept)} dropped={dropped} changed={changed}")
    return dropped


def process_stills(rel):
    path = os.path.join(ROOT, rel)
    if not os.path.exists(path):
        print(f"{rel}: missing")
        return 0
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    if not isinstance(data, list):
        return 0
    kept = []
    dropped = 0
    for item in data:
        if not isinstance(item, dict):
            continue
        src = item.get("src") or ""
        if src and not src.startswith("/") and ".." not in src and os.path.isfile(os.path.join(ROOT, src)):
            kept.append(item)
        else:
            dropped += 1
    changed = write_json(path, kept)
    print(f"{rel}: kept={len(kept)} dropped={dropped} changed={changed}")
    return dropped


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=None, help="Override volunteers upload dir only")
    ap.add_argument("--keep-src", action="store_true")
    a = ap.parse_args()
    for album in ALBUMS:
        src = a.src if album == "volunteers" and a.src else None
        process_album(album, src=src, keep_src=a.keep_src)
    for rel in VIDEO_LISTS:
        process_video_list(rel)
    for rel in STILLS_LISTS:
        process_stills(rel)


if __name__ == "__main__":
    main()
