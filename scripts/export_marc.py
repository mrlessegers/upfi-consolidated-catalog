#!/usr/bin/env python3
"""Export _data/upfi-catalog.csv to MARCXML (stdlib only) and, if pymarc is installed, binary .mrc.
Usage: python3 scripts/export_marc.py   -> marc/upfi.xml, marc/upfi.mrc, marc/report.txt
Redaction: internal fields never exported; non-Public records also lose free-text description/notes."""
import csv, re, os, sys
from xml.sax.saxutils import escape
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORG = "University of the Philippines Film Institute"
ORGCODE = "PhUPFI"  # placeholder: replace with the MARC/NUC org code once assigned
NEVER = ["internal_note","curatorial_remarks","condition","conservation","provenance","owner","record_history"]
SENSITIVE_EXTRA = ["description","contents","transcript","notes","location","participants","related_person"]
# module/format -> (leader06, 337, 338 term, 338 code)
CARRIER = {
 "umatic":("g","video","videocassette","vf"),"vhs":("g","video","videocassette","vf"),
 "betamax":("g","video","videocassette","vf"),"poster":("k","unmediated","sheet","nb"),
 "still":("k","unmediated","sheet","nb"),"prmaterial":("t","unmediated","sheet","nb"),
 "document":("t","unmediated","sheet","nb"),"digital":("m","computer","online resource","cr")}
ROLE = {"cast member":"act","crew":"prf","director":"drt","producer":"pro","cinematographer":"cng","editor":"flm","writer":"aut"}
def sp(v): return [x.strip() for x in (v or "").split(";") if x.strip()]
def flip(n):
    n=re.sub(r"\s*\(.*?\)","",n).strip()
    return n if "," in n or " " not in n else ", ".join([n.rsplit(" ",1)[1], n.rsplit(" ",1)[0]])
def uri(s):
    m=re.match(r"(.*?)\s*<(.+?)>$",s); return (m.group(1),m.group(2)) if m else (s,None)
def lang(s): return {"english":"eng","filipino":"fil","spanish":"spa","tagalog":"tgl"}.get(s.lower(),"und")
def edtf008(d):
    m=re.match(r"^(\d{4})(?:-(\d\d)(?:-(\d\d))?)?$",d or "")
    if not m: return "n","    ","    "
    return ("e",m.group(1),(m.group(2) or "  ")+(m.group(3) or "  ")) if m.group(3) else ("s",m.group(1),"    ")
def build(r, warn):
    pub = r["classification"]=="Public"
    for k in NEVER+([] if pub else SENSITIVE_EXTRA): r[k]=""
    lead,c337,c338,c338c = CARRIER.get(r["module"],("g","video","videocassette","vf"))
    t,d1,d2 = edtf008(r["date"])
    if t=="n": warn.append(f"{r['objectid']}: date '{r['date']}' not usable for 008")
    ctry={"philippines":"ph "}.get(r["country"].lower(),"xx ")
    langs=sp(r["language"]); l0=lang(langs[0]) if langs else "und"
    cf={"001":r["objectid"],"003":ORGCODE,
        "008":"000000"+t+d1.ljust(4)+d2.ljust(4)+ctry.ljust(3)+" "*17+l0+" d"}
    df=[]  # (tag,i1,i2,[(code,val)])
    def add(tag,i1,i2,subs):
        subs=[(c,v) for c,v in subs if v]
        if subs: df.append((tag,i1,i2,subs))
    add("035"," "," ",[("a",f"({ORGCODE}){r['objectid']}")])
    if r["identifier"]: add("024","8"," ",[("a",r["identifier"])])
    for c in sp(r["language"]): add("041"," "," ",[("a",lang(c))])
    names=sp(r["creator"]); 
    if names: add("100","1"," ",[("a",flip(names[0])),("e","creator"),("4","cre")]); names=names[1:]
    title=r["title"] or "[Untitled]"
    add("245","1" if names or df and any(x[0]=="100" for x in df) else "0","0",[("a",title)])
    if r["alternative"]: add("246","3"," ",[("a",r["alternative"])])
    add("264"," ","1",[("c",r["date"])]) if r["date"] and not r["publisher"] else add("264"," ","1",[("a",r["pub_place"]),("b",r["publisher"]),("c",r["date"])])
    add("300"," "," ",[("a",r["extent"] or "1 "+c338),("b","sound" if r["sound"]=="Sound" else ""),("b",r["color"].lower() if r["color"] else "")])
    add("306"," "," ",[("a",re.sub(r"^0?(\d+):(\d\d):(\d\d)$",lambda m:m.group(1).zfill(2)+m.group(2)+m.group(3),r["run_time"]))])
    add("336"," "," ",[("a","two-dimensional moving image" if lead=="g" else "text" if lead=="t" else "still image"),("b","tdi" if lead=="g" else "txt" if lead=="t" else "sti"),("2","rdacontent")])
    add("337"," "," ",[("a",c337),("b",{"video":"v","unmediated":"n","computer":"c"}[c337]),("2","rdamedia")])
    add("338"," "," ",[("a",c338),("b",c338c),("2","rdacarrier")])
    add("344"," "," ",[("a","analog" if r["analog_digital"]=="Analog" else "digital" if r["analog_digital"] else "")])
    add("346"," "," ",[("b",r["broadcast_standard"])])
    add("490","0"," ",[("a",r["series"])])
    for k,tag in (("description","520"),("contents","505")): add(tag," "," ",[("a",r[k])])
    if r["rights"]: add("540"," "," ",[("a",r["rights"]),("u",r["rightsstatement"])])
    add("506"," "," ",[("a",r["access"])])
    add("511","1"," ",[("a","; ".join(re.sub(r"\s*\(.*?\)","",x) for x in sp(r["cast"])))])
    add("508"," "," ",[("a",r["crew"])])
    add("546"," "," ",[("a","; ".join(langs))])
    for s in sp(r["lcsh_subject"]):
        p=s.split("--"); add("650"," ","0",[("a",p[0])]+[("x" if i==0 else "z" if re.search(r"Philippines|\(",q) else "y" if re.search(r"\d{3}",q) else "x",q) for i,q in enumerate(p[1:])])
    for s in sp(r["subject"]): add("653"," "," ",[("a",s)])
    for g in sp(r["genre"])+sp(r["form"]): add("655"," ","7",[("a",g),("2","lcgft")])
    if r["object_type_aat"]: add("655"," ","7",[("a",r["object_type_aat"]),("2","aat")])
    for n in names+sp(r["contributor"]): add("700","1"," ",[("a",flip(n))])
    for lab,u in map(uri,sp(r["lc_authorities"])):
        if u and "id.loc.gov/authorities" in u: add("700","1"," ",[("a",flip(lab)),("0",u)])
    for rec in sp(r["related_records"]): add("787","0","8",[("i","Related record:"),("w",f"({ORGCODE}){rec}")])
    add("852"," "," ",[("a",ORG),("b",ORGCODE),("h",r["shelf_location"]),("p",r["objectid"])])
    base="https://mrlessegers.github.io/upfi-consolidated-catalog/items/"
    add("856","4","2",[("u",base+r["objectid"]+".html"),("z","Catalog record")])
    return lead,cf,df
