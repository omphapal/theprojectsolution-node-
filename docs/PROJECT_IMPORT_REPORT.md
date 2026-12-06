# Project import report

**Where this was run:** a throwaway MySQL 8.0.45 server on this machine (database `tps_report`, created empty), on 4 December 2026.
**It has not yet been run against your real `TheProjectSolution` database.** No credential for it was available.
Run it there with the steps in [DATABASE_OPERATIONS.md](DATABASE_OPERATIONS.md). The importer rewrites this report with your real numbers each time it runs.

## Sources

| Source file | Section | Entries in the source | Source references in the database |
|---|---|---:|---:|
| `docs/source-pdfs/AI&ML TOPICS FINAL YEAR.pdf` | AI & Machine Learning | 184 | 184 |
| same | Python | 90 | 90 |
| same | Android | 147 | 147 |
| same | IoT (pages 14–20) | 200 | 200 |
| `docs/source-pdfs/Final year topic Project.pdf` | Numbered list | 52 | 52 |
| Live website catalogue | Detailed projects | 20 | 20 |
| **Total** | | **693** | **693** |

All four supplied HTML snapshots were found. The three project pages (Fruit Disease Detection, Stock Price Prediction, Voice Assistant) match the detailed records already captured from the live site. Their features, technologies and deliverables were imported unchanged. `final-year-projects.htm` is a services page, so it was used as a reference only, not as a catalogue source.

## Runs

