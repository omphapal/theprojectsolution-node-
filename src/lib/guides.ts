/**
 * Student Learning Hub guides. General academic-project practice, written for Indian
 * engineering/diploma students. Universities differ — every guide tells students to
 * confirm formats with their own guide or department.
 */

export type Stage = "Choose" | "Plan" | "Build" | "Present";
export const STAGES: { key: Stage; label: string; text: string }[] = [
  { key: "Choose", label: "Choose a topic", text: "Pick something you can finish and explain." },
  { key: "Plan", label: "Plan & document", text: "Abstract, synopsis, requirements and design." },
  { key: "Build", label: "Build & test", text: "Set up, understand the code, version it." },
  { key: "Present", label: "Present & defend", text: "Report, PPT, demo and viva." },
];

export type GuideSection = { heading: string; body?: string; points?: string[]; steps?: string[] };
export type Guide = {
  slug: string;
  title: string;
  stage: Stage;
  minutes: number;
  summary: string;
  sections: GuideSection[];
  related?: { label: string; href: string }[];
};

export const GUIDES: Guide[] = [
  {
    slug: "choose-a-final-year-project", title: "How to choose a final-year project", stage: "Choose", minutes: 5,
    summary: "A practical filter for picking a topic you can actually finish, run and defend in front of examiners.",
    sections: [
      { heading: "Start from what you can explain", body: "Examiners care less about how impressive a title sounds and more about whether you understand it. A smaller project you can explain end-to-end beats an ambitious one you cannot." },
      { heading: "Check these five things", points: [
        "Interest — will you still want to work on it in six months?",
        "Skills — do you know the core language, or can you learn it in a few weeks?",
        "Data or hardware — is the dataset public, or are the components easy to buy locally?",
        "Time — can a working version be ready before your first review?",
        "Scope — can you describe the problem and the solution in two sentences?",
      ] },
      { heading: "Match the project to your branch", body: "Computer, IT and AI & DS students usually choose software, data or AI projects. E&TC, Electrical and Instrumentation students are often expected to include hardware such as sensors, microcontrollers or control circuits. Ask your guide what your department expects." },
      { heading: "Shortlist, then compare", steps: ["Shortlist three to five topics.", "Compare their technologies, hardware and features side by side.", "Discuss the shortlist with your guide before committing."] },
    ],
    related: [{ label: "Unlock Projects", href: "/finder" }, { label: "Customize My Project", href: "/custom-project" }, { label: "Compare shortlisted projects", href: "/compare" }, { label: "Browse 668 topic ideas", href: "/project-topics" }],
  },
  {
    slug: "write-a-project-abstract", title: "How to write a project abstract", stage: "Plan", minutes: 4,
    summary: "The abstract is the first thing your guide reads. Keep it to one clear paragraph that answers four questions.",
    sections: [
      { heading: "Answer four questions", points: ["What problem exists?", "What does your system do about it?", "How does it work (main technologies or method)?", "What is the expected outcome or benefit?"] },
      { heading: "Keep it tight", body: "Most departments expect 150–300 words. Write in the present or future tense, avoid unexplained abbreviations, and do not include results you have not produced yet." },
      { heading: "A simple structure", steps: ["One sentence on the problem and who it affects.", "One or two sentences on the proposed system.", "One or two sentences on the technologies, algorithm or hardware.", "One sentence on the expected outcome."] },
      { heading: "Common mistakes", points: ["Copying the abstract of a paper or another project", "Listing features instead of explaining the idea", "Claiming accuracy or performance figures you have not measured"] },
    ],
    related: [{ label: "Prepare a synopsis", href: "/learn/prepare-a-synopsis" }],
  },
  {
    slug: "prepare-a-synopsis", title: "How to prepare a project synopsis", stage: "Plan", minutes: 5,
    summary: "The synopsis is your project plan on paper. It is usually submitted for approval before development begins.",
    sections: [
      { heading: "Typical sections", points: ["Title, team and guide details", "Abstract", "Introduction and problem statement", "Objectives", "Literature survey (existing systems and their limitations)", "Proposed system and block / architecture diagram", "Hardware and software requirements", "Expected outcome", "References"] },
      { heading: "Literature survey tips", body: "Summarise three to five relevant papers or existing systems. For each, note what it does and what it lacks — that gap is the reason your project exists. Cite every source." },
      { heading: "Before you submit", steps: ["Confirm the template and page limit with your department.", "Check that the objectives match the proposed system.", "Make sure every diagram is labelled and referenced in the text."] },
    ],
    related: [{ label: "Draw UML diagrams", href: "/learn/create-uml-diagrams" }, { label: "Write the abstract", href: "/learn/write-a-project-abstract" }],
  },
  {
    slug: "design-a-database", title: "How to design a database for your project", stage: "Plan", minutes: 6,
    summary: "Most software projects store data. A clean schema makes your code simpler and gives you an easy viva topic.",
    sections: [
      { heading: "From features to tables", steps: ["List the things your system stores (users, products, attendance, readings…).", "Make each thing a table and list its attributes.", "Give each table a primary key.", "Connect related tables with foreign keys.", "Draw an ER diagram before writing SQL."] },
      { heading: "Normalise sensibly", body: "Aim for third normal form: no repeating groups, no columns that depend on only part of a key, and no columns that depend on other non-key columns. Explain any deliberate exceptions." },
      { heading: "Relational or document?", body: "Use a relational database such as MySQL when data has clear relationships and needs joins. A document database such as MongoDB or Firebase Firestore suits flexible, nested records and real-time apps." },
      { heading: "Viva-ready points", points: ["Why each table exists", "How two tables are related", "What an index is and where you used one", "How you prevent SQL injection (prepared statements / ORM)"] },
    ],
    related: [{ label: "MySQL learning page", href: "/technologies/mysql" }, { label: "MongoDB learning page", href: "/technologies/mongodb" }],
  },
  {
    slug: "create-uml-diagrams", title: "How to create UML and DFD diagrams", stage: "Plan", minutes: 6,
    summary: "Diagrams show your examiner that you understand the system's structure and flow, not just its code.",
    sections: [
      { heading: "The diagrams most reports need", points: ["Use case diagram — who uses the system and what they can do", "Class diagram — main classes, attributes and relationships", "Sequence diagram — the order of messages for one key feature", "Activity diagram — the workflow of a process", "DFD (levels 0 and 1) — how data moves between processes and stores", "ER diagram — database tables and relationships"] },
      { heading: "How to draw them", body: "Free tools such as draw.io (diagrams.net) or PlantUML are enough. Keep diagrams consistent with your actual code — examiners notice when a class diagram lists classes that do not exist." },
      { heading: "Check before printing", steps: ["Every diagram has a figure number and caption.", "Actor and class names match the report text.", "Arrows have the correct notation (association, inheritance, include/extend)."] },
    ],
    related: [{ label: "Prepare the project report", href: "/learn/prepare-a-project-report" }],
  },
  {
    slug: "set-up-your-environment", title: "Installation and environment setup", stage: "Build", minutes: 5,
    summary: "Most demo-day failures are setup problems. Get the project running on your own laptop early, and write the steps down.",
    sections: [
      { heading: "Install in this order", steps: ["Language runtime (JDK, Python, Node.js or PHP stack) — note the exact version.", "IDE or editor (Android Studio, VS Code, IntelliJ, Arduino IDE).", "Database server, if the project uses one.", "Project dependencies (pip, npm, Gradle or Composer).", "Configuration — database credentials, API keys, board selection."] },
      { heading: "Write a README", body: "Record every command and version you used. If something breaks the night before your demo, the README is how you recover." },
      { heading: "Common fixes", points: ["Version mismatch — use the exact versions in the project's requirements", "Port already in use — stop the other server or change the port", "Missing environment variables — check the configuration file", "Board not detected — install the USB driver and pick the right COM port"] },
    ],
    related: [{ label: "Git and GitHub basics", href: "/learn/git-and-github-basics" }],
  },
  {
    slug: "understand-source-code", title: "How to understand your project's source code", stage: "Build", minutes: 6,
    summary: "You will be asked to explain your code. Here is a method for reading an unfamiliar codebase without getting lost.",
    sections: [
      { heading: "Read from the outside in", steps: ["Run the project and use every feature once.", "Find the entry point (main activity, app.py, index.js, setup()/loop()).", "Follow one feature from the screen to the database and back.", "Write a one-line note for each file: what it does.", "Change something small and see what breaks."] },
      { heading: "Map the structure", body: "Draw a box for each module and arrows for the calls between them. This becomes your architecture diagram and your viva cheat sheet." },
      { heading: "Questions to answer for yourself", points: ["Where is user input validated?", "Where is data stored and read?", "Which library does the heavy lifting, and why that one?", "What happens when something fails?"] },
    ],
    related: [{ label: "Viva questions", href: "/learn/viva-preparation" }],
  },
  {
    slug: "git-and-github-basics", title: "Git and GitHub basics for projects", stage: "Build", minutes: 5,
    summary: "Version control protects your work, lets a team collaborate and gives you a history to show your guide.",
    sections: [
      { heading: "The everyday commands", points: ["git init — start tracking a folder", "git add . — stage changes", "git commit -m \"message\" — save a snapshot", "git push — upload to GitHub", "git pull — download teammates' changes", "git checkout -b feature-name — work on a branch"] },
      { heading: "Good habits", points: ["Commit small, working changes with clear messages", "Never commit passwords or API keys — use a .gitignore and environment variables", "Keep a README with setup steps", "Tag the version you demonstrate"] },
      { heading: "Working as a team", body: "Give each member a branch, merge through pull requests, and agree who owns which files to avoid conflicts." },
    ],
    related: [{ label: "Git documentation", href: "https://git-scm.com/doc" }],
  },
  {
    slug: "prepare-a-project-report", title: "How to prepare the project report (black book)", stage: "Present", minutes: 6,
    summary: "The report is the permanent record of your project. Follow your university's format exactly.",
    sections: [
      { heading: "Typical chapter order", points: ["Certificate, acknowledgement, abstract, index", "Introduction and problem statement", "Literature survey", "Requirements (hardware and software)", "System design — architecture, UML/DFD, database", "Implementation — modules and key code explanations", "Testing — test cases and results", "Screenshots or photographs of the working system", "Conclusion and future scope", "References"] },
      { heading: "Write it as you build", body: "Draft each chapter when you finish that phase. A report written in the last week reads like it — and usually misses details." },
      { heading: "Before printing", steps: ["Check margins, font and line spacing against the department template.", "Number every figure and table.", "Make sure screenshots come from your own running system.", "Cite every source in a consistent style."] },
    ],
    related: [{ label: "Prepare the PPT", href: "/learn/prepare-project-ppt" }],
  },
  {
    slug: "prepare-project-ppt", title: "How to prepare a project PPT", stage: "Present", minutes: 4,
    summary: "A project presentation should tell a story in about 12–15 slides, with more diagrams than text.",
    sections: [
      { heading: "A slide outline that works", steps: ["Title, team and guide", "Problem statement", "Existing systems and their limitations", "Proposed system", "Architecture / block diagram", "Modules", "Technologies used and why", "Key screens or hardware photos", "Testing and results", "Conclusion and future scope", "References / thank you"] },
      { heading: "Design rules", points: ["One idea per slide", "No more than about six short lines of text", "Readable from the back of the room (24pt+ body text)", "Every diagram explained aloud, not just shown"] },
    ],
    related: [{ label: "Demo-day preparation", href: "/learn/project-demonstration" }],
  },
  {
    slug: "project-demonstration", title: "Preparing for your project demonstration", stage: "Present", minutes: 4,
    summary: "A calm, rehearsed demo is worth more than an extra feature. Plan for what could go wrong.",
    sections: [
      { heading: "The day before", steps: ["Run the full demo end-to-end at least twice.", "Charge laptops and power banks; pack spare cables and adapters.", "Keep offline copies of datasets, installers and the PPT.", "Record a short screen video of the demo as a backup."] },
      { heading: "During the demo", points: ["Start with the problem, then show the solution", "Show the main flow first, extras later", "Explain what happens behind each screen", "If something fails, stay calm and explain what should have happened"] },
      { heading: "Hardware projects", body: "Test the circuit on the same power supply you will use on the day. Label wires, secure loose connections and bring spare sensors if they are cheap." },
    ],
    related: [{ label: "Viva questions", href: "/learn/viva-preparation" }],
  },
  {
    slug: "viva-preparation", title: "Viva preparation: questions and how to answer them", stage: "Present", minutes: 7,
    summary: "Viva questions follow a pattern. Prepare answers for these and you will rarely be surprised.",
    sections: [
      { heading: "About your project", points: ["Explain your project in two minutes.", "Why did you choose this topic?", "What is new or different compared with existing systems?", "What was your individual contribution?", "What were the biggest challenges and how did you solve them?", "What are the limitations and the future scope?"] },
      { heading: "About the technology", points: ["Why did you choose this language / framework / board?", "Explain the architecture diagram.", "How does data flow from input to output?", "How is data stored, and why that database?", "Which algorithm did you use and how does it work?"] },
      { heading: "About testing", points: ["How did you test the system?", "Show a test case that failed and how you fixed it.", "How accurate is it, and how did you measure that?"] },
      { heading: "How to answer", body: "Be honest. If you do not know, say what you do know and how you would find out. Never claim results you have not produced. Each project page on this site lists technology-specific viva questions for the stack it uses." },
    ],
    related: [{ label: "Explore technologies", href: "/technologies" }, { label: "Preparation checklist", href: "/checklist" }],
  },
];

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