def mrk(lead,cf,df):
    o=[f"=LDR  00000n{lead}m a2200000 i 4500"]+[f"={t}  {v}" for t,v in sorted(cf.items())]
    for t,a,b,sub in sorted(df,key=lambda x:x[0]):
        o.append(f"={t}  {a.replace(' ','\\')}{b.replace(' ','\\')}"+"".join(f"${c}{v}" for c,v in sub))
    return "\n".join(o)
def parse_mrk(text):
    """Parse MarcEdit-style mnemonic text -> (leader06, control dict, datafields)."""
    lead,cf,df="g",{},[]
    for ln in text.splitlines():
        m=re.match(r"^=(LDR|\d{3})  (.*)$",ln.rstrip())
        if not m: continue
        t,rest=m.groups()
        if t=="LDR": lead=rest[6:7] or "g"
        elif t<"010": cf[t]=rest
        else:
            ind=rest[:2].replace("\\"," ").ljust(2)
            subs=[(x[0],x[1:]) for x in rest[2:].split("$")[1:] if x]
            df.append((t,ind[0],ind[1],subs))
    return lead,cf,df
def xml(lead,cf,df):
    o=['<record>',f'<leader>00000n{lead}m a2200000 i 4500</leader>']
    o+= [f'<controlfield tag="{t}">{escape(v)}</controlfield>' for t,v in sorted(cf.items())]
    for t,a,b,s in sorted(df,key=lambda x:x[0]):
        o.append(f'<datafield tag="{t}" ind1="{a}" ind2="{b}">'+"".join(f'<subfield code="{c}">{escape(v)}</subfield>' for c,v in s)+'</datafield>')
    return "\n".join(o+['</record>'])
def main():
    rows=list(csv.DictReader(open(os.path.join(ROOT,"_data/upfi-catalog.csv"),encoding="utf-8")))
    rows=[r for r in rows if r["access"]!="Sample record" or True]
    warn=[];recs=[];js={}
    for r in rows:
        g=build(dict(r),warn); gen=mrk(*g); ov=(r.get("marc_record") or "").strip()
        js[r["objectid"]]={"marc":ov or gen,"edited":bool(ov)}
        if ov: js[r["objectid"]]["generated"]=gen; g=parse_mrk(ov)
        recs.append(g)
    import json; json.dump(js,open(os.path.join(ROOT,"marc/records.json"),"w",encoding="utf-8") if os.makedirs(os.path.join(ROOT,"marc"),exist_ok=True) is None else None,ensure_ascii=False)
    os.makedirs(os.path.join(ROOT,"marc"),exist_ok=True)
    with open(os.path.join(ROOT,"marc/upfi.xml"),"w",encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<collection xmlns="http://www.loc.gov/MARC21/slim">\n'+"\n".join(xml(*x) for x in recs)+"\n</collection>\n")
    open(os.path.join(ROOT,"marc/report.txt"),"w").write(f"{len(recs)} records\n{len(warn)} warnings\n"+"\n".join(warn)+"\n")
    try:
        import pymarc
        pymarc.map_xml(lambda r: None, os.path.join(ROOT,"marc/upfi.xml"))  # validity check
        w=pymarc.MARCWriter(open(os.path.join(ROOT,"marc/upfi.mrc"),"wb"))
        pymarc.map_xml(w.write, os.path.join(ROOT,"marc/upfi.xml")); w.close()
    except ImportError: print("pymarc not installed: wrote MARCXML only")
    print(len(recs),"records,",len(warn),"warnings")
main()
