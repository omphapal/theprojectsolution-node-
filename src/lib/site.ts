export const SITE = {
  name: "The Project Solution",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  description:
    "Engineering projects, final-year project guidance, source code, documentation and custom project development across AI/ML, Python, Java, Android, IoT and robotics.",
};

export const abs = (path: string) => `${SITE.url}${path.startsWith("/") ? path : `/${path}`}`;

export const NAV = [
  { label: "Projects", href: "/projects", mega: "projects" as const },
  { label: "Engineering Domains", href: "/domains", mega: "domains" as const },
  { label: "Technologies", href: "/technologies", mega: "technologies" as const },
  { label: "Services", href: "/services", mega: "services" as const },
  { label: "Resources", href: "/resources", mega: "resources" as const },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];

export const slugify = (value: string) => value
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");

/** Default technology list (admin-managed list from the API replaces this when available). */
export const DEFAULT_TECHNOLOGIES = [
  "Java", "Python", "React", "Next.js", "Spring Boot", "JavaScript", "TypeScript", "Android", "Kotlin",
  "TensorFlow", "PyTorch", "OpenCV", "Arduino", "ESP32", "Raspberry Pi", "IoT", "Machine Learning",
  "Robotics", "MySQL", "MongoDB", "Docker", "AWS",
];

/** Default domain names shown only until the backend returns the managed list. */
export const DEFAULT_DOMAINS = [
  "Computer / IT", "AI/ML & Data Science", "Electronics & Telecom", "Electrical",
  "Instrumentation", "Robotics", "IoT & Embedded Systems", "Interdisciplinary Engineering",
];

export type Service = {
  slug: string;
  n: string;
  title: string;
  summary: string;
  benefits: string[];
  tech: string[];
  photo: string; // subject for photo slot
};

export const SERVICES: Service[] = [
  {
    slug: "software-project-development", n: "01", title: "Software Project Development",
    summary: "Structured guidance and implementation support for web, desktop and enterprise-style software projects.",
    benefits: ["Requirement-to-module breakdown", "Clean architecture and database design", "Setup and code explanation"],
    tech: ["Java", "Spring Boot", "React", "Next.js", "MySQL"], photo: "Illustrative photo of source code on a computer monitor",
  },
  {
    slug: "ai-machine-learning-projects", n: "02", title: "AI & Machine Learning Projects",
    summary: "Computer vision, NLP and predictive analytics projects with clear datasets, models and evaluation.",
    benefits: ["Dataset and model selection help", "Training and evaluation walkthrough", "Deployment guidance"],
    tech: ["Python", "TensorFlow", "PyTorch", "OpenCV"], photo: "Illustrative photo of research computing equipment and server racks",
  },
  {
    slug: "android-mobile-applications", n: "03", title: "Android & Mobile Applications",
    summary: "Android applications with device features, cloud integration and academic documentation.",
    benefits: ["Kotlin and Java implementations", "Device and sensor integration", "Backend and Firebase-style connectivity"],
    tech: ["Android", "Kotlin", "Java"], photo: "Illustrative photo of an unbranded white smartphone",
  },
  {
    slug: "python-java-projects", n: "04", title: "Python & Java Projects",
    summary: "Automation, analytics, desktop and web projects in the two most common academic languages.",
    benefits: ["Well-structured source code", "Module-wise explanation", "Customisation to your guide's requirements"],
    tech: ["Python", "Java", "MySQL"], photo: "Illustrative photo of a laptop and phone beside a code editor",
  },
  {
    slug: "iot-embedded-systems", n: "05", title: "IoT & Embedded Systems",
    summary: "Arduino, ESP32 and Raspberry Pi systems with sensors, connectivity and monitoring dashboards.",
    benefits: ["Component and sensor selection", "Circuit diagrams and wiring", "Firmware and cloud connectivity"],
    tech: ["Arduino", "ESP32", "Raspberry Pi", "IoT"], photo: "Illustrative Arduino Uno and breadboard on a work surface",
  },
  {
    slug: "robotics-hardware-projects", n: "06", title: "Robotics & Hardware Projects",
    summary: "Robotic arms, automation rigs and hardware prototypes with controllers, motors and mechanical parts.",
    benefits: ["Mechanical and electronics planning", "Control logic implementation", "Testing and demonstration support"],
    tech: ["Robotics", "Arduino", "Raspberry Pi"], photo: "Illustrative industrial robotic arm on a production line",
  },
  {
    slug: "documentation-simulation", n: "07", title: "Project Documentation & Simulation",
    summary: "Reports, synopsis, presentations, UML and simulation files prepared to your university format.",
    benefits: ["Black book and synopsis support", "PPT and viva preparation", "UML, flowcharts and simulation files"],
    tech: ["UML", "MATLAB", "Proteus"], photo: "Illustrative technical drawing with drafting tools",
  },
  {
    slug: "custom-project-development", n: "08", title: "Custom Project Development",
    summary: "Have your own idea? Share what you want to build and what your college expects.",
    benefits: ["Requirement discussion", "Feasibility and technology advice", "Step-by-step project brief"],
    tech: ["Any supported domain"], photo: "Illustrative close-up of a printed circuit board",
  },
];

export const PROCESS = [
  ["01", "Explore Project Ideas", "Browse the catalogue by domain, branch and technology."],
  ["02", "Select or Submit Requirements", "Pick a project or describe your own through the project brief."],
  ["03", "Discuss Customisation", "Align modules, features and college expectations."],
  ["04", "Project Implementation", "Development of the agreed software and hardware."],
  ["05", "Testing and Explanation", "Verification plus a walk-through of how everything works."],
  ["06", "Documentation and Academic Support", "Reports, presentation and viva preparation."],
];

export const CHALLENGES = [
  ["I have a project topic, but I don't know where to begin.", "Explore suitable technologies, modules, architecture and implementation approaches.", "/projects"],
  ["My college guide wants additional features.", "Submit the existing requirements and describe the customisation you need.", "/custom-project"],
  ["I need to understand how my project works.", "Get technical explanations, setup guidance and viva preparation.", "/services/documentation-simulation"],
  ["My project needs hardware and software integration.", "Describe the hardware, sensors, controllers and software involved.", "/services/iot-embedded-systems"],
] as const;

export const DELIVERABLES = [
  "Working source code where provided", "Circuit diagrams", "Simulation files", "Project reports",
  "Synopsis", "Presentation (PPT)", "UML diagrams", "Technical documentation", "Setup guidance",
  "Code explanation", "Viva preparation", "Customisation support",
];
