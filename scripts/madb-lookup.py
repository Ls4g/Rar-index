# Look up Japanese manga volumes in the compact MADB export (data/madb/).
# Usage:
#   python3 -I scripts/madb-lookup.py isbn 9784088725093
#   python3 -I scripts/madb-lookup.py next 9784088725093 2 3
#     -> volumes 2 and 3 with the same title, publisher and label as that ISBN,
#        earliest edition first (older records store ISBN-10, volume as 巻N etc.).
import csv, gzip, re, sys, unicodedata
from pathlib import Path
csv.field_size_limit(10**9)
FILE = Path(__file__).resolve().parent.parent / "data/madb/madb-japanese-mangabook.tsv.gz"
def n(s): return unicodedata.normalize("NFKC", s or "").strip()
def isbn13(s):
    s = re.sub(r"[^0-9Xx]", "", s or "")
    if len(s) == 13: return s
    if len(s) != 10: return ""
    core = "978" + s[:9]; t = sum(int(c) * (1 if i % 2 == 0 else 3) for i, c in enumerate(core))
    return core + str((10 - t % 10) % 10)
def vol(s):
    s = n(s); m = re.search(r"(\d+)", s)
    return str(int(m.group(1))) if m and not re.search(r"\d+\s*[-~〜・,]\s*\d+", s) else ""
def pub(s): return re.split(r"\s*[∥|]\s*", n(s))[0].replace(" ", "")
def brand(s): s = n(s); return re.sub(r"[\s・.=]", "", s.split("=")[-1] if "=" in s else s).lower()
rows = list(csv.DictReader(gzip.open(FILE, "rt", encoding="utf-8"), delimiter="\t"))
for r in rows: r["i13"] = isbn13(r["isbn"]); r["v"] = vol(r["volume"])
def show(r): print("\t".join([r["i13"], r["date"], r["label"], r["publisher"], r["brand"], r["id"], r["data_url"]]))
mode, isbn, *vols = sys.argv[1:]
base = [r for r in rows if r["i13"] == isbn]
if mode == "isbn":
    for r in base: show(r)
elif mode == "next" and base:
    b = base[0]
    for v in vols:
        seen = {}
        for r in sorted(rows, key=lambda r: r["date"] or "9999"):
            if r["i13"] and r["v"] == v and n(r["name"]) == n(b["name"]) and pub(r["publisher"]) == pub(b["publisher"]) and brand(r["brand"]) == brand(b["brand"]):
                seen.setdefault(r["i13"], r)
        print(f"# vol {v}: {len(seen)} edition(s)"); [show(r) for r in seen.values()]
else:
    print("ISBN not in the export.")
