/* Builds a MARC 21 record (MarcEdit mnemonic text) from a catalog row, in the browser.
 * Mirror of scripts/export_marc.py: keep the two in step. Only runs for signed-in catalogers. */
(function () {
  var ORG = "University of the Philippines Film Institute", ORGCODE = "PhUPFI";
  var NEVER = ["internal_note", "curatorial_remarks", "condition", "conservation", "provenance", "owner", "record_history"];
  var SENS = ["description", "contents", "transcript", "notes", "location", "participants", "related_person"];
  var V = { g: ["video", "videocassette", "vf"], k: ["unmediated", "sheet", "nb"], t: ["unmediated", "sheet", "nb"], m: ["computer", "online resource", "cr"] };
  var CARRIER = { umatic: "g", vhs: "g", betamax: "g", poster: "k", still: "k", prmaterial: "t", document: "t", digital: "m" };
  var MEDIA = { video: "v", unmediated: "n", computer: "c" };
  var LANG = { english: "eng", filipino: "fil", spanish: "spa", tagalog: "tgl" };
  function sp(v) { return String(v || "").split(";").map(function (x) { return x.trim(); }).filter(Boolean); }
  function flip(n) {
    n = n.replace(/\s*\(.*?\)/g, "").trim();
    if (n.indexOf(",") > -1 || n.indexOf(" ") < 0) { return n; }
    var i = n.lastIndexOf(" "); return n.slice(i + 1) + ", " + n.slice(0, i);
  }
  function clean(v) { return String(v == null ? "" : v).replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim(); }
  function pad(s, n) { s = String(s); while (s.length < n) { s += " "; } return s; }
  function generate(r0) {
    var r = Object.assign({}, r0), pub = r.classification === "Public", warn = [];
    NEVER.concat(pub ? [] : SENS).forEach(function (k) { r[k] = ""; });
    var lead = CARRIER[r.module] || "g", c = V[lead] || V.g;
    var m = /^(\d{4})(?:-(\d\d)(?:-(\d\d))?)?$/.exec(r.date || ""), t = "n", d1 = "    ", d2 = "    ";
    if (m) { d1 = m[1]; if (m[3]) { t = "e"; d2 = m[2] + m[3]; } else { t = "s"; } }
    var ctry = (r.country || "").toLowerCase() === "philippines" ? "ph " : "xx ";
    var langs = sp(r.language), l0 = langs.length ? (LANG[langs[0].toLowerCase()] || "und") : "und";
    var f008 = "000000" + t + pad(d1, 4) + pad(d2, 4) + ctry + pad("", 17) + l0 + " d";
    Object.keys(r).forEach(function (k) { r[k] = clean(r[k]); });
    var out = ["=LDR  00000n" + lead + "m a2200000 i 4500", "=001  " + r.objectid, "=003  " + ORGCODE, "=008  " + f008], df = [];
    function add(tag, i, subs) {
      subs = subs.filter(function (s) { return s[1]; });
      if (subs.length) { df.push([tag, i, subs]); }
    }
    add("024", "8\\", [["a", r.identifier]]);
    add("035", "\\\\", [["a", "(" + ORGCODE + ")" + r.objectid]]);
    langs.forEach(function (l) { add("041", "\\\\", [["a", LANG[l.toLowerCase()] || "und"]]); });
    var names = sp(r.creator), has100 = names.length > 0;
    if (has100) { add("100", "1\\", [["a", flip(names[0])], ["e", "creator"], ["4", "cre"]]); names = names.slice(1); }
    add("245", (has100 ? "1" : "0") + "0", [["a", r.title || "[Untitled]"]]);
    add("246", "3\\", [["a", r.alternative]]);
    add("264", "\\1", r.publisher ? [["a", r.pub_place], ["b", r.publisher], ["c", r.date]] : [["c", r.date]]);
    add("300", "\\\\", [["a", r.extent || ("1 " + c[1])], ["b", r.sound === "Sound" ? "sound" : ""], ["b", (r.color || "").toLowerCase()]]);
    add("306", "\\\\", [["a", String(r.run_time || "").replace(/^0?(\d+):(\d\d):(\d\d)$/, function (x, h, mi, s) { return ("0" + h).slice(-2) + mi + s; })]]);
    add("336", "\\\\", [["a", lead === "g" ? "two-dimensional moving image" : lead === "t" ? "text" : "still image"], ["b", lead === "g" ? "tdi" : lead === "t" ? "txt" : "sti"], ["2", "rdacontent"]]);
    add("337", "\\\\", [["a", c[0]], ["b", MEDIA[c[0]]], ["2", "rdamedia"]]);
    add("338", "\\\\", [["a", c[1]], ["b", c[2]], ["2", "rdacarrier"]]);
    add("344", "\\\\", [["a", r.analog_digital === "Analog" ? "analog" : r.analog_digital ? "digital" : ""]]);
    add("346", "\\\\", [["b", r.broadcast_standard]]);
    add("490", "0\\", [["a", r.series]]);
    add("520", "\\\\", [["a", r.description]]);
    add("505", "\\\\", [["a", r.contents]]);
    if (r.rights) { add("540", "\\\\", [["a", r.rights], ["u", r.rightsstatement]]); }
    add("506", "\\\\", [["a", r.access]]);
    add("511", "1\\", [["a", sp(r.cast).map(function (x) { return x.replace(/\s*\(.*?\)/g, ""); }).join("; ")]]);
    add("508", "\\\\", [["a", r.crew]]);
    add("546", "\\\\", [["a", langs.join("; ")]]);
    sp(r.lcsh_subject).forEach(function (s) {
      var p = s.split("--"), subs = [["a", p[0]]];
      p.slice(1).forEach(function (q) { subs.push([/Philippines|\(/.test(q) ? "z" : /\d{3}/.test(q) ? "y" : "x", q]); });
      add("650", "\\0", subs);
    });
    sp(r.subject).forEach(function (s) { add("653", "\\\\", [["a", s]]); });
    sp(r.genre).concat(sp(r.form)).forEach(function (g) { add("655", "\\7", [["a", g], ["2", "lcgft"]]); });
    if (r.object_type_aat) { add("655", "\\7", [["a", r.object_type_aat], ["2", "aat"]]); }
    names.concat(sp(r.contributor)).forEach(function (n) { add("700", "1\\", [["a", flip(n)]]); });
    sp(r.related_records).forEach(function (x) { add("787", "08", [["i", "Related record:"], ["w", "(" + ORGCODE + ")" + x]]); });
    add("852", "\\\\", [["a", ORG], ["b", ORGCODE], ["h", r.shelf_location], ["p", r.objectid]]);
    add("856", "42", [["u", "https://mrlessegers.github.io/upfi-consolidated-catalog/item.html?id=" + r.objectid], ["z", "Catalog record"]]);
    df.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
    df.forEach(function (f) { out.push("=" + f[0] + "  " + f[1] + f[2].map(function (s) { return "$" + s[0] + s[1]; }).join("")); });
    return out.join("\n");
  }
  window.UPFIMarc = { generate: generate };
})();
