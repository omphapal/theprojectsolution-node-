import type { MetadataRoute } from "next";
import { abs } from "@/lib/site";

// robots.txt is a crawling hint, NOT security. /admin is also protected by Spring Security + noindex.
export default function robots(): MetadataRoute.Robots {
  const priv = ["/admin", "/backend/", "/api/"];
  const ai = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "PerplexityBot", "Google-Extended"];
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: priv }, ...ai.map((userAgent) => ({ userAgent, allow: "/", disallow: priv }))],
    sitemap: abs("/sitemap.xml"),
  };
}
