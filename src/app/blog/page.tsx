import type { Metadata } from "next";
import Link from "next/link";
import { BLOG_BASE, posts } from "./posts";
import "./blog.css";

export const metadata: Metadata = {
  title: "The OATH Blog — Kill Procrastination, Keep Your Word",
  description:
    "Guides on stopping procrastination, accountability partners, commitment devices, habits, focus and deadlines — from OATH, the app that puts money or pride on your goals.",
  keywords: [
    "how to stop procrastinating",
    "accountability partner",
    "commitment device",
    "build a habit",
    "study motivation",
    "gym consistency",
  ],
  alternates: { canonical: `${BLOG_BASE}/blog` },
  openGraph: {
    title: "The OATH Blog — Kill Procrastination, Keep Your Word",
    description:
      "Deadlines bite. Guides on procrastination, accountability, habits and stakes that actually work.",
    url: `${BLOG_BASE}/blog`,
    siteName: "OATH",
    type: "website",
    images: [{ url: `${BLOG_BASE}/opengraph-image` }],
  },
  twitter: {
    card: "summary_large_image",
    title: "The OATH Blog — Kill Procrastination, Keep Your Word",
    description:
      "Deadlines bite. Guides on procrastination, accountability, habits and stakes that actually work.",
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Blog",
  name: "The OATH Blog",
  url: `${BLOG_BASE}/blog`,
  description:
    "Guides on stopping procrastination, accountability, habits, focus and deadlines from OATH.",
  publisher: { "@type": "Organization", name: "OATH", url: BLOG_BASE },
  blogPost: posts.map((post) => ({
    "@type": "BlogPosting",
    headline: post.title,
    url: `${BLOG_BASE}/blog/${post.slug}`,
    datePublished: post.date,
  })),
};

export default function BlogIndexPage() {
  return (
    <div className="blog">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <header className="blog-header">
        <Link href="/" className="blog-brand" aria-label="OATH home">
          OATH <em>blog</em>
        </Link>
        <nav aria-label="Blog">
          <Link href="/">Home</Link>
          <Link href="/blog">Blog</Link>
          <Link href="/auth">Make an oath</Link>
        </nav>
      </header>
      <main>
        <section className="blog-hero">
          <span className="blog-kicker">excuses, autopsied</span>
          <h1>
            Deadlines <span className="marker-word">bite.</span>
          </h1>
          <p>
            How to kill procrastination, build habits that survive bad days,
            and put money or pride on the line so future-you has no choice.
            No motivational posters. Just systems with teeth.
          </p>
        </section>
        <section className="blog-grid-section" aria-label="All articles">
          <div className="blog-grid">
            {posts.map((post, i) => (
              <Link
                key={post.slug}
                href={`/blog/${post.slug}`}
                className="blog-card"
              >
                <div className="blog-card-top">
                  <span>{post.tag}</span>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                </div>
                <h2>{post.cardTitle}</h2>
                <p>{post.description}</p>
                <div className="blog-card-meta">
                  <span>{post.readingTime}</span>
                  <span>Read it →</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
        <section className="blog-cta">
          <h2>Reading is not doing.</h2>
          <p>
            Set a goal. Put money or pride on the line. Show proof before the
            clock runs out — or the consequence executes.
          </p>
          <Link href="/auth" className="blog-action">
            <span>Make an oath</span>
            <i aria-hidden="true">↗</i>
          </Link>
        </section>
      </main>
      <footer className="blog-footer">
        <span>OATH — Keep your word.</span>
        <nav aria-label="Footer">
          <Link href="/">Home</Link> · <Link href="/blog">Blog</Link> ·{" "}
          <Link href="/terms">Terms</Link> ·{" "}
          <Link href="/privacy">Privacy</Link>
        </nav>
      </footer>
    </div>
  );
}
