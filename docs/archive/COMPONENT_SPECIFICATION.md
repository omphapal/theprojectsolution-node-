# Component specification

| Component | Responsibility | State / responsive notes |
|---|---|---|
| `Header` | Brand, desktop mega menus, search and mobile drawer | Full nav at wide widths; Escape/outside click closes menus; mobile drawer traps and restores focus; manual browser keyboard review remains outstanding |
| `EngineeringHeroVisual` | Editorial robotics photo with a clearly illustrative code/workflow overlay | Staggered entrance; compact on mobile; reduced-motion rule applies |
| `Photo` | Render API media first, then a local licensed editorial image | Local images use `next/image` and responsive `sizes`; stock fallbacks receive a visible illustrative badge; credits and source metadata are in `IMAGE_MANIFEST.csv` |
| `ProjectCard` | Show an actual project record and its published thumbnail/category | API thumbnail takes precedence; a clearly labeled illustrative fallback is used when absent |
| `ProjectDiscovery` | Browse API-backed branches, domains and technologies; continue to the source topic bank | Shows counts only when supplied by the taxonomy API; project titles remain a separate data type |
| `ProjectTopicsPage` | Search imported titles by text, mapped category and source; paginates 24 rows | Server-rendered URL filters; cards include every exact-title source citation |
| `ResourcesPage` | Link verified existing topics, FAQs, published articles and showcase | Empty/unavailable article states come from the content API; no invented resource downloads |
| `CustomProjectWizard` | Collect an enquiry through existing multi-step form | Topic query pre-fills only the title; requirements remain user-provided; uploads require backend validation |
| `RoboticArmScene` | Existing interactive 3D showcase | WebGL fallback and performance need live device review; soft-shadow alias has been removed |
| `WhatsAppButton` | Opens the configured business chat with an encoded message | Not rendered without configured number; opening a chat is not proof a message was sent |

Use existing components and tokens when adding routes. Interactive components must provide empty/error states, keyboard access, touch-sized controls and reduced-motion support where motion is present.
