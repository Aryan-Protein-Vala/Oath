import type { Metadata } from "next";
import Link from "next/link";
import { BLOG_BASE } from "../posts";
import {
  organizationSchema,
  softwareSchema,
  websiteSchema,
} from "../schema";
import "../blog.css";

export const metadata: Metadata = {
  title: "About OATH — The Accountability App That Makes Deadlines Bite",
  description:
    "OATH (myoath.live) is an accountability app built by Aryan Sharma: stake money or pride on a goal, upload proof, and let a referee, duo, or squad judge whether you kept your word.",
  alternates: { canonical: `${BLOG_BASE}/blog/about` },
  openGraph: {
    title: "About OATH — Keep your word",
    description:
      "What OATH is, who builds it, how stakes and proof review work, and what it costs.",
    url: `${BLOG_BASE}/blog/about`,
    siteName: "OATH",
    type: "profile",
    images: [{ url: `${BLOG_BASE}/opengraph-image` }],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    organizationSchema,
    websiteSchema,
    softwareSchema,
    {
      "@type": "ProfilePage",
      "@id": `${BLOG_BASE}/blog/about#page`,
      url: `${BLOG_BASE}/blog/about`,
      name: "About OATH",
      isPartOf: { "@id": `${BLOG_BASE}/#website` },
      about: { "@id": `${BLOG_BASE}/#organization` },
      mainEntity: {
        "@type": "Person",
        name: "Aryan Sharma",
        description:
          "Founder and builder of OATH, an accountability app that puts money or pride on your goals.",
        worksFor: { "@id": `${BLOG_BASE}/#organization` },
      },
    },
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
        {
          "@type": "ListItem",
          position: 3,
          name: "About",
          item: `${BLOG_BASE}/blog/about`,
        },
      ],
    },
  ],
};

export default function BlogAboutPage() {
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
        <article>
          <section className="blog-article-head">
            <nav className="blog-crumbs" aria-label="Breadcrumb">
              <Link href="/">Home</Link>
              <span aria-hidden="true">/</span>
              <Link href="/blog">Blog</Link>
              <span aria-hidden="true">/</span>
              <span aria-current="page">About</span>
            </nav>
            <h1>About OATH</h1>
            <div className="blog-article-meta">
              <span className="blog-tag">The app</span>
              <span>myoath.live</span>
            </div>
          </section>
          <section className="blog-body-section">
            <div className="blog-body">
              <aside className="blog-short-answer" aria-label="Short answer">
                <div className="blog-note-hand">the short answer</div>
                <p>
                  OATH (myoath.live) is an accountability app: set a goal and
                  a deadline, stake money or pride on it, upload proof before
                  the clock runs out, and let a referee, duo partner, or squad
                  judge whether you kept your word. Miss, and the consequence
                  executes.
                </p>
              </aside>
              <p className="blog-intro">
                OATH was built by Aryan Sharma, a systems engineer and
                product builder in India, out of a simple observation:
                motivation negotiates, deadlines with witnesses do not.
              </p>
              <h2>How does OATH work?</h2>
              <p>
                Pick a goal and a deadline, and decide whether proof is due
                daily or once at the finish. Choose what takes the hit if you
                bail — your wallet, or your dignity in the form of a
                social-ransom confession you send yourself, public shame, or
                a rematch. Upload proof before time runs out. In Solo mode a
                referee you choose judges it; in Duo and Squad modes (3 to
                100 people) members review each other&apos;s proof.
              </p>
              <h2>What does OATH cost?</h2>
              <p>
                Free consequences cost nothing. On funded money stakes, OATH
                keeps a 10% fee, shown before you commit: stake the
                equivalent of $10 and you put in $11, receive $10 back when
                proof is approved, and $0 if the goal fails. Three failures
                in a row temporarily stop you from starting or joining oaths.
              </p>
              <h2>Who writes this blog?</h2>
              <p>
                The OATH team. Articles about procrastination, habits, and
                accountability are written from building and using the
                product, and comparisons disclose that we make one of the
                apps being compared. Where research is cited, it is described
                qualitatively and without invented statistics.
              </p>
              <aside className="blog-note">
                <div className="blog-note-hand">the short version</div>
                <p>
                  Deadlines bite. Put money or pride on the line:{" "}
                  <Link href="/auth">
                    <strong>make an oath</strong>
                  </Link>
                  .
                </p>
              </aside>
            </div>
          </section>
        </article>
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
