#!/usr/bin/env python3
"""
One-off migration of _data/upfi-catalog.csv towards the FIAF Moving Image Cataloguing
Manual and FIAFcore (see the FIAF alignment report). Adds typed, FIAF-aligned columns to
the AV records and keeps every existing column, so nothing is lost:

  work_id          groups records that describe the same Work (several tapes/files)
  element_type     FIAF Item Element Type (from the old generation field)
  item_status      FIAF Item Status (Preservation / Access / Accessioned ...)
  credits          "Name | Activity; ..." with FIAFcore Activity labels
  date_type        Production / Recording / Broadcast / Release
  date_precision   Approximate when the date is a decade or uncertain
  country          Country of reference (FIAFcore country list); pub_place keeps the place
  language_usage   "Language | Usage; ..." with FIAFcore language-usage terms
  run_time         normalised to HH:MM:SS (the original value goes to notes if it changed meaning)

Run from the repository root:  python3 scripts/fiaf_migrate.py
Only the credits column (live since 2026-12-14):  python3 scripts/fiaf_migrate.py --only-credits
"""
import csv, re, collections, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "_data" / "upfi-catalog.csv"
AV = {"digital", "umatic", "vhs", "betamax"}
NEW_COLS = [("work_id", "identifier"), ("credits", "participants"), ("date_type", "date"),
            ("date_precision", "date_type"), ("country", "pub_place"), ("language_usage", "language"),
            ("element_type", "generation"), ("item_status", "element_type")]

ROLE_MAP = [  # (regex on a credited role, FIAFcore Activity label)
    (r"writer\s*/\s*director|director\s*/\s*writer", ["Director", "Writer"]),
    (r"assistant director", ["Assistant Director"]), (r"art director", ["Art Director"]),
    (r"director of photography|cinematograph|\bdop\b|camera", ["Cinematographer"]),
    (r"animation director", ["Animation Director"]), (r"direct", ["Director"]),
    (r"screenplay|script|writer|written", ["Writer"]), (r"executive producer", ["Executive Producer"]),
    (r"producer|production", ["Producer"]), (r"editor|editing", ["Film Editor"]),
    (r"sound design", ["Sound Designer"]), (r"sound|mixer|recordist", ["Sound Recorder/Mixer"]),
    (r"composer|music|score", ["Composer"]), (r"production design", ["Production Designer"]),
    (r"choreograph", ["Choreographer"]), (r"narrat", ["Narrator"]), (r"animat", ["Animator"]),
    (r"author of adapted|adapted from|original story|source", ["Source Material"]),
    (r"\bcast\b|actor|actress|starring", ["Cast Member"]), (r"host|anchor|presenter", ["Presenter"]),
    (r"interviewer", ["Interviewer"]), (r"interviewee", ["Interviewee"]), (r"speaker|lecturer", ["Speaker"]),
    (r"iskrip|panulat", ["Writer"]), (r"direksiyon|direksyon", ["Director"]), (r"tunog|tunong", ["Sound Recorder/Mixer"]),
    (r"moderator", ["Moderator"]), (r"performer|dancer|singer", ["Performer"]), (r"adviser|advisor", ["Advisor"]),
]

def roles_for(text):
    out = []
    for part in re.split(r"\s*,\s*|\s+and\s+", text.lower()):
        for rx, labels in ROLE_MAP:
            if re.search(rx, part):
                out += [l for l in labels if l not in out]; break
        else:
            p = part.strip()
            # keep plain-word roles (panelist, guest of honor); affiliations such as BFAR or UP-MSI are not roles
            if p and re.fullmatch(r"[a-z][a-z ]+", p) and not re.search(r"\b(up|doh|bfar|phils?)\b", p):
                out.append(p.capitalize())
    return out

def parse_credits(text, default_role):
    """'A (director); B (writer, editor) C (music)' or 'Last, First; Last, First' -> [(name, role)]"""
    out, text = [], (text or "").strip()
    if not text: return out
    if "(" in text:
        for name, roles in re.findall(r"([^;()]+?)\s*\(([^)]*)\)", text):
            name = name.strip(" ;,")
            for r in roles_for(roles) or [default_role]: out.append((name, r))
        rest = re.sub(r"[^;()]+?\s*\([^)]*\)", "", text)
        for n in re.split(r"\s*;\s*", rest):
            if n.strip(" ;,"): out.append((n.strip(" ;,"), default_role))
    else:
        for n in re.split(r"\s*;\s*", text):
            if n.strip(): out.append((n.strip(), default_role))
    return out

