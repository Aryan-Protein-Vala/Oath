import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BLOG_BASE, posts } from "../posts";
import {
  organizationSchema,
  softwareSchema,
  websiteSchema,
} from "../schema";
import "../blog.css";

export function generateStaticParams() {
  return posts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = posts.find((p) => p.slug === slug);
  if (!post) return {};
  const url = `${BLOG_BASE}/blog/${post.slug}`;
  return {
    title: `${post.title} | OATH`,
    description: post.description,
    keywords: post.keywords,
    alternates: { canonical: url },
    openGraph: {
      title: post.title,
      description: post.description,
      url,
      siteName: "OATH",
      type: "article",
      publishedTime: post.date,
      modifiedTime: post.updated ?? post.date,
      images: [{ url: `${BLOG_BASE}/opengraph-image` }],
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.description,
    },
  };
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = posts.find((p) => p.slug === slug);
  if (!post) notFound();
  const url = `${BLOG_BASE}/blog/${post.slug}`;
  const related = post.related
    .map((relatedSlug) => posts.find((p) => p.slug === relatedSlug))
    .filter((p) => p !== undefined);

  const graphJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      organizationSchema,
      websiteSchema,
      softwareSchema,
      {
        "@type": "Article",
        "@id": `${url}#article`,
        headline: post.title,
        description: post.description,
        abstract: post.shortAnswer,
        datePublished: post.date,
        dateModified: post.updated ?? post.date,
        inLanguage: "en",
        articleSection: post.tag,
        mainEntityOfPage: { "@type": "WebPage", "@id": url },
        isPartOf: { "@id": `${BLOG_BASE}/#website` },
        about: { "@id": `${BLOG_BASE}/#app` },
        author: { "@id": `${BLOG_BASE}/#organization` },
        publisher: { "@id": `${BLOG_BASE}/#organization` },
        keywords: post.keywords.join(", "),
        speakable: {
          "@type": "SpeakableSpecification",
          cssSelector: [".blog-short-answer p"],
        },
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        mainEntity: post.faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
      ...(post.howTo
        ? [
            {
              "@type": "HowTo",
              "@id": `${url}#howto`,
              name: post.howTo.name,
              step: post.howTo.steps.map((step, i) => ({
                "@type": "HowToStep",
                position: i + 1,
                name: step.name,
                text: step.text,
              })),
            },
          ]
        : []),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: BLOG_BASE },
          {
            "@type": "ListItem",
            position: 2,
            name: "Blog",
            item: `${BLOG_BASE}/blog`,
          },
          { "@type": "ListItem", position: 3, name: post.cardTitle, item: url },
        ],
      },
    ],
  };

  return (
    <div className="blog">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graphJsonLd) }}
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
        <article>
          <section className="blog-article-head">
            <nav className="blog-crumbs" aria-label="Breadcrumb">
              <Link href="/">Home</Link>
              <span aria-hidden="true">/</span>
              <Link href="/blog">Blog</Link>
              <span aria-hidden="true">/</span>
              <span aria-current="page">{post.tag}</span>
            </nav>
            <h1>{post.title}</h1>
            <div className="blog-article-meta">
              <span className="blog-tag">{post.tag}</span>
              <time dateTime={post.date}>26 December 2026</time>
              <span>{post.readingTime}</span>
              <span>
                By <Link href="/blog/about">the OATH team</Link>
              </span>
            </div>
          </section>
          <section className="blog-body-section">
            <div className="blog-body">
              <aside className="blog-short-answer" aria-label="Short answer">
                <div className="blog-note-hand">the short answer</div>
                <p>{post.shortAnswer}</p>
              </aside>
              <p className="blog-intro">{post.intro}</p>
              {post.sections.map((section) => (
                <div key={section.heading}>
                  <h2>{section.heading}</h2>
                  {section.paragraphs.map((paragraph) => (
                    <p key={paragraph.slice(0, 48)}>{paragraph}</p>
                  ))}
                  {section.table ? (
                    <div className="blog-table-wrap">
                      <table>
                        <thead>
                          <tr>
                            {section.table.head.map((cell) => (
                              <th key={cell}>{cell}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {section.table.rows.map((row) => (
                            <tr key={row.join("|")}>
                              {row.map((cell) => (
                                <td key={cell}>{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                  {section.list ? (
                    <ul>
                      {section.list.map((item) => (
                        <li key={item.slice(0, 48)}>{item}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ))}
              <aside className="blog-note">
                <div className="blog-note-hand">the short version</div>
                <p>{post.note}</p>
                <p>
                  Put it on the line:{" "}
                  <Link href="/auth">
                    <strong>make an oath</strong>
                  </Link>{" "}
                  and let a deadline, a witness, and a stake do what
                  motivation would not.
                </p>
              </aside>
              <div className="blog-faq">
                <h2>Last questions?</h2>
                {post.faqs.map((faq) => (
                  <details key={faq.question}>
                    <summary>{faq.question}</summary>
                    <p>{faq.answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        </article>
        <section className="blog-related" aria-label="Related articles">
          <h2>Keep going.</h2>
          <div className="blog-grid">
            {related.map((relatedPost) => (
              <Link
                key={relatedPost.slug}
                href={`/blog/${relatedPost.slug}`}
                className="blog-card"
              >
                <div className="blog-card-top">
                  <span>{relatedPost.tag}</span>
                </div>
                <h3>{relatedPost.cardTitle}</h3>
                <p>{relatedPost.description}</p>
                <div className="blog-card-meta">
                  <span>{relatedPost.readingTime}</span>
                  <span>Read it →</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
        <section className="blog-cta">
          <h2>Deadlines bite.</h2>
          <p>
            Set a goal. Put money or pride on the line. Show proof before the
            clock runs out.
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
