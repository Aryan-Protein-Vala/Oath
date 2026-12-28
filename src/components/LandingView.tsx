"use client";
import Link from "next/link";
import { ArrowUpRight, Plus, Crosshair, Camera, Skull } from "lucide-react";
import { motion, useScroll, useTransform } from "framer-motion";
import { useRef, useState } from "react";
import { formatCurrency, stakeWithFee } from "@/lib/utils";
import { choices, consequences } from "@/lib/consequences";
import McpShowcase from "./McpShowcase";
import { Hero } from "./ui/hero";
import { Reaper, Brand } from "./ui/brand";
import { HandWrittenTitle } from "./ui/hand-writing-text";
import { LiquidText } from "./ui/liquid-text";

const steps = [
  {
    icon: Crosshair,
    name: "Threaten tomorrow.",
    body: "“I’ll run someday” is a beautiful lie. Pick a date. Prove it daily or once at the finish.",
  },
  {
    icon: Skull,
    name: "Name the victim.",
    body: "Your wallet? Your dignity? Pick what takes the hit if you bail.",
  },
  {
    icon: Camera,
    name: "Give your alibi.",
    body: "Upload proof for review before time runs out. A photo of your shoes proves you own shoes.",
  },
];
const examples = [
  {
    id: "solo",
    name: "Solo",
    goal: "Run 5 km by 8 am.",
    proof:
      "Your referee approves the GPS log. The snooze button requests a lawyer.",
    cause: "Five more minutes.",
    pick: "social_ransom",
  },
  {
    id: "duo",
    name: "Duo",
    goal: "Meet @sam at the gym by 7.",
    proof: "You both approve the gym selfies. Two witnesses. Zero biceps yet.",
    cause: "Leg day found you.",
    pick: "rematch",
  },
  {
    id: "squad",
    name: "Squad",
    goal: "All seven of us study for an hour.",
    proof: "The squad approves the study logs. Seven brains. One working pen.",
    cause: "You opened one reel.",
    pick: "squad_duty",
  },
] as const;
type Penalty = keyof typeof consequences;
const endings: Record<Penalty, string> = {
  private: "A miss on your record. No money lost. The group chat remains blissfully uninformed.",
  fiat: "Your $10 stake is gone. The $1 fee stays gone. An expensive way to do nothing.",
  public_shame:
    "Your result goes on the Wall of Shame. Your excuse may join it. Finally, a published author.",
  social_ransom:
    "You send Mum “You were right.” Yourself. OATH won’t text her. She’ll want a screenshot.",
  anti_charity:
    "You owe a donation to the cause you picked against your better judgment. You send it yourself.",
  dare: "You agreed to change your username to @cardio_was_a_rumour for a day. Time to update the résumé.",
  rematch:
    "You owe @sam a rematch. We notify you both. You two book round two. Wear a disguise.",
  squad_duty:
    "We notify the squad. You organize the next session. Welcome to management. There’s no raise.",
};
const questions = [
  [
    "Does the Reaper take cash only?",
    "No. Try a free consequence like a rematch. Your bank balance survives. Your Saturday might not.",
  ],
  [
    "Who’s the judge? Please say my dog.",
    "Pick a referee for Solo. In Duo and Squad, you review each other’s proof. The dog has a history of taking bribes.",
  ],
  [
    "What if I’m only one tiny day late?",
    "That’s 1,440 tiny minutes. You risk your stake or the consequence you picked. Three failures in a row temporarily stop you from starting or joining oaths.",
  ],
  [
    "Can my ex see me fail?",
    "Public Shame puts your result on the public wall and may include your excuse if you fail. Choose another consequence to stay off it. We can’t do anything about mutual friends.",
  ],
  [
    "Will you actually text my mum?",
    "No. With Social ransom, you write the confession up front and send it yourself if you miss. We fear her too.",
  ],
  [
    "How many people can I drag into this?",
    "Duo takes two. A squad fits 3–100 people, counting you. At 100, you’ve accidentally founded a small religion.",
  ],
];
function ConsequenceDemo() {
  const [mode, setMode] = useState(0);
  const [penalty, pick] = useState<Penalty>("social_ransom");
  const [passed, finish] = useState(false);
  const example = examples[mode];
  return (
    <section className="modes" id="community">
      <div id="consequences">
        <h2>
          Pick your <br />
          <HandWrittenTitle title="poison." />
        </h2>
        <p>Try an oath. No charges. No next of kin required.</p>
        <div className="choices" role="group" aria-label="Example mode">
          {examples.map(({ name, pick: defaultPick }, i) => (
            <button
              key={name}
              aria-pressed={mode === i}
              onClick={() => {
                setMode(i);
                pick(defaultPick);
                finish(false);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <strong>Consequences</strong>
        <div className="penalties">
          {choices[example.id].map((value) => (
            <button
              key={value}
              aria-pressed={penalty === value}
              onClick={() => {
                pick(value);
                finish(false);
              }}
            >
              {consequences[value][0]} <ArrowUpRight size={18} />
            </button>
          ))}
        </div>
      </div>
      <div className="casefile">
        <div className="slip">
          <div className="docket">
            <Skull /> Example oath · {example.name}
          </div>
          <h3 key={mode}>{example.goal}</h3>
          <div className="ink-note">
            @you · {consequences[penalty][0]}
            {penalty === "fiat" ? " · $10 + $1 fee" : ""}
          </div>
          <div className="choices" role="group" aria-label="Example outcome">
            <button aria-pressed={!passed} onClick={() => finish(false)}>
              I missed
            </button>
            <button aria-pressed={passed} onClick={() => finish(true)}>
              I made it
            </button>
          </div>
          <div aria-live="polite">
            <div key={mode + penalty + passed} className="verdict">
              <b>{passed ? "Still breathing." : "Cause of death"}</b>
              <p>
                {passed
                  ? example.proof
                  : example.cause + " " + endings[penalty]}
                {passed && penalty === "fiat"
                  ? " You get $10 back. The $1 fee stays with OATH."
                  : passed && penalty === "public_shame"
                    ? " Your win goes on the public wall."
                    : ""}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
export default function LandingView() {
  const journey = useRef<HTMLElement>(null);
  const { scrollYProgress: progress } = useScroll({
    target: journey,
    offset: ["start 90%", "end 55%"],
  });
  const ink = useTransform(progress, [0, 0.25, 1], [0, 0.08, 1]);
  const [stake, setStake] = useState(10);
  return (
    <div className="landing">
      <main>
        <Hero />
        <section className="steps" id="how" ref={journey}>
          <h2>
            How to <HandWrittenTitle title="survive" />
          </h2>
          <div className="stepGrid">
            <svg
              className="ink-trail"
              aria-hidden="true"
              viewBox="0 0 1000 60"
              preserveAspectRatio="none"
            >
              <motion.path
                d="M12 47 C90 -30 246 68 351 34 S466 8 468 24 C472 54 418 40 478 21 S625 61 703 36 S897 -3 976 28 L958 10 L976 28 L950 35"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                style={{ pathLength: ink }}
              />
            </svg>
            {steps.map(({ name, body, icon: Icon }, i) => (
              <article key={name}>
                <div>
                  <Icon />0{i + 1}
                </div>
                <h3>{name}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>
        <ConsequenceDemo />
        <McpShowcase />
        <section className="cost" id="stakes">
          <div>
            <h2>Wallet autopsy.</h2>
            <p>
              Try a stake. OATH keeps the 10% fee, even if you perform a
              miracle.
            </p>
            <div className="choices" aria-label="Example stake in dollars">
              {[10, 25, 50, 100].map((value) => (
                <button
                  key={value}
                  aria-pressed={stake === value}
                  onClick={() => setStake(value)}
                >
                  ${value}
                </button>
              ))}
            </div>
          </div>
          <dl key={stake} aria-live="polite">
            <div>
              <dt>You put in</dt>
              <dd>{formatCurrency(stakeWithFee(stake))}</dd>
            </div>
            <div>
              <dt>Proof approved</dt>
              <dd>{formatCurrency(stake)} back</dd>
            </div>
            <div>
              <dt>Goal deceased</dt>
              <dd>$0.00 back</dd>
            </div>
          </dl>
        </section>
        <section className="faq" id="faq">
          <h2>
            Last
            <br /> questions?
          </h2>
          <div>
            {questions.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="blueprint">
        <div>
          <a href="#top">
            <Brand />
          </a>
          <Link className="action" href="/auth">
            <span>Make it binding</span>
            <i>
              <ArrowUpRight />
            </i>
          </Link>
        </div>
        <div className="signature">
          <LiquidText />
          <Reaper />
        </div>
        <nav>
          <a href="#mcp">OATH MCP</a>
          {["Terms", "Privacy", "Refund", "Disclaimer", "Contact"].map(
            (label) => (
              <Link
                prefetch={false}
                href={"/" + label.toLowerCase()}
                key={label}
              >
                {label}
              </Link>
            ),
          )}
          <a href="https://www.instagram.com/oath_global/">
            Instagram <ArrowUpRight size={15} className="inline" />
          </a>
        </nav>
      </footer>
    </div>
  );
}
