"use client";

import { useState } from "react";
import type { ComponentProps } from "react";
import LobbiesView from "./LobbiesView";
import WallView from "./WallView";

type LobbiesProps = ComponentProps<typeof LobbiesView>;
type WallEntries = ComponentProps<typeof WallView>["entries"];

interface CommunityViewProps {
  lobbiesProps: LobbiesProps;
  shameEntries: WallEntries;
  honorEntries: WallEntries;
}

type SubTab = "lobbies" | "shame" | "honor";

const SUB_TABS: { id: SubTab; label: string; accent?: boolean }[] = [
  { id: "lobbies", label: "Lobbies" },
  { id: "shame", label: "Wall of Shame", accent: true },
  { id: "honor", label: "Wall of Honor" },
];

export default function CommunityView({ lobbiesProps, shameEntries, honorEntries }: CommunityViewProps) {
  const [subTab, setSubTab] = useState<SubTab>("lobbies");

  return (
    <div className="community flex-1 min-h-0 flex flex-col"><h1 className="page-title">Community</h1>
      <div
        role="tablist"
        aria-label="Community sections"
        className="flex overflow-hidden mb-6"
      >
        {SUB_TABS.map((t) => {
          const isActive = subTab === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => setSubTab(t.id)}
              className={`flex-1 min-h-[44px] px-1 lg:px-5 whitespace-nowrap text-xs font-extrabold transition-all ${
                isActive
                ? t.accent
                ? "bg-red-600 text-white dark:bg-red-950/40 dark:text-red-400"
                : "bg-zinc-950 text-white dark:bg-zinc-800/50 dark:text-zinc-50"
                : t.accent
                ? "text-red-600 hover:bg-red-50 dark:text-red-600/60 dark:hover:bg-red-950/20"
                : "text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 dark:text-zinc-500 dark:hover:text-zinc-300 dark:hover:bg-zinc-900"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {subTab === "lobbies" && <LobbiesView {...lobbiesProps} />}
      {subTab === "shame" && <WallView entries={shameEntries} type="shame" />}
      {subTab === "honor" && <WallView entries={honorEntries} type="honor" />}
    </div>
  );
}
