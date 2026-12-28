"use client";

import { Check, Copy, ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { Reaper } from "./ui/brand";
import styles from "./McpShowcase.module.css";

const endpoint = "https://www.myoath.live/api/mcp";
const hosts = {
  ChatGPT: {
    url: "https://chatgpt.com/plugins",
    how: "In Plugins, select + and Add custom MCP server. Name it OATH and describe it as “Track goals and submit proof”. Paste the URL, choose OAuth and select Create as a plugin. Missing tools? Open Plugins → Manage → OATH → Refresh tools, then start a new chat.",
  },
  Claude: {
    url: "https://claude.ai/plugins",
    how: "In Plugins, choose Add custom connector. Paste the URL and keep automatic registration.",
  },
};

export default function McpShowcase() {
  const [host, choose] = useState<keyof typeof hosts>("ChatGPT");
  const [feedback, setFeedback] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(endpoint);
      setFeedback("Copied");
    } catch {
      setFeedback("Select the URL to copy it manually.");
    }
  }
  return (
    <section id="mcp" className={styles.showcase} aria-labelledby="mcp-heading">
      <div>
        <strong className={styles.kicker}>OATH MCP</strong>
        <h2 id="mcp-heading">
          The Reaper
          <br />
          joined the <em>chat.</em>
        </h2>
        <p>
          Create a free solo oath in ChatGPT or Claude. Send proof and ask your
          assistant to judge it. OATH keeps the clock.
        </p>
        <div
          className={styles.hosts}
          role="group"
          aria-label="Setup instructions"
        >
          {(["ChatGPT", "Claude"] as const).map((name) => (
            <button
              key={name}
              aria-pressed={host === name}
              onClick={() => {
                choose(name);
                setFeedback("");
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div aria-live="polite" className={styles.guide}>
          {hosts[host].how} Sign in to OATH and allow access.
          <div className={styles.address}>
            <code>{endpoint}</code>
            <button aria-label="Copy MCP server URL" onClick={copy}>
              {feedback === "Copied" ? <Check size={18} /> : <Copy size={18} />}
              {feedback === "Copied" ? "Copied" : "Copy"}
            </button>
          </div>
          {feedback && (
            <span
              role="status"
              className={feedback === "Copied" ? "sr-only" : ""}
            >
              {feedback}
            </span>
          )}
          <a href={hosts[host].url} target="_blank" rel="noopener noreferrer">
            Open {host} plugins <ArrowUpRight size={19} />
          </a>
        </div>
      </div>
      <figure className={styles.thread} aria-label="Example proof review">
        <figcaption>Example chat · {host}</figcaption>
        <div className={styles.ask}>
          I’ll fold a paper crane by 6 PM. Judge my proof.
        </div>
        <div className={styles.reply}>
          Deal. Paper cuts won’t buy you extra time.
        </div>
        <div className={styles.proof}>
          <svg
            viewBox="0 0 226 152"
            role="img"
            aria-label="Folded red paper crane"
          >
            <g strokeLinejoin="round" stroke="#181719" strokeWidth="2.3">
              <path
                fill="#fc4b40"
                d="m8 51 38-25 44 52 27 14 97-56-89 89-50-11-32-72z"
              />
              <path
                fill="#b51620"
                d="m8 51 38-25-3 16zM43 42l46 48-14 24zM88 91l126-55-89 89z"
              />
              <path fill="#ff8f80" d="M75 114 62 11l63 114z" />
              <path fill="#ed3029" d="m75 114 109-38-59 49z" />
              <path fill="#ff6553" d="m125 125 83 12-24-61z" />
              <path fill="none" d="m62 11 32 96m90-31-40 51" />
            </g>
          </svg>
          <small>5:47 PM</small>
        </div>
        <div className={styles.verdict}>
          <Reaper />
          <div>
            <b>Proof accepted.</b>Thirteen minutes to spare. The bird lives.
          </div>
        </div>
      </figure>
    </section>
  );
}
