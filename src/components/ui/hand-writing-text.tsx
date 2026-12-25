"use client";
import { motion, useReducedMotion } from "framer-motion";
export function HandWrittenTitle({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <span className="marker">
      {title}
      <motion.svg
        aria-hidden="true"
        viewBox="0 0 1200 600"
        preserveAspectRatio="none"
        initial={false}
        whileInView={reduce ? undefined : { pathLength: 1 }}
      >
        <motion.path
          d="M 950 90 C 1250 300, 1050 480, 600 520 C 250 520, 150 480, 150 300 C 150 120, 350 80, 600 80 C 850 80, 950 180, 950 180"
          fill="none"
          strokeWidth="18"
          stroke="currentColor"
          strokeLinecap="round"
          initial={false}
          whileInView={reduce ? undefined : { pathLength: [0, 1] }}
          viewport={{ once: true }}
          transition={{ duration: 1.3, ease: [0.43, 0.13, 0.23, 0.96] }}
        />
      </motion.svg>
      {subtitle && <small>{subtitle}</small>}
    </span>
  );
}