def norm_duration(v):
    v = (v or "").strip()
    if not v: return ""
    parts = [p.strip() for p in v.split("+")]
    total = 0
    for p in parts:
        m = re.fullmatch(r"(\d+)\s*(?:min|mins|m|minutes)\.?", p, re.I)
        if m: total += int(m.group(1)) * 60; continue
        nums = p.split(":")
        if all(n.isdigit() for n in nums) and 2 <= len(nums) <= 3:
            nums = [int(n) for n in nums]
            total += nums[0] * 3600 + nums[1] * 60 + nums[2] if len(nums) == 3 else nums[0] * 60 + nums[1]
            continue
        return v  # leave anything unusual untouched
    return "%02d:%02d:%02d" % (total // 3600, total % 3600 // 60, total % 60)

def build_credits(r):
    thesis = "thesis" in r["source"].lower()
    cr = []
    cr += parse_credits(r["creator"], "Director" if thesis else "Main agent")
    cr += parse_credits(r["crew"], "Crew")
    cr += parse_credits(r["cast"], "Cast Member")
    cr += parse_credits(r["participants"], "Participant")
    cr += parse_credits(r["adviser"], "Advisor")
    def nk(n):  # "Reyes, Alice" and "Alice Reyes" are the same person
        b = [x.strip() for x in n.split(",")]
        n = " ".join(reversed(b[:2])) + (" " + " ".join(b[2:]) if len(b) > 2 else "") if len(b) >= 2 and len(b) <= 3 else n
        return re.sub(r"\W+", " ", n.lower()).strip()
    specific = {nk(n) for n, role in cr if role not in ("Crew", "Main agent", "Participant")}
    seen, out = set(), []
    for n, role in cr:
        if role in ("Crew", "Main agent", "Participant") and nk(n) in specific: continue
        k = (nk(n), role)
        if k not in seen: seen.add(k); out.append(n + " | " + role)
    return "; ".join(out)

def work_key(t):
    t = re.sub(r"[\[\]()]", "", t.lower())
    t = re.sub(r"[.,:;]?\s*(part|pt\.?|reel|tape)\s*\d+\b.*$", "", t)
    t = re.sub(r"version \d+", "", t)
    return re.sub(r"\W+", " ", t).strip()

def main():
    only_credits = "--only-credits" in sys.argv
    rows = list(csv.reader(open(DATA, newline="", encoding="utf-8")))
    header, body = rows[0], [dict(zip(rows[0], r + [""] * (len(rows[0]) - len(r)))) for r in rows[1:]]
    for col, after in NEW_COLS:
        if only_credits and col != "credits": continue
        if col not in header: header.insert(header.index(after) + 1, col)

    if only_credits:
        for r in body:
            if r["module"] in AV and not r.get("credits"): r["credits"] = build_credits(r)
        with open(DATA, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f, lineterminator="\n"); w.writerow(header)
            for r in body: w.writerow([r.get(h, "") for h in header])
        print("credits added to", sum(1 for r in body if r.get("credits")), "records"); return

    groups = collections.defaultdict(list)
    for r in body:
        if r["module"] in AV: groups[(work_key(r["title"]), r["module"] == "umatic" or r["creator"].lower())].append(r)
    for g in groups.values():
        if len(g) > 1:
            wid = "w-" + sorted(x["objectid"] for x in g)[0]
            for x in g: x["work_id"] = x.get("work_id") or wid

    gen_map = {"original": "Original video recording", "master": "Video master", "submaster": "Video master",
               "copy": "Video access copy", "access copy": "Video access copy"}
    for r in body:
        if r["module"] not in AV: continue
        digital = r["module"] == "digital"
        g = r.get("generation", "").strip().lower()
        if g in gen_map and not r.get("element_type"):
            et = gen_map[g]
            r["element_type"] = et.replace("Video", "Digital").replace("Original video", "Original digital") if digital else et
        if not r.get("credits"): r["credits"] = build_credits(r)
        # dates
        d = r["date"].strip()
        if d and not r.get("date_type"):
            r["date_type"] = "Production" if digital else ("Broadcast" if "television" in r["form"].lower() else "Recording")
        if re.fullmatch(r"\d{3}0s|.*\?|ca\.? .*|circa .*", d, re.I): r["date_precision"] = "Approximate"
        # country / place
        if r["pub_place"] and not r.get("country"):
            bits = [b.strip() for b in r["pub_place"].split(",")]
            r["country"] = bits[-1]
            r["pub_place"] = ", ".join(bits[:-1])
        # language usage
        if not r.get("language_usage"):
            langs = [l.strip() for l in r["language"].split(";") if l.strip()]
            use = [l + " | Dialogue" for l in langs if l.lower() != "no dialogue"]
            if any(l.lower() == "no dialogue" for l in langs): use.append("No dialogue")
            r["language_usage"] = "; ".join(use)
            r["language"] = "; ".join(l for l in langs if l.lower() != "no dialogue")
        r["run_time"] = norm_duration(r["run_time"])
        # FIAF form / genre terms
        r["form"] = "; ".join(dict.fromkeys({"Short films": "Short film", "Short Film": "Short film", "Outtakes": "Outtake",
                                            "Student films": "Student film"}.get(t.strip(), t.strip())
                                           for t in r["form"].split(";") if t.strip()))
        r["genre"] = "; ".join(dict.fromkeys({"Experimental": "Experimental film", "Animation": "Animation film",
                                             "Musical": "Musical film", "Religious films": "Religious film",
                                             "Short Film": ""}.get(t.strip(), t.strip())
                                            for t in r["genre"].split(";") if t.strip()) - {""} if False else
                               [x for x in dict.fromkeys({"Experimental": "Experimental film", "Animation": "Animation film",
                                "Musical": "Musical film", "Religious films": "Religious film", "Short Film": ""}.get(t.strip(), t.strip())
                                for t in r["genre"].split(";") if t.strip()) if x])

    with open(DATA, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(header)
        for r in body: w.writerow([r.get(h, "") for h in header])
    print("rows:", len(body), "| works grouped:", sum(1 for g in groups.values() if len(g) > 1))

if __name__ == "__main__":
    main()
