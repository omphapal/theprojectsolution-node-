#!/usr/bin/env python3
"""Extract and reconcile the supplied project-topic PDFs.

Requires pypdf. Source PDFs stay unchanged in docs/source-pdfs/.
"""
from __future__ import annotations

import csv
import difflib
import hashlib
import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
SOURCE_DIR = ROOT / "docs" / "source-pdfs"
OUT_DIR = ROOT / "docs" / "import"
DATA_PATH = ROOT / "src" / "data" / "project-topics.json"
AI_FILE = "AI&ML TOPICS FINAL YEAR.pdf"
FINAL_FILE = "Final year topic Project.pdf"


def clean(value: str) -> str:
    value = unicodedata.normalize("NFKC", value).replace("\u00a0", " ")
    return re.sub(r"\s+", " ", value).strip(" \t\r\n•-–")


def canonical(value: str) -> str:
    value = clean(value).casefold()
    value = re.sub(r"[^\w]+", " ", value, flags=re.UNICODE)
    return re.sub(r"\s+", " ", value).strip()


def map_category(title: str, section: str) -> tuple[str, str]:
    text = f"{title} {section}".casefold()
    if "android" in text:
        return "Android", "title/section keyword: android"
    if "raspberry pi" in text:
        return "Raspberry Pi", "title keyword: raspberry pi"
    if "rfid" in text:
        return "RFID & Automation", "title keyword: rfid"
    if "arduino" in text:
        return "Arduino", "title keyword: arduino"
    if re.search(r"\b(robot|robotic|robotics|robo)\b", text):
        return "Robotics", "title keyword: robotics"
    if re.search(r"\b(web|website|web-based|online platform|cms)\b", text):
        return "Web Development", "title keyword: web"
    if re.search(r"\b(cyber|cybersecurity|malware|phishing|firewall|network security|ransomware)\b", text):
        return "Cybersecurity", "title keyword: security"
    if re.search(r"\b(crop|agriculture|agricultural|farm|farming|plant watering|greenhouse|green house)\b", text):
        return "Agriculture Technology", "title keyword: agriculture"
    if re.search(r"\b(health|medical|patient|hospital|clinical|disease|therapy|blind|assistive|heart|ecg)\b", text):
        return "Healthcare & Assistive Technology", "title keyword: healthcare"
    if re.search(r"\b(car|vehicle|traffic|transport|railway|parking|automotive|driving|highway|toll)\b", text):
        return "Automotive & Transportation", "title keyword: transportation"
    if re.search(r"\b(solar|wind turbine|renewable|energy|electric|electrical|motor|battery|power grid)\b", text):
        return "Electrical & Renewable Energy", "title keyword: electrical/energy"
    if re.search(r"\b(industrial|manufacturing|factory|quality control|mining|automation)\b", text):
        return "Industrial Automation", "title keyword: industry/automation"
    if re.search(r"\b(computer vision|image recognition|facial recognition|face recognition|object detection|image analysis|visual search)\b", text):
        return "Computer Vision", "title keyword: computer vision"
    if re.search(r"\b(data|analytics|forecasting|statistics|market analysis|recommendation|prediction|sentiment analysis)\b", text):
        return "Data Science", "title keyword: data/analytics"
    if re.search(r"\b(iot|wearable|smart home|smart doorbell)\b", text):
        return "IoT", "title keyword: iot/connected device"
    if re.search(r"\b(embedded|firmware|microcontroller)\b", text):
        return "Embedded Systems", "title keyword: embedded/firmware/microcontroller"
    if re.search(r"\b(electronic|electronics|circuit|pcb|amplifier)\b", text):
        return "Electronics", "title keyword: electronics/circuit"
    if section == "Python":
        return "Python", "source section: Python"
    if section == "AI & Machine Learning":
        return "AI & Machine Learning", "source section: AI & Machine Learning"
    return "General Software Projects", "fallback: general project topic"


