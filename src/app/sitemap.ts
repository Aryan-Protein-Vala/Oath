import type { MetadataRoute } from "next";
import { BLOG_BASE, posts } from "./blog/posts";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: BLOG_BASE,
      lastModified: new Date("2026-12-26"),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${BLOG_BASE}/blog`,
      lastModified: new Date("2026-12-26"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BLOG_BASE}/blog/about`,
      lastModified: new Date("2026-12-26"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    ...posts.map((post) => ({
      url: `${BLOG_BASE}/blog/${post.slug}`,
      lastModified: new Date(post.updated ?? post.date),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
