"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  CheckCircle2,
  ArrowLeft,
  RotateCcw,
  Sun,
  Moon,
} from "lucide-react";

export default function ContactSuccessPage() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div className="support min-h-[100dvh] w-full bg-zinc-50 dark:bg-[#09090b] text-zinc-950 dark:text-zinc-50 flex flex-col font-sans transition-colors duration-200">
      {/* Top Bar with Clean Spacing */}
      <header className="w-full max-w-2xl mx-auto px-6 pt-8 pb-4 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-bold text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-red-600" />
          <span>Back to Oath</span>
        </Link>

        {mounted && (
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="p-2 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
            aria-label="Toggle theme"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="w-4 h-4 text-zinc-300" />
            ) : (
              <Moon className="w-4 h-4 text-zinc-800" />
            )}
          </button>
        )}
      </header>

      {/* Main Container */}
      <main className="flex-1 w-full max-w-2xl mx-auto px-6 pb-20 pt-8 flex flex-col justify-center">
        <div className="bg-white dark:bg-[#0c0c11] p-8 sm:p-12 text-left">
          
          {/* Header Icon + Title */}
          <div className="flex items-center gap-3.5 mb-6">
            <div className="w-12 h-12 bg-emerald-500 flex items-center justify-center text-white shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 block">
                DISPATCH CONFIRMED
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950 dark:text-zinc-50 tracking-tight">
                Message delivered.
              </h1>
            </div>
          </div>

          {/* Hilarious message */}
          <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed mb-8">
            We’ve got your message. The bug has requested a lawyer.
          </p>

          {/* Clean Info Box */}
          <div className="bg-zinc-50 dark:bg-zinc-900/50 p-4 mb-8 text-xs space-y-2">
            <div className="flex justify-between items-center text-zinc-600 dark:text-zinc-400">
              <span>Status:</span>
              <span className="font-bold text-zinc-950 dark:text-zinc-100">Received & Queued</span>
            </div>

          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <Link
              href="/"
              className="w-full sm:flex-1 py-4 px-6 bg-zinc-950 dark:bg-zinc-50 text-white dark:text-zinc-950 font-extrabold text-xs sm:text-sm hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-all text-center flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Oath</span>
            </Link>

            <Link
              href="/contact"
              className="w-full sm:w-auto py-4 px-6 bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 font-bold text-xs sm:text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-center flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Send Another</span>
            </Link>
          </div>
        </div>

      </main>
    </div>
  );
}