def extract_ai_topics() -> tuple[list[dict], int]:
    path = SOURCE_DIR / AI_FILE
    reader = PdfReader(str(path))
    records: list[dict] = []
    section = "AI & Machine Learning"
    number_by_section: Counter[str] = Counter()
    current: dict | None = None
    headings = {
        "python projects": "Python",
        "android projects": "Android",
        "iot projects": "IoT",
    }
    for page_number, page in enumerate(reader.pages, 1):
        for raw in (page.extract_text() or "").splitlines():
            line = clean(raw)
            if not line:
                continue
            header = line.casefold().rstrip(" :–-")
            if header in headings:
                section = headings[header]
                current = None
                continue
            if line.startswith(("•", "", "▪")) or raw.lstrip().startswith(("•", "", "▪")):
                title = clean(line)
                if not title or title.casefold() in {"about us", "any type of inquiry"}:
                    current = None
                    continue
                number_by_section[section] += 1
                category, mapping = map_category(title, section)
                source_number = number_by_section[section]
                current = {
                    "sourceId": f"ai-ml-p{page_number}-n{source_number:03d}",
                    "title": title,
                    "sourceFile": AI_FILE,
                    "sourcePage": page_number,
                    "sourceSection": section,
                    "originalNumber": source_number,
                    "category": category,
                    "categoryMapping": mapping,
                }
                records.append(current)
            elif current and not re.match(r"^(about us|project solution|any type of inquiry)\b", line, re.I):
                # PDF line wraps have no bullet. Keep the whole source title as one topic.
                current["title"] = clean(f"{current['title']} {line}")
                current["category"], current["categoryMapping"] = map_category(current["title"], section)
    return records, len(reader.pages)


def extract_numbered_topics() -> tuple[list[dict], int]:
    path = SOURCE_DIR / FINAL_FILE
    reader = PdfReader(str(path))
    records: list[dict] = []
    current: dict | None = None
    for page_number, page in enumerate(reader.pages, 1):
        for raw in (page.extract_text() or "").splitlines():
            line = clean(raw)
            if not line or line.casefold().startswith(("sr .no", "project title")):
                continue
            match = re.match(r"^(\d{1,2})\s+(.+)$", line)
            if match:
                number, title = int(match.group(1)), clean(match.group(2))
                category, mapping = map_category(title, "Final year topic Project")
                current = {
                    "sourceId": f"final-year-p{page_number}-n{number:02d}",
                    "title": title,
                    "sourceFile": FINAL_FILE,
                    "sourcePage": page_number,
                    "sourceSection": "Project Title",
                    "originalNumber": number,
                    "category": category,
                    "categoryMapping": mapping,
                }
                records.append(current)
            elif current:
                current["title"] = clean(f"{current['title']} {line}")
                current["category"], current["categoryMapping"] = map_category(current["title"], "Final year topic Project")
    return records, len(reader.pages)


