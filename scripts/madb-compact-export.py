# Stream the full MADB JSON-LD export (metadata101.json) and write data/madb/madb-japanese-mangabook.tsv.gz.
# Usage: python3 -I scripts/madb-compact-export.py <metadata101.json> data/madb/madb-japanese-mangabook.tsv.gz
import json, sys, gzip
src, out = sys.argv[1], sys.argv[2]
def texts(v):
    if isinstance(v, list): return [t for x in v for t in texts(x)]
    if isinstance(v, str): return [v]
    if isinstance(v, dict) and isinstance(v.get("@value"), str) and v.get("@language") != "ja-hrkt": return [v["@value"]]
    return []
def first(v):
    t = texts(v); return t[0] if t else ""
cols = ["id","isbn","label","name","volume","publisher","brand","date","genre","type","series_id","series_name","data_url","creator"]
n = kept = 0
with open(src, encoding="utf-8") as f, gzip.open(out, "wt", encoding="utf-8") as w:
    w.write("\t".join(cols) + "\n")
    buf = None
    for line in f:
        if line.startswith("    {"):
            buf = [line]; continue
        if buf is not None:
            buf.append(line)
            if line.startswith("    }"):
                txt = "".join(buf).rstrip().rstrip(","); buf = None; n += 1
                try: r = json.loads(txt)
                except Exception: continue
                if r.get("@type") != "class:MangaBook": continue
                if r.get("schema:inLanguage") not in (None, "日本語"): continue
                part = r.get("schema:isPartOf")
                pid = part.get("@id","") if isinstance(part, dict) else (part[0].get("@id","") if isinstance(part, list) and part and isinstance(part[0], dict) else "")
                row = [r.get("schema:identifier") or r.get("@id",""), first(r.get("schema:isbn")), r.get("rdfs:label",""), first(r.get("schema:name")),
                       first(r.get("schema:volumeNumber")), first(r.get("schema:publisher")), first(r.get("schema:brand")), first(r.get("schema:datePublished")),
                       first(r.get("schema:genre")), (r.get("schema:additionalType") or {}).get("@id","") if isinstance(r.get("schema:additionalType"), dict) else "",
                       pid, first(r.get("schema:isPartOf", {}).get("schema:name") if isinstance(part, dict) else ""), r.get("ma:dataUrl",""), first(r.get("schema:creator"))]
                w.write("\t".join(str(x).replace("\t"," ").replace("\n"," ") for x in row) + "\n"); kept += 1
print(n, kept)
