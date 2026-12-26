import type { MetadataRoute } from "next";
import { BLOG_BASE } from "./blog/posts";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${BLOG_BASE}/sitemap.xml`,
  };
}
