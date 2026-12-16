#!/usr/bin/env python3
"""Merge the existing UPFI CollectionBuilder catalogs into _data/upfi-catalog.csv.

Usage (run from anywhere):
    python3 scripts/import_sources.py UMATIC_REPO AV_REPO ARCHIVAL_REPO > _data/upfi-catalog.csv

Each *_REPO is a local clone of:
    upfifilmarchives/UMaticDatabase, upfifilmarchives/AVcollection,
    upfifilmarchives/archivalcollections

This is a one-time migration. After it, catalogers add records through the
site's cataloger forms (which append rows to the same CSV).
"""
import csv
import os
import re
import sys

COLUMNS = [
    # CollectionBuilder core
    "objectid", "filename", "youtubeid", "vimeoid", "format", "module", "source",
    # identification
    "identifier", "title", "alternative", "object_type", "object_subtype", "analog_digital",
    # agents
    "creator", "contributor", "cast", "crew", "participants", "adviser", "photographer",
    "constituents", "manufacturer",
    # production / publication
    "date", "pub_place", "publisher", "release_type", "language",
    # content
    "description", "contents", "subject", "lcsh_subject", "lc_authorities", "genre", "form", "location",
    # relationships (FIAF film-related materials)
    "related_work", "wikidata", "related_person", "related_org", "related_event", "original_work",
    # AV item specifics (FIAF Moving Image Cataloguing Manual, 2.3.4 / 3.1.5)
    "carrier", "run_time", "other_medium", "broadcast_standard", "color", "sound",
    "sound_channels", "aspect_ratio", "generation", "sequence", "digital_file", "file_specs",
    # physical description (posters, stills, scripts, PR, objects, documents)
    "material_type", "base", "printing_process", "printing_house", "industry_size",
    "distribution_number", "stills_code", "version", "usage", "product_number",
    "dimensions", "extent", "pages", "copies", "pieces",
    # archival arrangement
    "level", "series", "subseries",
    # custody, condition, access
    "provenance", "owner", "condition", "conservation", "curatorial_remarks",
    "shelf_location", "access", "rights_holder", "rights", "rightsstatement",
    # notes and record history
    "notes", "internal_note", "record_history", "marc_record",
]

PREFIX = {"digital": "dg", "umatic": "um", "vhs": "vh", "betamax": "bm", "poster": "ps",
          "still": "st", "script": "sc", "prmaterial": "pr", "object": "ob", "document": "dc"}

GENRES = {"nar": "Narrative", "narrative": "Narrative", "doc": "Documentary",
          "ani": "Animation", "animation": "Animation", "exp": "Experimental",
          "expe": "Experimental", "experimental": "Experimental"}


def rows(path):
    with open(path, encoding="utf-8-sig", newline="") as fh:
        return [r for r in csv.DictReader(fh) if (r.get("objectid") or "").strip()]


def raw_url(url):
    """github.com/OWNER/REPO/blob/BRANCH/PATH?raw=true -> raw.githubusercontent.com URL."""
    m = re.match(r"https://github\.com/([^/]+)/([^/]+)/blob/([^/]+)/([^?]+)", url or "")
    if not m:
        return (url or "").strip()
    return "https://raw.githubusercontent.com/%s/%s/%s/%s" % m.groups()


def genre(value):
    out = []
    for token in re.split(r"[;/]", value or ""):
        t = token.strip().strip(".?").lower()
        if not t:
            continue
        g = GENRES.get(t, token.strip().rstrip("."))
        if g not in out:
            out.append(g)
    return "; ".join(out)


def subjects(value):
    """Thesis subjects are ALL CAPS and sometimes comma-separated: split and sentence-case them."""
    out = []
    for part in re.split(r"[;,]", value or ""):
        t = part.strip()
        if not t:
            continue
        if sum(c.isupper() for c in t) > len(t) * 0.6:
            t = t.lower()
            t = t[0].upper() + t[1:]
            for w in ["filipino", "philippine", "philippines", "japanese", "french", "spanish", "german", "manila"]:
                t = re.sub(r"\b" + w + r"\b", w.capitalize(), t)
        if t not in out:
            out.append(t)
    return "; ".join(out)


SUBJECT_MERGES = {
    # near-duplicate terms merged to one preferred form (2026-12-14)
    "Drugs in film": "Drugs in films",
    "Human relations in films": "Human relations in film",
    "Family in film": "Family in films",
    "Memory in film": "Memory in films",
    "Childbirth in film": "Childbirth in films",
    "Prostitutes in film": "Prostitutes in films",
    "Professions in film": "Professions in films",
    "War in film": "War in films",
    "History in Films": "History in films",
    "Philippines--History--1521-1899": "Philippines--History--1521-1898",
    "Motion picture--Exhibitions": "Motion pictures--Exhibitions",
}


def merge_subjects(value):
    """Apply SUBJECT_MERGES, use '--' for heading subdivisions and drop repeats."""
    out = []
    for t in (value or "").split(";"):
        t = re.sub(r"\s*[\u2014\u2013]\s*", "--", t.strip())
        t = SUBJECT_MERGES.get(t, t)
        if t and t not in out:
            out.append(t)
    return "; ".join(out)


def clean(v):
    return (v or "").strip()


