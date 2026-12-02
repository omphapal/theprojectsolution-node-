# Project topic PDF import report

Validation status: **passed**

## Source totals

| Source PDF | Pages | Topic occurrences | Exact-unique titles | Exact duplicate occurrences |
|---|---:|---:|---:|---:|
| AI&ML TOPICS FINAL YEAR.pdf | 20 | 621 | 618 | 3 |
| Final year topic Project.pdf | 2 | 52 | 50 | 2 |

## Combined reconciliation

- Source occurrences preserved: 673.
- Exact-unique titles: 668.
- Exact duplicate occurrences linked to their first occurrence: 5.
- Near-duplicate pairs manually reviewed and retained separately: 5.
- Original PDF page, section, numbering, and filename are retained on every row.
- One likely parental-control title variant remains separate pending owner confirmation.
- Topic entries remain title-only; no objectives, hardware, software, results, or project details were inferred.

## Category totals

- AI & Machine Learning: 117
- Agriculture Technology: 15
- Android: 153
- Arduino: 19
- Automotive & Transportation: 14
- Computer Vision: 6
- Cybersecurity: 6
- Data Science: 58
- Electrical & Renewable Energy: 18
- General Software Projects: 1
- Healthcare & Assistive Technology: 26
- Industrial Automation: 13
- IoT: 130
- Python: 59
- RFID & Automation: 7
- Raspberry Pi: 5
- Robotics: 21
- Web Development: 5

## Validation checks

- PASS: numberedPdfHasExpected52Occurrences
- PASS: numberedPdfHasExpected50ExactUniqueTitles
- PASS: knownDuplicate3And5
- PASS: knownDuplicate11And18
- PASS: allSourcePagesInRange
- PASS: sourceNumberingPreserved
- PASS: allNearDuplicatePairsReviewed
- PASS: knownDuplicateTitlesMatch

## Outputs

- `source-inventory.csv` and `source-inventory.json`: every source occurrence.
- `category-mapping.csv`: mapped categories and rule applied.
- `duplicate-report.csv`: exact links and manually reviewed near-duplicate pairs with rationale.
- `import-validation.json`: counts and validation checks.
- `../../src/data/project-topics.json`: exact-title topic bank; every occurrence is nested as a source reference.
