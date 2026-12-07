import { describe, expect, it } from "vitest";
import * as a from "../../src/services/analytics";
import { InvalidRepoUrl, htmlUrl, manifestPaths, parseRepoUrl, readmeExcerpt, readmeFeatures, readmeHeadings, suggestions, technologies } from "../../src/services/github";
import { buildSummary } from "../../src/services/requirementSummary";
import { check, safeName } from "../../src/services/uploadPolicy";

/**
 * Ported one-to-one from the Spring Boot unit tests (backend/src/test/java/...): ClassifierTest,
 * UploadPolicyAndSummaryTest and RepoUrlAndAnalysisTest. Same inputs, same expectations.
 */

const bytes = (...v: (number | string)[]) => new Uint8Array(v.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x & 0xff])));
const text = (s: string) => new TextEncoder().encode(s);

describe("ClassifierTest", () => {
  const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
  const SAFARI_IPAD = "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
  const EDGE_WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
  const FIREFOX_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.1; rv:132.0) Gecko/20100101 Firefox/132.0";

  it("classifies common browsers into coarse categories", () => {
    expect(a.agent(CHROME_ANDROID)).toEqual({ device: "mobile", browser: "Chrome", os: "Android" });
    expect(a.agent(SAFARI_IPAD)).toEqual({ device: "tablet", browser: "Safari", os: "iOS" });
    expect(a.agent(EDGE_WINDOWS)).toEqual({ device: "desktop", browser: "Edge", os: "Windows" });
    expect(a.agent(FIREFOX_MAC)).toEqual({ device: "desktop", browser: "Firefox", os: "macOS" });
  });

  it("detects bots and automation", () => {
    expect(a.isBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(true);
    expect(a.isBot("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36")).toBe(true);
    expect(a.isBot("curl/8.4.0")).toBe(true);
    expect(a.isBot("Java-http-client/25.0.2 extra padding")).toBe(true);
    expect(a.isBot(null)).toBe(true);
    expect(a.isBot("")).toBe(true);
    expect(a.isBot(CHROME_ANDROID)).toBe(false);
  });

  it("derives traffic source", () => {
    expect(a.source(null, null, null)).toBe("direct");
    expect(a.source("google.com", null, null)).toBe("search");
    expect(a.source("google.co.in", null, null)).toBe("search");
    expect(a.source("l.instagram.com", null, null)).toBe("social");
    expect(a.source("t.co", null, null)).toBe("social");
    expect(a.source("college.edu.in", null, null)).toBe("referral");
    expect(a.source(null, "poster", "offline")).toBe("campaign");
    expect(a.source("google.com", "newsletter", "email")).toBe("email");
    expect(a.source(null, "instagram", "paid_social")).toBe("social");
  });

  it("referrer host drops own site and malformed values", () => {
    expect(a.referrerHost("https://www.google.com/search?q=x", "theprojectsolution.in")).toBe("google.com");
    expect(a.referrerHost("https://www.theprojectsolution.in/projects", "theprojectsolution.in")).toBeNull();
    expect(a.referrerHost("not a url with spaces", null)).toBeNull();
    expect(a.referrerHost("", null)).toBeNull();
  });

  it("normalises paths and rejects unsafe ones", () => {
    expect(a.cleanPath("/projects/x/?utm_source=a#top")).toBe("/projects/x");
    expect(a.cleanPath("/")).toBe("/");
    expect(a.cleanPath("https://evil.example/")).toBeNull();
    expect(a.cleanPath("//evil.example")).toBeNull();
    expect(a.cleanPath("/a\nb")).toBeNull();
    expect(a.cleanPath("/" + "a".repeat(600))).toBeNull();
  });

  it("country only accepts two-letter codes", () => {
    expect(a.country("in")).toBe("IN");
    expect(a.country("XX")).toBeNull();
    expect(a.country("India")).toBeNull();
    expect(a.country(null)).toBeNull();
  });
});

