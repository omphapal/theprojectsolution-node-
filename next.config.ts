import type { NextConfig } from "next";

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
  poweredByHeader: false,
  turbopack: { root: process.cwd() },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: process.env.MEDIA_HOST ? [{ protocol: "https", hostname: process.env.MEDIA_HOST }] : [],
  },
  // The browser talks to /backend/*; Next proxies to Spring Boot (same-origin session cookie).
  async rewrites() {
    return [{ source: "/backend/:path*", destination: `${API}/:path*` }];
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
        ],
      },
    ];
  },
};

export default config;
