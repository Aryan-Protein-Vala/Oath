"use client";
import Link from "next/link";
import { ArrowUpRight, Menu, X, Moon, Sun } from "lucide-react";
import { useState, useRef } from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useScroll,
  useReducedMotion,
} from "framer-motion";
import { useTheme } from "next-themes";
import { Brand } from "./brand";

import { Reaper } from "./brand";
import { HandWrittenTitle } from "./hand-writing-text";
export function Hero() {
  const stage = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: stage,
    offset: ["start start", "end start"],
  });
  const x = useMotionValue(0),
    y = useMotionValue(0);
  const followX = useSpring(x, { stiffness: 165, damping: 21 });
  const followY = useSpring(y, { stiffness: 165, damping: 21 });
  const tilt = useTransform(
    () => followX.get() * 4 + scrollYProgress.get() * 9,
  );
  const lift = useTransform(
    () => followY.get() * 14 - scrollYProgress.get() * 72,
  );
  const driftAngle = useTransform(tilt, (v) => v + "deg");
  const liftDistance = useTransform(lift, (v) => v + "px");
  const [snooze, setSnooze] = useState(0);
  const [open, toggle] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <div className="blueprint poster" id="top">
      <header
        onKeyDown={(e) => {
          if (e.key === "Escape") toggle(false);
        }}
      >
        <a href="#top">
          <Brand />
        </a>
        <nav className={open ? "expanded" : ""} onClick={() => toggle(false)}>
          <a href="#how">How it works</a>
          <a href="#community">Consequences</a>
          <a href="#mcp">MCP</a>
          <a href="#stakes">Fees</a>
          <a href="#faq">FAQs</a>
          <Link href="/contact">Contact</Link>
        </nav>
        <div className="flex items-center gap-2">
          <button
            className="theme"
            aria-label="Toggle theme"
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
          >
            <Moon className="dark:hidden" />
            <Sun className="hidden dark:block" />
          </button>
          <Link className="enter" href="/auth">
            Enter arena <ArrowUpRight size={18} />
          </Link>
          <button
            className="hamburger"
            aria-label="Menu"
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <div
        className="stage"
        id="main"
        ref={stage}
        onPointerMove={(e) => {
          if (reduce || e.pointerType !== "mouse") return;
          const bounds = e.currentTarget.getBoundingClientRect();
          x.set((2 * (e.clientX - bounds.left)) / bounds.width - 1);
          y.set((2 * (e.clientY - bounds.top)) / bounds.height - 1);
        }}
        onPointerLeave={() => {
          x.set(0);
          y.set(0);
        }}
      >
        <div className="intro">
          <h1>
            Deadlines
            <br />
            <HandWrittenTitle title="bite." />
          </h1>
          <p>
            Set a goal. Put money or pride on the line.
            <br />
            Show proof before the clock runs out.
          </p>
          <Link className="action" href="/auth">
            <span>Make an oath</span>
            <i>
              <ArrowUpRight />
            </i>
          </Link>
        </div>
        <button
          className="alarm"
          aria-label="Ask for an extension"
          onClick={() => setSnooze((i) => i + 1)}
        >
          <motion.div
            style={
              {
                "--drift": reduce ? "0deg" : driftAngle,
                "--lift": reduce ? "0px" : liftDistance,
              } as import("framer-motion").MotionStyle
            }
          >
            <Reaper poster />
          </motion.div>
          <span key={snooze} aria-live="polite">
            {
              [
                "Ask for an extension",
                "Denied. Obviously.",
                "Appeal denied, too.",
                "You could be done by now.",
              ][snooze % 4]
            }
            {snooze % 4 === 0 && <ArrowUpRight className="inline" size="1em" />}
          </span>
        </button>
      </div>
    </div>
  );
}
