"""
Convert the team spreadsheet into data.js for the atlas viewer.

  1. In Google Sheets: File > Download > Microsoft Excel (.xlsx)
  2. Put the file in this folder (next to index.html)
  3. Run:  python make_data.py "Computer_Art_Data_reviewed.xlsx"

Needs:  pip install pandas openpyxl
Images: put them in ./images, named by entry ID (e.g. CA-1965-p10-01.jpg).
"""
import json, os, re, sys
import pandas as pd

IMAGE_FOLDER = "images"
IMAGE_EXTS = (".jpg", ".jpeg", ".png", ".webp")
ALIASES = {"institution / company": "institution", "coding language": "coding_language",
           "v&a": "vam", "v&a_records": "vam_records"}
SKIP_NAMES = {"", "unknown", "illegible"}
warnings = []


SMALL_WORDS = {"a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"}


def title_case_if_all_caps(text):
    """'CUBIC FIGURES' -> 'Cubic Figures'. Text that isn't all caps is returned unchanged."""
    if not any(ch.isalpha() for ch in text) or text != text.upper():
        return text
    words = text.lower().split(" ")
    def fix(i, w):
        if re.fullmatch(r"[ivx]+", w):          # Roman numerals stay capitalized: FOSSIL II -> Fossil II
            return w.upper()
        if i and w in SMALL_WORDS:
            return w
        return w[:1].upper() + w[1:]
    return " ".join(fix(i, w) for i, w in enumerate(words))


def read_tab(xlsx, tab):
    try:
        df = pd.read_excel(xlsx, sheet_name=tab, dtype=str)
    except ValueError:
        return []
    df.columns = [ALIASES.get(c.strip().lower(), c.strip().lower()) for c in df.columns]
    df = df.fillna("").apply(lambda c: c.str.strip())
    return df[(df != "").any(axis=1)].to_dict(orient="records")


def split(text, pattern=r";"):
    return [p.strip() for p in re.split(pattern, text or "") if p.strip()]


def long_credits(rows):
    """Accept one-row-per-person credits, or the older name_01/person_01_id layout."""
    if not rows or "name_01" not in rows[0]:
        return rows
    out = []
    for r in rows:
        for k in ("01", "02", "03"):
            if r.get(f"name_{k}"):
                out.append({"entry_id": r["entry_id"], "name": r[f"name_{k}"],
                            "role_printed": r.get("role_printed", ""), "role": r.get("role", ""),
                            "person_id": r.get(f"person_{k}_id", "")})
    return out


def main():
    if len(sys.argv) < 2:
        sys.exit('Usage: python make_data.py "your_spreadsheet.xlsx"')
    xlsx = sys.argv[1]
    entries = read_tab(xlsx, "Entries")
    credits = long_credits(read_tab(xlsx, "Credits"))
    people = read_tab(xlsx, "People")
    insts = read_tab(xlsx, "Institutions")

    # --- display titles: ALL-CAPS titles become title case (printed form kept as title_printed) ---
    for e in entries:
        e["title_printed"] = e.get("title", "")
        e["title"] = title_case_if_all_caps(e["title_printed"])

    # --- images: find a file named by entry ID ---
    files = {}
    if os.path.isdir(IMAGE_FOLDER):
        for f in os.listdir(IMAGE_FOLDER):
            stem, ext = os.path.splitext(f)
            if ext.lower() in IMAGE_EXTS:
                files[stem] = f
    for e in entries:
        e["image_file"] = files.get(e["entry_id"], e["entry_id"] + ".jpg")
        if files and e["entry_id"] not in files:
            warnings.append(f"no image found for {e['entry_id']}")

    # --- institutions: map every printed form to one name ---
    canon, inst_type = {}, {}
    for i in insts:
        name = i.get("institution", "")
        inst_type[name] = i.get("type", "unknown")
        for v in split(i.get("institution_printed", "")) or [name]:
            canon[v] = name
    for e in entries:
        e["institutions"] = []
        for part in split(e.get("institution", "")):
            if part in SKIP_NAMES:
                continue
            if part not in canon:
                warnings.append(f"{e['entry_id']}: institution '{part}' is not in the Institutions tab")
            e["institutions"].append(canon.get(part, part))

    # --- equipment: standardized names if present, otherwise split the printed text ---
    for e in entries:
        if e.get("equipment_std"):
            e["equipment_list"] = split(e["equipment_std"])
        else:
            e["equipment_list"] = [p for p in split(e.get("equipment", ""), r"[;,/]| and ")
                                   if p.lower() not in SKIP_NAMES | {"plotter", "computer"}]

    # --- credits and people ---
    entry_ids = {e["entry_id"] for e in entries}
    names_by_id = {}
    for p in people:
        if p.get("person_id") in names_by_id and names_by_id[p["person_id"]] != p.get("name"):
            warnings.append(f"person_id {p['person_id']} is used for both '{names_by_id[p['person_id']]}' and '{p['name']}'")
        names_by_id[p.get("person_id")] = p.get("name")
    clean = []
    for c in credits:
        if c.get("name", "").lower() in SKIP_NAMES:
            continue
        if c["entry_id"] not in entry_ids:
            warnings.append(f"credit for '{c['name']}' points to unknown entry_id '{c['entry_id']}' (left out)")
            continue
        if not c.get("person_id"):
            c["person_id"] = "name:" + c["name"]          # before the merge: fall back to the printed name
        if c["person_id"] not in names_by_id:
            people.append({"person_id": c["person_id"], "name": c["name"]})
            names_by_id[c["person_id"]] = c["name"]
        clean.append(c)

    # --- people: public archive fields only (gender and research notes stay in the spreadsheet) ---
    ARCHIVES = ["vam", "compart", "ragnar_digital", "dam"]

    def count(v):
        try:
            return int(float(v))
        except (TypeError, ValueError):
            return None                                 # blank = not checked yet

    credited = {c["person_id"] for c in clean}
    public_people = []
    for p in people:
        if p.get("person_id") not in credited:          # e.g. merged duplicates with no credits
            continue
        records = {a: count(p.get(f"{a}_records")) for a in ARCHIVES}
        checked = [n for n in records.values() if n is not None]
        wikidata = p.get("wikidata", "")
        public_people.append({
            "person_id": p["person_id"],
            "name": p.get("name", ""),
            "name_variants": p.get("name_variants", ""),
            "wikidata": wikidata if re.fullmatch(r"Q\d+", wikidata or "") else "",
            "wikipedia": (p.get("wikipedia") or "").lower(),
            "records": records,
            "archive_total": sum(checked),
            "archives_found": sum(1 for n in checked if n > 0),
            "checked": bool(checked),
        })
    unchecked = [p["name"] for p in public_people if not p["checked"]]
    if unchecked:
        warnings.append(f"{len(unchecked)} people have no archive checks yet: {', '.join(unchecked[:5])}"
                        + ("..." if len(unchecked) > 5 else ""))

    data = {"entries": entries, "credits": clean, "people": public_people,
            "institutions": [{"institution": k, "type": v} for k, v in inst_type.items()]}
    with open("data.js", "w", encoding="utf-8") as f:
        f.write("// Generated by make_data.py. Edit the spreadsheet and rerun instead of editing this file.\n")
        f.write("window.ATLAS_DATA = " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n")

    for w in warnings:
        print("  warning:", w)
    print(f"Wrote data.js: {len(entries)} entries, {len(clean)} credits, {len(public_people)} people, "
          f"{len(inst_type)} institutions, {len(warnings)} warnings")


if __name__ == "__main__":
    main()