describe("UploadPolicyAndSummaryTest", () => {
  const PNG = bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, "IHDR");
  const JPG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, "JFIF", 0, 1);
  const WEBP = bytes("RIFF", 0x24, 0, 0, 0, "WEBPVP8 ");
  const PDF = text("%PDF-1.7\n1 0 obj");
  const EXE = bytes("MZ", 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0, 0xff, 0xff);
  const SVG = text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const HTML = text("<!doctype html><html><script>alert(1)</script>");
  const ok = (name: string, type: string, b: Uint8Array) => {
    const r = check(name, type, b);
    return "reason" in r ? null : r;
  };

  it("accepts real images and PDFs and stores their true type", () => {
    expect(ok("circuit.PNG", "image/png", PNG)?.mediaType).toBe("image/png");
    expect(ok("photo.jpeg", "image/jpeg", JPG)?.extension).toBe(".jpg");
    expect(ok("photo.jpg", "image/jpg", JPG)?.mediaType).toBe("image/jpeg");
    expect(ok("ui.webp", "image/webp", WEBP)?.kind).toBe("IMAGE");
    expect(ok("synopsis.pdf", "application/pdf", PDF)?.kind).toBe("DOCUMENT");
    expect(ok("synopsis.pdf", "application/octet-stream", PDF)).not.toBeNull();
  });

  it("refuses disguised and unsupported files", () => {
    const r = check("photo.png", "image/png", EXE);
    expect("reason" in r && r.reason.includes("does not match")).toBe(true);
    expect(ok("photo.jpg", "image/jpeg", PNG)).toBeNull();
    expect(ok("diagram.svg", "image/svg+xml", SVG)).toBeNull();
    expect(ok("page.html", "text/html", HTML)).toBeNull();
    expect(ok("setup.exe", "application/x-msdownload", EXE)).toBeNull();
    expect(ok("report.pdf.exe", "application/pdf", PDF)).toBeNull();
    expect(ok("noext", "application/pdf", PDF)).toBeNull();
    expect(ok("doc.pdf", "image/png", PDF)).toBeNull();
    expect(ok("tiny.png", "image/png", bytes(0x89, "P"))).toBeNull();
    expect(ok("empty.pdf", "application/pdf", new Uint8Array(0))).toBeNull();
  });

  it("stored names have no paths or markup", () => {
    expect(safeName("../../etc/passwd")).toBe("passwd");
    expect(safeName("C:\\Users\\x\\evil.png")).toBe("evil.png");
    expect(safeName("<script>.png")).toBe("_script_.png");
    expect(safeName("...")).toBe("attachment");
    expect(safeName("कृषि प्रकल्प.pdf")).toBe("कृषि प्रकल्प.pdf");
    expect(safeName("a".repeat(300) + ".pdf").length).toBe(180);
  });

  it("summary has nine sections and only states what it knows", () => {
    const repo = { status: "PUBLIC_RETRIEVED", repository: { fullName: "asha/parking", description: "Smart parking" },
      features: ["Live slot status"], technologies: ["JavaScript", "React"],
      suggestions: [{ text: "Add a LICENSE file.", basis: "No LICENSE file." }], structure: { truncated: false } };
    const s = buildSummary({ domain: "iot", domainLabel: "IoT & Embedded Systems", idea: "Smart parking with IR sensors and SMS alerts when the lot is full",
      technologies: ["ESP32"], requirements: "Add a mobile app. Add login for admins.", githubUrl: "https://github.com/asha/parking", repository: repo,
      advanced: { deadline: "1–3 months" }, baseProjectTitle: null, images: 2, documents: 1 });
    expect(Object.keys(s)).toEqual(["overview", "existingFunctionality", "requestedChanges", "suggestedImprovements", "technologyStack", "modules",
      "hardwareSoftware", "technicalConsiderations", "deliverables"]);
    const all = JSON.stringify(s);
    expect(all).toContain("README lists: Live slot status");
    expect(all).toContain("Add a mobile app.");
    expect(all).toContain("Add login for admins.");
    expect(all).toContain("Add a LICENSE file. (No LICENSE file.)");
    expect(all).toContain("Chosen by you: ESP32");
    expect(all).toContain("Found in the repository: JavaScript, React");
    expect(s.modules).toEqual(expect.arrayContaining(["User registration and login", "SMS/GSM alerts", "Sensor data acquisition", "Mobile app"]));
    expect(all).toContain("2 reference image(s) and 1 PDF(s) attached");
    expect(all).toContain("Time available: 1–3 months.");

    const blocked = JSON.stringify(buildSummary({ domain: "web", domainLabel: "Web Development", idea: "A college event registration website with payments",
      technologies: [], requirements: null, githubUrl: "https://github.com/x/private", repository: { status: "NOT_FOUND_OR_PRIVATE" }, advanced: {},
      baseProjectTitle: null, images: 0, documents: 0 }));
    expect(blocked).toContain("could not be read (not found or private)");
    expect(blocked).not.toContain("README lists");
    expect(blocked).toContain("Suggested for Web Development");
  });
});

