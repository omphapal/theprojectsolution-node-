export const SITE = {
  name: "The Project Solution",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  description:
    "Explore final-year engineering projects, understand the technologies behind them and prepare confidently — Android, Python, Web, AI/ML, IoT and Blockchain projects with source code, reports, PPT and viva support.",
};

export const abs = (path: string) => `${SITE.url}${path.startsWith("/") ? path : `/${path}`}`;

/**
 * Contact details as published on www.theprojectsolution.in (captured 2026-12-02).
 * Values returned by the admin-managed `/content/site-settings` endpoint take precedence.
 */
export const CONTACT = {
  phone: "+91 7030464000",
  whatsapp: "917030464000",
  email: "contact@theprojectsolution.in",
  address: "Shop no. 29, Sector 29, Shinde Vasti, near D-Mart, Ravet, Pune, Maharashtra 412101",
  hours: "Mon – Sat, 10:00 AM – 8:00 PM",
  replyNote: "We usually reply within a few hours.",
};

export const DEGREES = ["BE", "BTech", "Diploma", "BCA", "MCA", "MTech"];

/** Wording from the live About page. */
export const ABOUT = {
  lead: "Helping engineering and diploma students turn ideas into working projects.",
  body: "The Project Solution is a team of software developers, electronics engineers and trainers who help final year students of Computer Engineering, IT, AI & DS, E&TC, Diploma, BCA and MCA complete their academic projects with confidence.",
};

export const whatsappLink = (message: string, number = CONTACT.whatsapp) =>
  `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;

export type NavItem = { label: string; href: string; menu?: "explore" | "learn" };
export const NAV: NavItem[] = [
  { label: "Explore", href: "/projects", menu: "explore" },
  { label: "Project Finder", href: "/finder" },
  { label: "Technologies", href: "/technologies" },
  { label: "Learn", href: "/learn", menu: "learn" },
  { label: "Services", href: "/services" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];

export const slugify = (value: string) => value
  .normalize("NFKD")
  .replace(/[̀-ͯ]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");

/** Branch labels used on the live site's project filters. */
export const BRANCHES = ["Computer / IT", "AI-ML & Data Science", "Electronics & Telecom", "Electrical", "Instrumentation", "Other"];

export type Service = {
  slug: string;
  title: string;
  summary: string;
  detail: string[];
  forWho: string;
};

/** The six services published on the live Services page, with their original summaries. */
export const SERVICES: Service[] = [
  {
    slug: "final-year-projects", title: "Final Year Projects",
    summary: "Ready and custom projects for BE, BTech, Diploma, BCA and MCA in all major domains.",
    detail: ["Choose from the project catalogue or request your own topic", "Customisation to match your guide's requirements", "Setup, explanation and documentation support"],
    forWho: "Final-year BE, BTech, Diploma, BCA and MCA students",
  },
  {
    slug: "mini-projects", title: "Mini Projects",
    summary: "Short projects for second and third year students and practical submissions.",
    detail: ["Smaller scope suited to semester submissions", "A good way to learn a technology before the final year"],
    forWho: "Second and third-year students",
  },
  {
    slug: "documentation", title: "Documentation",
    summary: "Project report, synopsis, PPT, UML/DFD diagrams as per your university format.",
    detail: ["Black book / project report", "Synopsis and abstract", "Presentation (PPT)", "UML and DFD diagrams"],
    forWho: "Students who need their report and diagrams in university format",
  },
  {
    slug: "ieee-paper-support", title: "IEEE Paper Support",
    summary: "Implementation of IEEE papers and help with writing and publishing research papers.",
    detail: ["Implementing the method described in a published paper", "Guidance on writing your own paper"],
    forWho: "Students working from a research paper",
  },
  {
    slug: "internship-program", title: "Internship Program",
    summary: "Hands-on internships with certificates on live projects.",
    detail: ["Work on live projects", "Certificate on completion"],
    forWho: "Students looking for practical experience",
  },
  {
    slug: "workshops-training", title: "Workshops & Training",
    summary: "Workshops on Python, AI/ML, Android and IoT for colleges and students.",
    detail: ["Python", "AI/ML", "Android", "IoT"],
    forWho: "Colleges and student groups",
  },
];

/** "What You Get With Every Project" on the live homepage. */
export const PROJECT_SUPPORT = [
  { title: "Complete Source & Models", text: "The working code — and trained models where the project uses them." },
  { title: "Black Book & Synopsis", text: "Report and synopsis prepared to your university format." },
  { title: "PPT & Demo Walkthrough", text: "A presentation and a walkthrough of how the demo runs." },
  { title: "Viva & Guide Revisions", text: "Preparation for your viva and changes your guide asks for." },
];

/** "How It Works" on the live homepage. */
export const PROCESS = [
  { title: "Pick or Request a Topic", text: "Choose a project from the catalogue, or share your own idea." },
  { title: "Review Demo & Customise", text: "See how it works and agree the changes your college expects." },
  { title: "Setup, Report & Viva Prep", text: "Get it running on your machine, with documentation and viva preparation." },
];
