"use client";

import { useState } from "react";
import {
  Skull,
  Trophy,
  DollarSign,
  Ban,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { formatCurrency, formatRelativeTime } from "@/lib/utils";
import type { WallEntry } from "@/lib/types";
import { useRegion } from "@/lib/region-context";

interface WallViewProps {
  entries: WallEntry[];
  type: "shame" | "honor";
}

export default function WallView({ entries, type }: WallViewProps) {
  const isShame = type === "shame";

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-zinc-50 dark:bg-transparent">
      {/* Header */}
      <div
        className={`px-4 sm:px-6 py-4 sm:py-5 ${
          isShame ? " bg-red-50/50 dark:bg-red-950/10" : " bg-white dark:bg-transparent"
        }`}
      >
        <div className="flex items-center gap-3 mb-1">
          {isShame ? (
            <Skull className="w-5 h-5 text-red-600" />
          ) : (
            <Trophy className="w-5 h-5 text-zinc-700 dark:text-zinc-400" />
          )}
          <h2
            className={`text-xl font-extrabold tracking-tight ${
              isShame ? "text-red-600 dark:text-red-500" : "text-zinc-950 dark:text-zinc-100"
            }`}
          >
            {isShame ? "WALL OF SHAME" : "WALL OF HONOR"}
          </h2>
        </div>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 tracking-wide font-bold">
          {isShame
            ? "A moment of silence for all those Mondays."
            : "They actually did it. Deeply unsettling."}
        </p>
      </div>

      {/* Feed */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
        <div className="space-y-0">
          {entries.map((entry, index) => (
            <WallEntryCard key={entry.id} entry={entry} isShame={isShame} index={index} />
          ))}

          {entries.length === 0 && (
            <div className="text-center py-12">
              <p className="text-xs font-bold text-zinc-500">{isShame?"No casualties. Give it a Monday.":"No legends yet. The cape is still warm."}</p>
            </div>
          )}
        </div>

        {/* Bottom Sentinel */}
        {entries.length > 0 && (
          <div className="py-8 text-center">
            <span className="text-xs text-zinc-500 dark:text-zinc-600 font-bold">
              {isShame ? "— End of disgrace —" : "— End of record —"}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function WallEntryCard({
  entry,
  isShame,
  index,
}: {
  entry: WallEntry;
  isShame: boolean;
  index: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const { region } = useRegion();

  return (
    <div
      className={`fade-in ${
        isShame ? " " : " "
      } py-4 group`}
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        {/* Left content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <span
              className={`text-xs font-extrabold ${
                isShame ? "text-red-700 dark:text-red-400" : "text-zinc-700 dark:text-zinc-400"
              }`}
            >
              @{entry.username}
            </span>
            <span className="text-zinc-400">·</span>
            <span className="text-xs text-zinc-500">
              {formatRelativeTime(entry.created_at)}
            </span>
          </div>

          <p
            className={`text-sm font-bold tracking-tight leading-snug break-words ${
              isShame ? "text-red-900 dark:text-red-300" : "text-zinc-950 dark:text-zinc-200"
            }`}
          >
            &ldquo;{entry.oath_statement}&rdquo;
          </p>

          {/* Excuse (Shame only) */}
          {isShame && entry.excuse && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="flex items-center gap-1.5 mt-2 py-1 px-2 bg-red-50/60 dark:bg-red-950/20 text-left min-h-[36px] group/excuse transition-colors"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
              <span className="text-xs font-bold text-red-700 dark:text-red-400 group-hover/excuse:underline">
                {expanded ? "Hide excuse" : "View excuse"}
              </span>
              {expanded ? (
                <ChevronUp className="w-3 h-3 text-red-700 shrink-0" />
              ) : (
                <ChevronDown className="w-3 h-3 text-red-700 shrink-0" />
              )}
            </button>
          )}

          {expanded && entry.excuse && (
            <div className="mt-2 pl-3 bg-red-50/50 dark:bg-red-950/20 p-2.5">
              <p className="text-xs text-red-800 dark:text-red-300 italic font-medium leading-relaxed break-words">
                &ldquo;{entry.excuse}&rdquo;
              </p>
            </div>
          )}
        </div>

        {/* Right — stake amount */}
        <div className="flex flex-col items-end shrink-0 pl-2">
          <div className="flex items-center gap-1">
            {isShame ? (
              <Ban className="w-3.5 h-3.5 text-red-600" />
            ) : (
              <DollarSign className="w-3.5 h-3.5 text-zinc-500" />
            )}
            <span
              className={`text-base sm:text-lg font-extrabold stake-number tracking-tight ${
                isShame ? "text-red-600 dark:text-red-500" : "text-zinc-950 dark:text-zinc-200"
              }`}
            >
              {isShame ? "-" : "+"}
              {formatCurrency(entry.stake_amount, region)}
            </span>
          </div>
          <span
            className={`text-xs font-bold mt-0.5 ${
              isShame ? "text-red-700 dark:text-red-400" : "text-zinc-500"
            }`}
          >
            {isShame ? "LOST" : "EARNED"}
          </span>
        </div>
      </div>
    </div>
  );
}
