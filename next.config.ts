import type { NextConfig } from "next";

const API = process.env.API_BASE_URL ?? "http://localhost:8080/api";

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: { root: process.cwd() },
  images: {
    formats: ["image/avif", "image/webp"],
    // Add the hostname of your Spring Boot media/object storage here.
    remotePatterns: process.env.MEDIA_HOST
      ? [{ protocol: "https", hostname: process.env.MEDIA_HOST }]
      : [],
  },
  // The browser talks to /backend/*; Next proxies to Spring Boot.
  // This keeps the Spring session cookie same-origin (no CORS, no exposed API URL).
  async rewrites() {
    return [{ source: "/backend/:path*", destination: `${API}/:path*` }];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default config;
