# Content conflicts to verify

The supplied source documents disagree with what the website currently publishes. **Nothing below has been changed on the site.** The existing configured values stay live until the business confirms the correct ones.

| # | Topic | Source document says | Website currently uses | What was done | Who must decide |
|---|---|---|---|---|---|
| 1 | Enquiry phone number | `AI&ML TOPICS FINAL YEAR.pdf`, page 1: "ANY TYPE OF INQUIRY: **7507810081**" | **+91 7030464000** for calls and WhatsApp (`src/lib/site.ts` `CONTACT`, captured from the live site, also in every `wa.me` link) | Kept 7030464000. The PDF number is not shown anywhere on the site. | Owner: which number is current, and should 7507810081 appear anywhere? |
| 2 | Catalogue size claim | "latest **500+** unique projects ideas" | Real counts from the database: **688** records, 20 of them detailed projects and 668 project ideas | Not published. The site shows only counts computed from the catalogue. | Owner: whether to publish a marketing claim. |
| 3 | Students served | "more than **10000+** happy students" | No such claim | Not published. It can't be verified from any data we hold. | Owner: provide evidence before publishing. |
| 4 | Brand name | Logo text "**PROJECT SOLUTION**" | "**The Project Solution**" everywhere | Kept "The Project Solution". | Owner. |
| 5 | Repeated topics | PDF 2 lists "A smart helmet for air quality…" (#3 and #5) and "Android voice operated LED scrolling…" (#11 and #18) twice. The AI/ML PDF repeats 3 titles. | One record each, with every source reference kept | Merged as exact duplicates (see PROJECT_IMPORT_REPORT.md). | No action needed. Admins can review the 16 near-duplicates in Admin → Catalogue. |
| 6 | Spelling in source titles | "borweel", "doctar", "predction", "robo", "Chabot's", "IdentificationAttendance", "withGSM" | Corrected in display titles only | The original spelling is kept on each source reference. | Owner may adjust the list in `scripts/build-catalogue-dataset.mjs` (`SPELLING`). |

## To change the live contact details once verified

Update them in **Admin → Settings** (`/content/site-settings`). Those values override `src/lib/site.ts` without a redeploy. The WhatsApp number can also be set at build time with `NEXT_PUBLIC_WHATSAPP_NUMBER`.
