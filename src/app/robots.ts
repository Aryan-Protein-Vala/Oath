import type { MetadataRoute } from "next";
import { BLOG_BASE } from "./blog/posts";

/**
 * OATH wants to be found and cited — including by AI answer engines.
 * Explicitly welcome search and AI crawlers rather than relying on the
 * wildcard alone, so future rule changes never accidentally block them.
 */
const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "meta-externalagent",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/api/", "/admin"] },
      ...AI_CRAWLERS.map((userAgent) => ({
        userAgent,
        allow: "/",
        disallow: ["/api/", "/admin"],
      })),
    ],
    sitemap: `${BLOG_BASE}/sitemap.xml`,
    host: BLOG_BASE,
  };
}