def main(umatic_dir, av_dir, arch_dir):
    out = []
    counters = {k: 0 for k in PREFIX}

    def add(module, rec):
        counters[module] += 1
        rec["objectid"] = "%s%05d" % (PREFIX[module], counters[module])
        rec["module"] = module
        out.append(rec)

    # --- U-matic -------------------------------------------------------------
    for r in rows(os.path.join(umatic_dir, "_data", "metadata-umatic.csv")):
        fn = clean(r["filename"])
        if fn and "/" not in fn:
            fn = "https://raw.githubusercontent.com/upfifilmarchives/UMaticDatabase/main/objects/" + fn
        add("umatic", {
            "filename": fn, "youtubeid": clean(r["youtubeid"]), "vimeoid": clean(r["vimeoid"]),
            "format": clean(r["format"]), "source": clean(r["source"]),
            "identifier": clean(r["identifier"]), "title": clean(r["title"]),
            "alternative": clean(r["alternative"]), "analog_digital": "Analog",
            "creator": clean(r["creator"]), "contributor": clean(r["contributor"]),
            "cast": clean(r["cast"]), "crew": clean(r["crew"]), "participants": clean(r["participants"]),
            "date": clean(r["date"]), "pub_place": clean(r["pub_place"]), "publisher": clean(r["publisher"]),
            "language": clean(r["language"]), "description": clean(r["description"]),
            "contents": clean(r["contents"]), "lcsh_subject": clean(r["subject"]),  # U-matic subjects are LCSH
            "genre": clean(r["genre"]),
            "form": clean(r["form"]), "location": clean(r["location"]), "related_work": clean(r["relation"]),
            "carrier": "U-matic", "run_time": clean(r["run_time"]), "other_medium": clean(r["other_medium"]),
            "broadcast_standard": clean(r["broadcast_standard"]), "color": clean(r["color"]),
            "sound": clean(r["sound"]), "sequence": clean(r["sequence"]), "notes": clean(r["notes"]),
            "internal_note": clean(r["internal_note"]), "rights": clean(r["rights"]),
            "rightsstatement": clean(r["rights_statement"]),
            "record_history": "Imported from upfifilmarchives/UMaticDatabase (%s)" % clean(r["objectid"]),
        })

    # --- Student thesis AV collection (digital) ------------------------------
    for r in rows(os.path.join(av_dir, "_data", "metadata.csv")):
        date = clean(r["date"])
        notes = []
        if date.upper() == "ND":
            date = ""
            notes.append("Date not determined.")
        dur = clean(r["duration"])
        m = re.fullmatch(r"(\d+)\s*min", dur)
        if m:
            dur = "%s min" % m.group(1)
        link = clean(r["link"])
        hist = clean(r["itemhistory"])
        add("digital", {
            "filename": raw_url(r["filename"]), "youtubeid": clean(r["youtubeid"]),
            "vimeoid": clean(r["vimeoid"]), "format": clean(r["format"]), "source": clean(r["source"]),
            "identifier": clean(r["identifier"]), "title": clean(r["title"]), "analog_digital": "Digital",
            "creator": clean(r["creator"]), "crew": clean(r["castcrew"]).rstrip(";").strip(),
            "adviser": clean(r["adviser"]), "date": date, "pub_place": clean(r["location"]),
            "publisher": "University of the Philippines Film Institute",
            "language": "Filipino" if clean(r["language"]) == "fil" else clean(r["language"]),
            "description": clean(r["description"]), "subject": subjects(r["subject"]),
            "genre": genre(r["genre"]), "form": "Student films; Short films", "carrier": "Digital file",
            "run_time": dur, "digital_file": link if link.lower() != "http" else "",
            "rights": clean(r["rights"]), "rightsstatement": clean(r["rightsstatement"]),
            "notes": " ".join(notes),
            "record_history": "; ".join(x for x in [hist, "Imported from upfifilmarchives/AVcollection (%s)" % clean(r["objectid"])] if x),
        })

    # --- Archival collections (brochures, flyers, posters, documents) --------
    for r in rows(os.path.join(arch_dir, "_data", "metadata-ArcC.csv")):
        series, sub = clean(r["series"]), clean(r["subseries"])
        typ = clean(r["type"])
        kind = typ.split(";", 1)[1].strip() if ";" in typ else typ
        if series.startswith("Series B"):
            module = "poster" if "poster" in sub.lower() and "brochure" not in kind.lower() else "prmaterial"
        else:
            module = "document"
        hist = clean(r["itemhistory"])
        add(module, {
            "filename": raw_url(r["filename"]), "youtubeid": clean(r["youtubeid"]),
            "vimeoid": clean(r["vimeoid"]), "format": clean(r["format"]),
            "source": "UPFI Archival Collections", "identifier": clean(r["identifier"]),
            "title": clean(r["title"]), "object_type": kind, "analog_digital": "Analog",
            "creator": clean(r["creator"]), "date": clean(r["date"]), "language": clean(r["language"]),
            "description": clean(r["description"]), "contents": clean(r["contents"]),
            "subject": clean(r["subject"]), "extent": clean(r["extent"]), "level": clean(r["level"]),
            "series": series, "subseries": sub, "shelf_location": clean(r["location"]),
            "access": clean(r["access"]), "rights": clean(r["rights"]),
            "rightsstatement": clean(r["rightsstatement"]),
            "record_history": "; ".join(x for x in [hist, "Imported from upfifilmarchives/archivalcollections (%s)" % clean(r["objectid"])] if x),
        })

    w = csv.DictWriter(sys.stdout, fieldnames=COLUMNS, lineterminator="\n")
    w.writeheader()
    for rec in out:
        rec["subject"] = merge_subjects(rec.get("subject", ""))
        rec["lcsh_subject"] = merge_subjects(rec.get("lcsh_subject", ""))
        w.writerow({k: rec.get(k, "") for k in COLUMNS})
    print({k: v for k, v in counters.items() if v}, file=sys.stderr)


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