describe("RepoUrlAndAnalysisTest", () => {
  it("accepts the usual ways students paste a repository", () => {
    for (const s of ["https://github.com/octocat/Hello-World", "http://github.com/octocat/Hello-World/", "github.com/octocat/Hello-World",
      "https://www.github.com/octocat/Hello-World.git", "https://github.com/octocat/Hello-World/tree/main/src", "  https://github.com/octocat/Hello-World?tab=readme  ",
      "https://github.com/octocat/Hello-World#readme"]) {
      expect(parseRepoUrl(s), s).toEqual({ owner: "octocat", name: "Hello-World" });
    }
    expect(htmlUrl(parseRepoUrl("github.com/a-b/x.y_z"))).toBe("https://github.com/a-b/x.y_z");
  });

  it.each(["", "   ", "https://github.com", "https://github.com/octocat", "https://gitlab.com/a/b", "https://github.com.evil.example/a/b",
    "https://evil.example/github.com/a/b", "https://github.com@127.0.0.1/a/b", "https://user:pass@github.com/a/b", "https://github.com:8443/a/b",
    "http://169.254.169.254/latest/meta-data", "file:///etc/passwd", "ftp://github.com/a/b", "javascript:alert(1)", "git@github.com:a/b.git",
    "https://github.com/../../etc/passwd", "https://github.com/a/..", "https://github.com/-bad/repo", "https://github.com/a/b c",
    "https://127.0.0.1/a/b", "https://api.github.com/repos/a/b"])("refuses %j", (s) => {
    expect(() => parseRepoUrl(s)).toThrow(InvalidRepoUrl);
  });

  it("refuses overlong input", () => {
    expect(() => parseRepoUrl("https://github.com/a/" + "b".repeat(400))).toThrow(InvalidRepoUrl);
  });

  const README = `# Smart Parking
A system that shows free parking slots.
![screenshot](docs/shot.png)
## Features
- Live slot status from **IR sensors**
- [Web dashboard](https://example.com) for admins
* SMS alert when the lot is full
## Installation
- npm install
`;

  it("reads features from the README only", () => {
    expect(readmeFeatures(README)).toEqual(["Live slot status from IR sensors", "Web dashboard for admins", "SMS alert when the lot is full"]);
    expect(readmeFeatures("# Title\n- not a feature list")).toEqual([]);
    expect(readmeFeatures(null)).toEqual([]);
    expect(readmeHeadings(README)).toEqual(expect.arrayContaining(["Smart Parking", "Features", "Installation"]));
    const excerpt = readmeExcerpt(README + "<script>alert(1)</script>", 2000)!;
    expect(excerpt.includes("<script>") || excerpt.includes("![")).toBe(false);
  });

  it("technologies come from languages, file names and read manifests", () => {
    const langs = new Map([["JavaScript", 9000], ["C++", 3000], ["Shell", 10]]);
    const files = ["package.json", "firmware/main.ino", "Dockerfile", ".github/workflows/ci.yml"];
    const techs = technologies(langs, files, new Map([["package.json", '{"dependencies":{"react":"19","express":"5","mysql2":"3"}}']]));
    expect(techs).toEqual(expect.arrayContaining(["JavaScript", "C++", "React", "Express", "MySQL", "Arduino sketch", "Docker", "GitHub Actions CI"]));
    expect(techs).not.toContain("Shell");
    expect(techs).not.toContain("Django");
    expect(manifestPaths(["web/package.json", "package.json", "node_modules/x/package.json", "a/b/c/pom.xml", "README.md"], 3)).toEqual(["package.json", "web/package.json"]);
  });

  it("suggestions are based on what was observed", () => {
    const files = ["README.md", "app.py", ".env", "keys/server.pem", "venv/lib/x.py", "config/.env.example"];
    const s = suggestions({ archived: true, pushed_at: "2020-01-01T00:00:00Z" }, new Set(["Python"]), files, ["venv", "venv/lib", "keys", "config"], "tiny", false);
    const all = JSON.stringify(s);
    expect(all).toContain("Committed: .env, keys/server.pem.");
    expect(all).not.toContain(".env.example");
    for (const needle of ["requirements.txt", "very short", "archived", "months ago", "No test files", "node_modules, venv"]) expect(all).toContain(needle);
    for (const one of s) { expect(String(one.text).trim()).not.toBe(""); expect(String(one.basis).trim()).not.toBe(""); }

    const hw = JSON.stringify(suggestions({}, new Set(["Arduino sketch"]), ["main.ino", "LICENSE", ".gitignore"], [], null, true));
    expect(hw).toContain("circuit diagram");
    expect(hw).toContain("No README");
    expect(hw).toContain("truncated");
    expect(hw).not.toContain("automated tests");
  });

  it("stale repository advice matches what it contains", () => {
    const old = { pushed_at: "2015-01-01T00:00:00Z" };
    const bare = JSON.stringify(suggestions(old, new Set(), ["README"], [], "Hello", false));
    expect(bare).not.toContain("Update dependencies");
    expect(bare).toContain("still builds with current tools");
    expect(JSON.stringify(suggestions(old, new Set(), ["README", "package.json"], [], "Hello", false))).toContain("Update dependencies");
  });
});
