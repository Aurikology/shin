"""
Build the US names index: barcode -> product name, for Open Food Facts products sold in the
United States.

EVERY US PRODUCT, AND NOTHING SUBTRACTED (2026-12-26, Jamin: "if it doesn't work for us, make it
work"). This file used to leave out products also tagged Canada, and codes the catalogue held on the
day it was built. Both guessed what the catalogue would hold later: when a product left the catalogue
it was then in neither file. The server asks this file only after a catalogue miss, so a code in both
costs a few bytes and nothing else.

WHY. The catalogue is Canada-only (fetch_canada.py keeps only en:canada), so a US-only barcode
used to depend on one live Open Food Facts call, throttled to stay under OFF's published
15 requests a minute per IP. When that call is throttled or fails, the shopper is told "not in
catalogue". RULINGS.md "A scan never ends with no result" (2026-10-10). This file is the offline
answer: the server reads it after a catalogue miss and BEFORE the live call
(app/src/us-names-index.ts), and a hit is treated exactly like a live Open Food Facts name.

It reads the same Parquet as fetch_canada.py, by the same access method (DuckDB over a local
copy of food.parquet, or the HuggingFace URL as fallback; the header of fetch_canada.py says why a
local copy is the one that works). It never reads or touches the Canada catalogue.

OUTPUT. One small SQLite file (names only, no ingredients, no images, no prices):

  us_name(key TEXT PRIMARY KEY, code TEXT, name TEXT, brand TEXT, quantity TEXT, categories TEXT)
  meta(k TEXT PRIMARY KEY, v TEXT)

`key` is the barcode's NUMERIC spelling: the digits with leading zeros removed. That is how the
server looks it up (app/src/us-names-index.ts `indexKey`), so 0075720000814, 075720000814 and
75720000814 are one row, the same rule catalogue/src/barcode.ts uses for 8- and 13-digit codes.
`categories` holds up to three of OFF's categories_tags, most specific first, comma-separated.

BUILD (on the Mac, where the local food.parquet lives):

  python3 catalogue/src/fetch_us_names.py <out.db> <food.parquet>

  e.g. python3 catalogue/src/fetch_us_names.py catalogue/data/us-names.db \\
         /path/to/food.parquet

  out.db        default catalogue/data/us-names.db
  food.parquet  default the HuggingFace URL (rate-limited: prefer a local copy)

THEN run add_us_export.py on the result: the Parquet has no row for some of the most scanned U.S. products.

THEN add the rest of the world to the same file (2026-12-27: the imported groceries real shoppers scanned had no name):

  python3 catalogue/src/fetch_us_names.py --world <us-names.db> <food.parquet>

It comes last so a U.S. row always wins, and the server asks the Canada catalogue before this file, so a Canadian row
does too. World rows are held to more than U.S. ones: a true check digit, no in-store or coupon code, a real name in
English, else French, else the product's own language. Exit 1, with the file as it was, when it adds nothing.

The file is a build product and is not committed. The server finds it at SHIN_US_NAMES_INDEX, or
catalogue/data/us-names.db when that is unset.
"""

import html
import os
import re
import shutil
import sqlite3
import sys
import time

import duckdb

REMOTE = (
    "https://huggingface.co/datasets/openfoodfacts/product-database"
    "/resolve/main/food.parquet"
)

DEFAULT_OUT = "catalogue/data/us-names.db"
BATCH = 50_000
MAX_CATEGORIES = 3
MAX_NAME = 200
MAX_SIZE = 60


def index_key(code):
    """The numeric spelling of a barcode: digits only, leading zeros removed. None if it is not a code."""
    digits = (code or "").strip()
    if not digits.isdigit() or not (6 <= len(digits) <= 14):
        return None
    key = digits.lstrip("0")
    return key or None


def pick_name(entries, french_first=False):
    """OFF stores names as a list of {lang, text}. English first, then the product's own, then French; the other way round for the world."""
    en = fr = fallback = None
    for e in entries or []:
        lang = (e.get("lang") or "").lower()
        text = (e.get("text") or "").strip()
        if not text:
            continue
        if lang == "en" and not en:
            en = text
        elif lang == "fr" and not fr:
            fr = text
        elif not fallback:
            fallback = text
    return (en or fr or fallback) if french_first else (en or fallback or fr)


def first_brand(brands):
    if not brands:
        return None
    first = brands.split(",")[0].strip()
    return first or None


def top_categories(tags):
    """The most specific few of OFF's categories_tags, which run from broad to specific."""
    clean = [t for t in (tags or []) if t]
    return ",".join(reversed(clean[-MAX_CATEGORIES:])) or None


def world_key(code):
    """index_key for a barcode a maker printed on a product; None for a bad check digit, an in-store code, a coupon or 1234567..."""
    digits = (code or "").strip()
    if not re.fullmatch(r"[0-9]{8}|[0-9]{12,14}", digits):
        return None
    full = digits.zfill(14)
    if digits.lstrip("0").startswith("1234567") or sum(int(d) * (3 if i % 2 == 0 else 1) for i, d in enumerate(full)) % 10:
        return None
    if full.startswith("000000"):
        # An EAN-8. The ones starting 0 or 2 are each store's own numbers.
        if full[6] in "02":
            return None
    elif full[0] == "0" and re.match(r"0[245]|2|9[89]", full[1:]):
        return None
    return index_key(digits)


