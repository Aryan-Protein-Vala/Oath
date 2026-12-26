import { BLOG_BASE } from "./posts";

/**
 * Shared entity graph for OATH so search and answer engines can resolve
 * "OATH" the app as one consistent entity across every blog page.
 */
export const organizationSchema = {
  "@type": "Organization",
  "@id": `${BLOG_BASE}/#organization`,
  name: "OATH",
  alternateName: "Oath — Keep your word",
  url: BLOG_BASE,
  logo: `${BLOG_BASE}/icon.svg`,
  description:
    "OATH is an accountability app: set a goal and a deadline, stake money or pride on it, upload proof, and let a referee, duo partner or squad judge whether you kept your word.",
  sameAs: ["https://www.instagram.com/oath_global/"],
  founder: { "@type": "Person", name: "Aryan Sharma" },
};

export const websiteSchema = {
  "@type": "WebSite",
  "@id": `${BLOG_BASE}/#website`,
  name: "OATH — Keep your word",
  url: BLOG_BASE,
  inLanguage: "en",
  publisher: { "@id": `${BLOG_BASE}/#organization` },
};

export const softwareSchema = {
  "@type": "SoftwareApplication",
  "@id": `${BLOG_BASE}/#app`,
  name: "OATH",
  url: BLOG_BASE,
  applicationCategory: "ProductivityApplication",
  operatingSystem: "Web",
  description:
    "An accountability app that makes deadlines bite: stake money or pride on a goal, show proof before the clock runs out, and lose the stake or face the consequence if you bail.",
  featureList: [
    "Solo oaths with a chosen referee",
    "Duo and squad accountability (3–100 people)",
    "Money stakes with proof review",
    "Free consequences: social ransom, public shame, rematches",
    "Daily or finish-line proof uploads",
  ],
  author: { "@id": `${BLOG_BASE}/#organization` },
  publisher: { "@id": `${BLOG_BASE}/#organization` },
};
