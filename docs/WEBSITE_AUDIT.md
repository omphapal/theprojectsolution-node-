# Website audit

**Date:** 2 December 2026
**Scope:** the live public site (https://www.theprojectsolution.in/) and this repository (Next.js frontend + Spring Boot API in `backend/`).

## 1. Live website

Captured on 2 December 2026; raw pages are archived in `docs/source-live/`.

### What the business offers (verified)

| Area | Live-site content |
|---|---|
| Services | Final Year Projects · Mini Projects · Documentation (report, synopsis, PPT, UML/DFD) · IEEE Paper Support · Internship Program · Workshops & Training |
| Every project includes | Complete Source & Models · Black Book & Synopsis · PPT & Demo Walkthrough · Viva & Guide Revisions |
| Process | Pick or Request a Topic → Review Demo & Customise → Setup, Report & Viva Prep |
| Degrees | BE · BTech · Diploma · BCA · MCA · MTech |
| Branches | Computer / IT · AI-ML & Data Science · Electronics & Telecom · Electrical · Instrumentation · Other |
| Project tracks | Android (4) · Python (3) · Web (3) · AI/ML (5) · IoT (3) · Blockchain (2) — 20 projects |
| Contact | +91 7030464000 · WhatsApp wa.me/917030464000 · contact@theprojectsolution.in · Shop no. 29, Sector 29, Shinde Vasti, near D-Mart, Ravet, Pune 412101 · Mon–Sat 10:00–20:00 |

Each of the 20 projects publishes a title, branch, category, technology list, abstract, 4–5 key features and 3–5 deliverables ("What You Get").

### Brand identity (extracted, not guessed)

`/assets/css/style.css` defines three successive `:root` palettes; the **last one wins** and is what visitors see ("Chromatic Atelier"):

| Token | Value |
|---|---|
| Background | `#f5efe5` |
| Surface | `#fffaf2` |
| Text | `#241d2b` |
| Accent (primary) | `#702b70` plum, hover `#511b55` |
| Warm | `#e66c4f` coral |
| Supporting | emerald `#087f66`, cobalt `#345fe9`, saffron `#e7b943` |
| Logo | purple monogram, sampled `#580070` (`public/brand/project-solution-logo.jpeg`) |

Fonts: **DM Sans** (body) and **Lora** (headings), loaded from Google Fonts.

### Issues found on the live site

| # | Issue | Severity |
|---|---|---|
| L1 | **Every project detail page is truncated** at `<div class="side-price">` — no enquiry button, footer or closing HTML on any of the 20 pages (a server-side rendering failure). Students reach a dead end. | Critical |
| L2 | 7 of 20 project thumbnails (`/assets/img/project-art/*.svg`) return **404**; cards silently hide the image. | High |
| L3 | Category counts disagree (homepage "Web Development: 3" vs listing filter "Web 5"). | Medium |
| L4 | Breadcrumbs disagree with cards (card says *Computer / IT*, page breadcrumb says *Android*). | Low |
| L5 | Favicon is a teal/white "TP" mark that does not match the purple logo. | Low |
| L6 | No search, comparison or recommendation; filtering is one dimension at a time. | Product gap |
| L7 | No learning content explaining technologies, documentation or viva preparation — although that is a core service. | Product gap |
| L8 | Address published with typos ("Maharshtra"). | Low |

## 2. Repository

### Architecture (unchanged)

- **Frontend:** Next.js 16.4.6 (App Router, Turbopack), React 19.3, TypeScript 7, Tailwind CSS 4.
- **Backend:** Java 17, Spring Boot 4.2, Spring Security session auth + CSRF, JPA, Flyway, MySQL 8 (`backend/`).
- **Integration:** browser calls `/backend/*`, rewritten to `API_BASE_URL`; server components call the API directly.
- **Admin:** `/admin` (project manager, analytics, live visitors, read-only database explorer).

### What worked and was kept

API client with honest `ok/error` results; admin console; session/CSRF flow; enquiry and custom-request endpoints; the custom project wizard; consent-gated analytics; the 668-title topic bank imported from the two source PDFs with page citations; SEO plumbing (metadata helper, JSON-LD, robots, llms.txt).

### Problems found in the repository

| # | Problem | Resolution |
|---|---|---|
| R1 | **The database has no project records** (Flyway V1 seeds none). Every catalogue page showed "unavailable"/empty, while the live site has 20 real projects. | Captured the 20 live records verbatim into `src/data/catalogue.json`; API records merge over them by slug. |
| R2 | **Chatbot always fails** — it posts to `/chat/messages`, which the backend never implemented. A visible control that cannot work. | Removed. Its job is now done by the Project Finder and site search. |
| R3 | **`EnquiryForm` remounted its inputs** on every validation re-render (field wrapper defined inside render), wiping what students typed. | Field component moved out of render; regression covered by an e2e test. |
| R4 | Enquiry failure left the student with no way forward when the API was down. | Error state offers "Send on WhatsApp instead" with the typed message. |
| R5 | WhatsApp button and footer contact hidden unless the API returned site settings. | Verified live contact details are the fallback. |
| R6 | 8 generic stock photos (robot arm, server racks, PCB…) reused across unrelated services/domains; the hero showed an industrial robot unrelated to student projects. | Removed; replaced by an original SVG illustration system (see `IMAGE_AND_ASSET_LICENSES.md`). |
| R7 | Services in code (8, incl. "Robotics & Hardware") did not match the 6 published services. | Replaced with the live services and wording. |
| R8 | `/domains`, `/branches`, `/showcase`, `/resources` depended entirely on empty API data. | Removed; redirected to Explore / Learning Hub. |
| R9 | Nested `<main>` inside `<main>` on the shortlist page. | Rebuilt on the catalogue. |
| R10 | Unused dependencies: `zustand` (never imported), `gsap` + `@gsap/react` (one timeline), `lenis` (scroll hijack). | Uninstalled. |
| R11 | Fonts not loaded (Inter "if installed"); typography varied by OS. | `next/font` self-hosting. |
| R12 | Git root was the user's home directory with no commits. | Project-local repository with a baseline commit (`29e6ac1`). |

### Found during this redesign's QA (also fixed)

- Unlayered component CSS (`.btn`, type scale, `h1–h4`) overrode Tailwind v4 utilities (e.g. `hidden md:inline-flex` never hid). Moved into `@layer base/components`.
- Unknown project slugs returned HTTP 200 (streaming started before `notFound()`). Now resolved in `generateMetadata` → real 404.
- Mobile horizontal overflow from `truncate` inside implicit grid columns.