| Run | Outcome | Inserted | Unchanged | Source refs present | Projects linked | Verified |
|---|---|---:|---:|---:|---:|---|
| 1. Dry run | rolled back, nothing written | (688 planned) | – | 693 | 688 | yes |
| 2. Apply | committed (batch #1) | 688 | 0 | 693 | 688 | yes |
| 3. Apply again | committed (batch #2) | **0** | 688 | 693 | 688 | yes |

Run 3 shows the import is idempotent: running it twice creates nothing new.

**Existing data.** A separate test checked that existing data is preserved. A database at schema V2 was seeded with three admin-created projects and one enquiry, backed up, and then imported:
- An admin-edited project with the same slug as a live-site project was **matched, not overwritten**. Its abstract survived.
- An admin project with the same title as a PDF topic ("RFID Based Attendance System") was **linked** to that topic. No duplicate was created.
- The unrelated project and the enquiry were untouched.
- Result: 686 inserted, 2 existing records updated (links only), 0 rows lost.

The backend test suite asserts this again on every run (`CatalogueAndLeadIntegrationTest`).

## How records were classified

- **Primary domain.** The PDF section decides it. Exceptions:
  - Python-section robots become **Robotics**.
  - Python-section websites become **Web**.
- **Hardware from the 52-entry list.** It is **IoT** only when the title names connectivity (Wi-Fi, GSM, GPS, SMS, Bluetooth, Android/app, IoT, cloud) or a monitoring system. Otherwise it is **Robotics** (robots) or **Embedded & Electronics**. Results:

  The 52 entries make 50 unique records, because 2 entries are exact repeats:

  | Domain | Count | Examples |
  |---|---:|---|
  | IoT | 15 | GSM/GPS blind stick, SMS health alerts, greenhouse monitoring |
  | Robotics | 12 | |
  | Embedded | 23 | RFID gate, stroboscope, sun-tracking panel |

  Every decision and its reason is in `docs/import/classification.csv`.
- **Secondary domains and themes.** Records also carry secondary domains (for example AI for face recognition) and themes from title keywords (Smart Agriculture, Smart Home, Health Monitoring and others).
- **Technologies.** Only those **named in the title** are recorded. Nothing is invented. Topic-only records have no features, stack or deliverables, and are shown as "Project idea — details on enquiry".
- **Titles.**
  - **Original wording.** Kept on every source reference.
  - **Display titles.** Whitespace, trailing full stops, ALL-CAPS and the emoji in entry 39 are tidied.
  - **Spelling fixes.** Each one is listed in `scripts/build-catalogue-dataset.mjs` (`SPELLING`). For example, "borweel" became "Borewell" and "doctar" became "doctor".

## Database totals by domain

| Domain | Kind | Content status | Projects |
|---|---|---|---:|
| ai-ml | DETAILED | PUBLISHED | 5 |
| ai-ml | TOPIC | TOPIC_ONLY | 183 |
| android | DETAILED | PUBLISHED | 4 |
| android | TOPIC | TOPIC_ONLY | 147 |
| blockchain | DETAILED | PUBLISHED | 2 |
| embedded | TOPIC | TOPIC_ONLY | 23 |
| iot | DETAILED | PUBLISHED | 3 |
| iot | TOPIC | TOPIC_ONLY | 213 |
| python | DETAILED | PUBLISHED | 3 |
| python | TOPIC | TOPIC_ONLY | 73 |
| robotics | TOPIC | TOPIC_ONLY | 22 |
| web | DETAILED | PUBLISHED | 3 |
| web | TOPIC | TOPIC_ONLY | 7 |

## Invalid entries (0)

None.

## Uncategorized entries (0)

None.

## Exact duplicates merged (all source references kept) (5)

- Predictive models for climate change impact assessment — 2 source occurrences
- Space mission planning with artificial intelligence and IoT — 2 source occurrences
- IoT-based asteroid tracking and deflection strategies — 2 source occurrences
- A smart helmet for air quality and hazardous event detection for the mining industry — 2 source occurrences
- Android voice operated LED scrolling along with LED intensity controlling system — 2 source occurrences

## Exact duplicates of records already in the database (0 on an empty database; 1 in the existing-data test)

None.

## Potential duplicates — kept separate until an admin reviews them (Admin → Catalogue) (16)

- Legal document analysis and summarization with AI  ↔  AI-powered legal document summarization and analysis with IoT  (0.75)
- Legal research and precedent analysis using machine learning  ↔  Legal research and citation analysis using machine learning and IoT  (0.7)
- Personalized mental health treatment plans with AI  ↔  Personalized mental health treatment plans with AI and IoT  (0.75)
- Sentiment analysis of news articles for editorial decisions  ↔  Sentiment analysis of news articles for editorial decisions using IoT data  (0.7)
- Predictive models for news topic trends and reader engagement  ↔  Predictive models for news topic trends and reader engagement with IoT  (0.82)
- AI-driven call center analytics for quality improvement  ↔  AI-driven call center analytics for quality improvement using IoT insights  (0.7)
- Predictive models for customer churn prevention  ↔  Predictive models for customer churn prevention with IoT  (0.75)
- Customer feedback analysis with natural language processing  ↔  Customer feedback analysis with natural language processing and IoT connectivity  (0.7)
- AI-driven supply chain and logistics management  ↔  AI-driven supply chain and logistics management with IoT  (0.75)
- Fan engagement optimization through AI-powered broadcasts  ↔  Fan engagement optimization through AI-powered broadcasts and IoT  (0.75)
- Sentiment analysis of mental health-related content for research  ↔  AI-based sentiment analysis of mental health-related content for research using IoT  (0.73)
- Build a flashcard app for learning new languages  ↔  Language Learning App: Build an app for learning new languages  (0.75)
- Language Learning App: Build an app for learning new languages  ↔  Language Learning: Develop an app for learning new languages  (0.75)
- Parental Control App: Develop an app for monitoring and controlling child devices  ↔  Parental Controls: Develop an app for monitoring and controlling child devices  (0.82)
- Energy consumption monitoring and optimization in factories  ↔  Home energy consumption monitoring and optimization  (0.71)
- Predictive models for poaching detection using IoT data  ↔  Predictive models for natural disaster detection using IoT data  (0.7)

## Slug collisions resolved (0)

None.

## Existing records updated (0)

None.