# A name somebody typed to try the form, or to say there is none.
NOT_A_NAME = re.compile(
    r"tests?\b.*|.*\b(my test|test ?product|produit test|connectivity test|yuka.?test|test \d+)\b.*"
    r"|.*\b(delete|doublon|nom inconnu|supprimer)\b.*|teste|testing|prueba|essai|demo|unknown( product| food)?|(produit )?inconnu"
    r"|desconocido|unbekannt|none|null|undefined|untitled|no name|sans nom|sin nombre|ohne namen|product( name)?|produit|producto"
    r"|produkt|prodotto|n/?a|tbd|todo|asdf\w*|qwerty\w*|(?P<same>.)(?P=same)+",
    re.IGNORECASE,
)


def world_name(entries):
    """The name to show, with web leftovers and stray spaces off it; None when it does not name anything."""
    name = re.sub(r"<[^>]*>", " ", html.unescape(pick_name(entries, french_first=True) or ""))
    name = re.sub(r"[\s\x00-\x1f\x7f\ufffd]+", " ", name).strip(" .,;:-_*\"'")
    if sum(c.isalpha() for c in name) < 2 or len(name) > MAX_NAME or NOT_A_NAME.fullmatch(name) or "http" in name.lower():
        return None
    return name


def add_world(index, source):
    """Add every product outside the U.S. rows already there. Returns (rows before, rows after)."""
    tmp = index + ".adding"
    shutil.copyfile(index, tmp)
    src = connect(source)
    db = sqlite3.connect(tmp)
    # A throwaway copy until it is whole, so no undo log; the cache keeps millions of unsorted keys off the disk.
    db.execute("PRAGMA journal_mode=OFF")
    db.execute("PRAGMA synchronous=OFF")
    db.execute("PRAGMA cache_size=-300000")
    try:
        before = db.execute("SELECT count(*) FROM us_name").fetchone()[0]
        cur = src.execute("SELECT code, product_name, brands, quantity FROM read_parquet(?)", [source])
        while batch := cur.fetchmany(BATCH):
            rows = []
            for code, names, brands, quantity in batch:
                key = world_key(code)
                name = key and world_name(names)
                if name:
                    # No categories: nothing reads them, and four million rows of them would be a third of the file.
                    size = (quantity or "").strip()[:MAX_SIZE]
                    # A size says a number: "?" and "citron" were in this field.
                    rows.append((key, code.strip(), name, first_brand(brands), size if re.search(r"\d", size) else None, None))
            db.executemany("INSERT OR IGNORE INTO us_name VALUES (?,?,?,?,?,?)", rows)
        after = db.execute("SELECT count(*) FROM us_name").fetchone()[0]
        db.executemany(
            "INSERT OR REPLACE INTO meta VALUES (?,?)",
            [("rows", str(after)), ("us_rows", str(before)), ("world_added_at", time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))],
        )
        db.commit()
        db.execute("VACUUM")
    except BaseException:
        db.close()
        os.remove(tmp)
        raise
    db.close()
    if after > before:
        os.replace(tmp, index)
    else:
        os.remove(tmp)
    return before, after


def connect(source):
    src = duckdb.connect()
    if source.startswith("http"):
        src.execute("INSTALL httpfs; LOAD httpfs;")
        src.execute("SET http_keep_alive=true;")
    src.execute("SET enable_progress_bar=false;")
    src.execute("SET memory_limit='1GB';")
    return src


def build(out, source):
    """Write the index at `out` from `source`. Returns the number of rows written."""
    tmp = out + ".building"
    if os.path.exists(tmp):
        os.remove(tmp)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)

    src = connect(source)
    cur = src.execute(
        """
        SELECT code, product_name, brands, quantity, categories_tags
        FROM read_parquet(?)
        WHERE list_contains(countries_tags, 'en:united-states')
        """,
        [source],
    )

    dst = sqlite3.connect(tmp)
    dst.execute(
        "CREATE TABLE us_name (key TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL,"
        " brand TEXT, quantity TEXT, categories TEXT) WITHOUT ROWID"
    )
    dst.execute("CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT)")
    while True:
        batch = cur.fetchmany(BATCH)
        if not batch:
            break
        rows = []
        for code, names, brands, quantity, cats in batch:
            key = index_key(code)
            name = pick_name(names)
            if key is None or not name:
                continue
            rows.append((key, code, name, first_brand(brands), (quantity or "").strip() or None, top_categories(cats)))
        dst.executemany("INSERT OR IGNORE INTO us_name VALUES (?,?,?,?,?,?)", rows)
    count = dst.execute("SELECT count(*) FROM us_name").fetchone()[0]
    dst.executemany(
        "INSERT INTO meta VALUES (?,?)",
        [
            ("built_at", time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())),
            ("source", source),
            ("rows", str(count)),
        ],
    )
    dst.commit()
    dst.execute("VACUUM")
    dst.close()
    os.replace(tmp, out)
    return count


def main():
    if len(sys.argv) > 1 and sys.argv[1] == "--world":
        if len(sys.argv) < 3 or not os.path.exists(sys.argv[2]):
            print("usage: fetch_us_names.py --world <us-names.db> [food.parquet]", file=sys.stderr)
            return 2
        before, after = add_world(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else REMOTE)
        print(f"{before} names before, {after} after ({os.path.getsize(sys.argv[2]) / 1e6:.1f} MB)")
        return 0 if after > before else 1
    out = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_OUT
    source = sys.argv[2] if len(sys.argv) > 2 else REMOTE
    started = time.time()
    print(f"reading {source}", flush=True)
    rows = build(out, source)
    mb = os.path.getsize(out) / 1e6
    print(f"wrote {rows} US names to {out} ({mb:.1f} MB) in {time.time() - started:.0f}s")
    return 0 if rows > 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
