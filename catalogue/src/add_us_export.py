"""
Fill the US names index with the products the Parquet leaves out.

WHY (2026-12-26). The Parquet fetch_us_names.py reads does not hold every product: the rows for Lay's Classic
(0028400090858) and Dasani (0049000027624) are not in it at all, though Open Food Facts has both, named and tagged
United States. Of the 59 most scanned U.S. products Pexi could not name, 44 were missing for this reason and no rule
in that builder could bring them back. Open Food Facts also publishes its whole database every day as one
tab-separated file, and this adds the U.S. products from it that the index does not hold yet.

  curl -L -C - --retry 5 -o products.csv.gz https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz
  python3 catalogue/src/add_us_export.py <us-names.db> <products.csv.gz>

Run it on the file fetch_us_names.py wrote, never on the file a server has open. A row already there is kept. It
needs nothing outside Python itself. Exit 1, with the index as it was, when the export adds nothing or is cut short.
"""

import csv
import gzip
import io
import os
import re
import shutil
import sqlite3
import sys
import time

MAX_CATEGORIES = 3
US = "en:united-states"


def index_key(code):
    """The same key as fetch_us_names.py: digits only, leading zeros removed."""
    digits = (code or "").strip()
    if not re.fullmatch(r"[0-9]{6,14}", digits):
        return None
    return digits.lstrip("0") or None


def clean(text):
    return re.sub(r"\s+", " ", text or "").strip()


def us_rows(path):
    csv.field_size_limit(10_000_000)
    with gzip.open(path, "rb") as raw:
        text = io.TextIOWrapper(raw, encoding="utf-8", errors="replace", newline="")
        # The export quotes nothing: a quotation mark in it is a quotation mark.
        reader = csv.reader(text, delimiter="\t", quoting=csv.QUOTE_NONE)
        at = {name: i for i, name in enumerate(next(reader))}
        code, name, brands, quantity, cats, countries = (
            at[c] for c in ("code", "product_name", "brands", "quantity", "categories_tags", "countries_tags")
        )
        last = max(code, name, brands, quantity, cats, countries)
        for row in reader:
            if len(row) <= last or US not in row[countries].split(","):
                continue
            key, said = index_key(row[code]), clean(row[name])
            if key is None or not said:
                continue
            tags = [t for t in row[cats].split(",") if t][-MAX_CATEGORIES:]
            yield (key, row[code].strip(), said, clean(row[brands].split(",")[0]) or None, clean(row[quantity]) or None, ",".join(reversed(tags)) or None)


def add(index, export):
    """Returns (rows before, rows after). The index is replaced only when the whole export was read."""
    tmp = index + ".adding"
    shutil.copyfile(index, tmp)
    db = sqlite3.connect(tmp)
    try:
        before = db.execute("SELECT count(*) FROM us_name").fetchone()[0]
        db.executemany("INSERT OR IGNORE INTO us_name VALUES (?,?,?,?,?,?)", us_rows(export))
        after = db.execute("SELECT count(*) FROM us_name").fetchone()[0]
        db.execute("INSERT OR REPLACE INTO meta VALUES ('rows', ?)", (str(after),))
        db.execute("INSERT OR REPLACE INTO meta VALUES ('export_added_at', ?)", (time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),))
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


def main():
    if len(sys.argv) != 3:
        print("usage: add_us_export.py <us-names.db> <products.csv.gz>", file=sys.stderr)
        return 2
    before, after = add(sys.argv[1], sys.argv[2])
    print(f"{before} names before, {after} after")
    return 0 if after > before else 1


if __name__ == "__main__":
    raise SystemExit(main())
