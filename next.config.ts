import type { NextConfig } from "next";

/**
 * The API normally runs inside this Next.js app (backend-node/, served by src/app/backend and src/app/api/v1).
 * BACKEND_MODE=spring is the rollback switch: /backend/* is then proxied to the Spring Boot API at API_BASE_URL again,
 * ahead of the built-in route handlers. It is read at build time and at start-up.
 */
const SPRING = process.env.BACKEND_MODE === "spring";
const API = process.env.API_BASE_URL ?? "http://localhost:8080/api";

/** Live-site category slugs (projects.php?cat=…) mapped to the new track filter. */
const LEGACY_CATS: Record<string, string> = { android: "android", python: "python", web: "web", "ai-ml": "ai-ml", iot: "iot", blockchain: "blockchain" };
/** Live-site branch slugs (projects.php?branch=…) mapped to branch labels. */
const LEGACY_BRANCHES: Record<string, string> = {
  "computer-it": "Computer / IT", "ai-ml-ds": "AI-ML & Data Science", "electronics-telecom": "Electronics & Telecom",
  electrical: "Electrical", instrumentation: "Instrumentation", other: "Other",
};

const config: NextConfig = {
  reactStrictMode: true,
  // The production image (Dockerfile) builds with NEXT_OUTPUT=standalone: a self-contained server.js without the full
  // node_modules. Local `next start` (and the Playwright suite) keep the default output.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  poweredByHeader: false,
  // mysql2 loads its character-set tables dynamically; keep it a plain Node.js require (sharp already is by default).
  serverExternalPackages: ["mysql2"],
  // Files the API reads at run time, so they are part of the standalone/traced output.
  outputFileTracingIncludes: {
    "/backend/[...path]": ["./backend-node/src/database/migrations/**/*", "./backend-node/data/**/*"],
    "/api/v1/[...path]": ["./backend-node/src/database/migrations/**/*", "./backend-node/data/**/*"],
  },
  turbopack: { root: process.cwd() },
  experimental: {
    // (Spring mode) Request bodies proxied through the /backend rewrite are cut off at 10 MB by default (Next logs "Request body
    // exceeded 10MB … Only the first 10MB will be available"), which broke Customize My Project uploads above 10 MB in
    // total. Match the API's own cap (spring.servlet.multipart.max-request-size: 90MB); the API still enforces the
    // per-file and file-count limits and answers 413 above them.
    proxyClientMaxBodySize: "90mb",
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: process.env.MEDIA_HOST ? [{ protocol: "https", hostname: process.env.MEDIA_HOST }] : [],
  },
  // The browser talks to /backend/* (same-origin session cookie). With BACKEND_MODE=spring it is proxied to Spring Boot
  // before the built-in route handlers are consulted; otherwise there is nothing to rewrite.
  async rewrites() {
    return { beforeFiles: SPRING ? [{ source: "/backend/:path*", destination: `${API}/:path*` }] : [], afterFiles: [], fallback: [] };
  },
  // Preserve every public URL of the previous PHP website (www.theprojectsolution.in).
  async redirects() {
    return [
      { source: "/project.php", has: [{ type: "query", key: "slug", value: "(?<slug>[a-z0-9-]+)" }], destination: "/projects/:slug", permanent: true },
      ...Object.entries(LEGACY_CATS).map(([cat, track]) => ({ source: "/projects.php", has: [{ type: "query" as const, key: "cat", value: cat }], destination: `/projects?track=${track}`, permanent: true })),
      ...Object.entries(LEGACY_BRANCHES).map(([b, label]) => ({ source: "/projects.php", has: [{ type: "query" as const, key: "branch", value: b }], destination: `/projects?branch=${encodeURIComponent(label)}`, permanent: true })),
      { source: "/projects.php", destination: "/projects", permanent: true },
      { source: "/services.php", destination: "/services", permanent: true },
      { source: "/about.php", destination: "/about", permanent: true },
      { source: "/contact.php", destination: "/contact", permanent: true },
      { source: "/terms.php", destination: "/terms", permanent: true },
      { source: "/privacy.php", destination: "/privacy-policy", permanent: true },
      { source: "/project-topics.php", destination: "/project-topics", permanent: true },
      { source: "/index.php", destination: "/", permanent: true },
      { source: "/resources", destination: "/learn", permanent: true },
      // Taxonomy and showcase pages of the previous unreleased frontend; Explore covers them.
      { source: "/domains/:path*", destination: "/projects", permanent: false },
      { source: "/branches/:path*", destination: "/projects", permanent: false },
      { source: "/domains", destination: "/projects", permanent: false },
      { source: "/branches", destination: "/projects", permanent: false },
      { source: "/showcase", destination: "/projects", permanent: false },
      // Admin aliases: the names people expect, pointing at the existing screens.
      { source: "/admin/inquiries", destination: "/admin/enquiries", permanent: false },
      { source: "/admin/users", destination: "/admin/settings/accounts", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Narrow policy that cannot break Next's inline scripts: no framing by other sites, no <base> hijacking,
          // no plugins, and forms may only post to this site.
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'" },
          // Only honoured over HTTPS, so local http://localhost is unaffected.
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
};

export default config;
