import type { ReactNode } from "react";

function Ink({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      className="oath-ink"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

// A signed scroll with a skull seal.
export function OathScroll() {
  return (
    <Ink>
      <path d="M6 3h13q3 0 3 5h-5M6 3q-3 0-3 6h4l-2 12 4-1.8 3 1.8 4-2 2-13q.2-3 2-3" />
      <path
        fill="currentColor"
        stroke="none"
        fillRule="evenodd"
        d="M9 14c-3-6 8-8 6-1l-1.6 1.6-.3 1.5-3.1.2.2-1.5zM10 12a.8.8 0 1 0 1.6 0 .8.8 0 1 0-1.6 0M12.6 11.8a.8.8 0 1 0 1.6 0 .8.8 0 1 0-1.6 0"
      />
    </Ink>
  );
}
export function BonePen() {
  return (
    <Ink>
      <path d="m4 20 2-6L16 4q0-3 3-2 1 .2 1 2 4 0 2 4l-2 1-10 10zM7 14l3 4M15 6l4 4M3 22q9-2 17 0M6 3v6M3 6h6" />
    </Ink>
  );
}
export function GhostCrew() {
  return (
    <Ink>
      <path d="M2 19V10C2 1 14 1 14 10v9l-3-2-3 3-3-3zM14 7q8-4 8 5v8l-3-2-2 2M6 10v2m4-2v2m8 0v2" />
    </Ink>
  );
}
export function Hood() {
  return (
    <Ink>
      <path d="M3 13Q4 3 15 2q-1 2 1 3 7 5 5 13l-6 4-9-2z" />
      <path
        fill="currentColor"
        stroke="none"
        fillRule="evenodd"
        d="M6 14c0-8 13-10 13 1-1 6-12 5-13-1m3-1v3h1.8v-3zm5-.5v3h1.8v-3z"
      />
    </Ink>
  );
}
export function BiteWallet() {
  return (
    <Ink>
      <path d="M3 8q-1-2 2-3L17 2l1 5M3 7h18v13H5q-2 0-2-2zM3 12h18" />
      <path fill="currentColor" d="m7 12 1.5 4 1-4m5 0 1.5 4 1-4" />
    </Ink>
  );
}
export function GhostBell() {
  return (
    <Ink>
      <path d="M4 12q0-8 8-8t8 8l2 5q-10 2-20 0zM9 20q3 4 6 0M12 4V2M10 10v2m4-2v2" />
    </Ink>
  );
}