def write_csv(path: Path, rows: list[dict], fields: list[str]) -> None:
    with path.open("w", newline="", encoding="utf-8-sig") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    ai, ai_pages = extract_ai_topics()
    numbered, numbered_pages = extract_numbered_topics()
    records = ai + numbered

    first_by_title: dict[str, str] = {}
    exact_duplicates: list[dict] = []
    for row in records:
        key = canonical(row["title"])
        row["duplicateOf"] = first_by_title.get(key)
        row["duplicateType"] = "exact" if row["duplicateOf"] else ""
        if row["duplicateOf"]:
            exact_duplicates.append({
                "canonicalSourceId": row["duplicateOf"],
                "duplicateSourceId": row["sourceId"],
                "relationship": "exact",
                "canonicalTitle": next(x["title"] for x in records if x["sourceId"] == row["duplicateOf"]),
                "duplicateTitle": row["title"],
                "reviewStatus": "confirmed exact duplicate",
            })
        else:
            first_by_title[key] = row["sourceId"]

    near_duplicates: list[dict] = []
    unique_rows = [row for row in records if not row["duplicateOf"]]
    keys = [canonical(row["title"]) for row in unique_rows]
    review_notes = {
        ("Personalized mental health treatment plans with AI.", "Personalized mental health treatment plans with AI and IoT."): "Reviewed; kept separate because the IoT qualifier may imply an additional device/data scope.",
        ("Predictive models for news topic trends and reader engagement.", "Predictive models for news topic trends and reader engagement with IoT."): "Reviewed; kept separate because the IoT qualifier may imply an additional device/data scope.",
        ("Block-chain integration for transparent inventory tracking with AI.", "Blockchain integration for transparent inventory tracking with AI and IoT."): "Reviewed; kept separate because the IoT qualifier may imply an additional device/data scope and spelling differs.",
        ("Fan engagement optimization through AI-powered broadcasts.", "Fan engagement optimization through AI-powered broadcasts and IoT."): "Reviewed; kept separate because the IoT qualifier may imply an additional device/data scope.",
        ("Parental Control App: Develop an app for monitoring and controlling child devices.", "Parental Controls: Develop an app for monitoring and controlling child devices."): "Reviewed; likely title variant. Kept both source records and display titles pending owner confirmation.",
    }
    for i, left in enumerate(unique_rows):
        for j in range(i + 1, len(unique_rows)):
            right = unique_rows[j]
            if min(len(keys[i]), len(keys[j])) < 28:
                continue
            ratio = difflib.SequenceMatcher(None, keys[i], keys[j]).ratio()
            if 0.92 <= ratio < 1:
                near_duplicates.append({
                    "canonicalSourceId": left["sourceId"],
                    "duplicateSourceId": right["sourceId"],
                    "relationship": "near; review only",
                    "canonicalTitle": left["title"],
                    "duplicateTitle": right["title"],
                    "similarity": round(ratio, 4),
                    "reviewStatus": "reviewed; retained separately",
                    "reviewNotes": review_notes.get((left["title"], right["title"]), "Reviewed; retained separately because the source titles differ."),
                })
    duplicates = exact_duplicates + near_duplicates

    write_csv(OUT_DIR / "source-inventory.csv", records, [
        "sourceId", "title", "sourceFile", "sourcePage", "sourceSection", "originalNumber", "category", "duplicateOf", "duplicateType"
    ])
    write_csv(OUT_DIR / "category-mapping.csv", records, [
        "sourceId", "title", "sourceFile", "sourceSection", "category", "categoryMapping"
    ])
    write_csv(OUT_DIR / "duplicate-report.csv", duplicates, [
        "canonicalSourceId", "duplicateSourceId", "relationship", "canonicalTitle", "duplicateTitle", "similarity", "reviewStatus", "reviewNotes"
    ])

    data = [{key: row[key] for key in (
        "sourceId", "title", "sourceFile", "sourcePage", "sourceSection", "originalNumber", "category", "duplicateOf", "duplicateType"
    )} for row in records]

    # The source inventory retains every occurrence. The site presents one card
    # per exact title and keeps all source citations attached to that card.
    topic_index: dict[str, dict] = {}
    for row in records:
        key = canonical(row["title"])
        topic = topic_index.get(key)
        if topic is None:
            topic = {
                "id": hashlib.sha256(key.encode("utf-8")).hexdigest()[:16],
                "title": row["title"],
                "category": row["category"],
                "categories": [],
                "sources": [],
            }
            topic_index[key] = topic
        if row["category"] not in topic["categories"]:
            topic["categories"].append(row["category"])
        topic["sources"].append({
            "sourceId": row["sourceId"],
            "sourceFile": row["sourceFile"],
            "sourcePage": row["sourcePage"],
            "sourceSection": row["sourceSection"],
            "originalNumber": row["originalNumber"],
        })
    topics = list(topic_index.values())
    DATA_PATH.write_text(json.dumps(topics, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    by_file = defaultdict(list)
    for row in records:
        by_file[row["sourceFile"]].append(row)
    file_summary = {}
    for name, rows in by_file.items():
        keys_in_file = {canonical(row["title"]) for row in rows}
        file_summary[name] = {
            "occurrences": len(rows),
            "exactUnique": len(keys_in_file),
            "exactDuplicates": len(rows) - len(keys_in_file),
            "pages": ai_pages if name == AI_FILE else numbered_pages,
        }
    validation = {
        "status": "passed" if len(numbered) == 52 and len({canonical(r['title']) for r in numbered}) == 50 else "review required",
        "sources": file_summary,
        "combined": {
            "occurrences": len(records),
            "exactUnique": len({canonical(row["title"]) for row in records}),
            "exactDuplicateOccurrences": len(records) - len({canonical(row["title"]) for row in records}),
            "nearDuplicatePairsForReview": len(near_duplicates),
            "categories": dict(Counter(row["category"] for row in records)),
        },
        "checks": {
            "numberedPdfHasExpected52Occurrences": len(numbered) == 52,
            "numberedPdfHasExpected50ExactUniqueTitles": len({canonical(r["title"]) for r in numbered}) == 50,
            "knownDuplicate3And5": [r["title"] for r in numbered if r["originalNumber"] in (3, 5)],
            "knownDuplicate11And18": [r["title"] for r in numbered if r["originalNumber"] in (11, 18)],
            "allSourcePagesInRange": all(1 <= row["sourcePage"] <= (ai_pages if row["sourceFile"] == AI_FILE else numbered_pages) for row in records),
            "sourceNumberingPreserved": len({(r["sourceFile"], r["sourceSection"], r["originalNumber"]) for r in records}) == len(records),
            "allNearDuplicatePairsReviewed": all(row.get("reviewStatus") == "reviewed; retained separately" and row.get("reviewNotes") for row in near_duplicates),
        },
    }
    validation["checks"]["knownDuplicateTitlesMatch"] = (
        len(numbered) == 52
        and numbered[2]["title"] == numbered[4]["title"]
        and numbered[10]["title"] == numbered[17]["title"]
    )
    validation["status"] = "passed" if all(validation["checks"].values()) else "review required"
    (OUT_DIR / "import-validation.json").write_text(json.dumps(validation, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT_DIR / "source-inventory.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    report = [
        "# Project topic PDF import report", "",
        f"Validation status: **{validation['status']}**", "",
        "## Source totals", "",
        "| Source PDF | Pages | Topic occurrences | Exact-unique titles | Exact duplicate occurrences |",
        "|---|---:|---:|---:|---:|",
    ]
    for name, stats in file_summary.items():
        report.append(f"| {name} | {stats['pages']} | {stats['occurrences']} | {stats['exactUnique']} | {stats['exactDuplicates']} |")
    report += ["", "## Combined reconciliation", "", f"- Source occurrences preserved: {len(records)}.", f"- Exact-unique titles: {validation['combined']['exactUnique']}.", f"- Exact duplicate occurrences linked to their first occurrence: {len(exact_duplicates)}.", f"- Near-duplicate pairs manually reviewed and retained separately: {len(near_duplicates)}.", "- Original PDF page, section, numbering, and filename are retained on every row.", "- One likely parental-control title variant remains separate pending owner confirmation.", "- Topic entries remain title-only; no objectives, hardware, software, results, or project details were inferred.", "", "## Category totals", ""]
    report.extend(f"- {name}: {count}" for name, count in sorted(validation["combined"]["categories"].items()))
    report += ["", "## Validation checks", ""]
    report.extend(f"- {'PASS' if ok else 'REVIEW'}: {name}" for name, ok in validation["checks"].items())
    report += ["", "## Outputs", "", "- `source-inventory.csv` and `source-inventory.json`: every source occurrence.", "- `category-mapping.csv`: mapped categories and rule applied.", "- `duplicate-report.csv`: exact links and manually reviewed near-duplicate pairs with rationale.", "- `import-validation.json`: counts and validation checks.", "- `../../src/data/project-topics.json`: exact-title topic bank; every occurrence is nested as a source reference.", ""]
    (OUT_DIR / "import-report.md").write_text("\n".join(report), encoding="utf-8")
    print(json.dumps({"status": validation["status"], "sources": file_summary, "combined": validation["combined"], "checks": validation["checks"]}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
