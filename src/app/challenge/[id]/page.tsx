"use client";
import { stakeWithFee, calculateHouseCut } from "@/lib/utils";
import {consequences} from "@/lib/consequences";

import { use, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Swords, Check, Calendar, AlertCircle, ArrowLeft, Loader2 } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { isDemoSession, useAuth } from "@/lib/auth-context";
import { getMockOaths, acceptDuoChallenge, cancelPendingOath } from "@/lib/data-hooks";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { Oath } from "@/lib/types";
import { useRegion } from "@/lib/region-context";
import { showToast } from "@/components/Toast";
import { confirmAction } from "@/components/ConfirmationModal";

export default function ChallengeAcceptPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const oathId = resolvedParams.id;
  const router = useRouter();
  const { user, refreshWallet } = useAuth();
  const { region } = useRegion();

  const [oath, setOath] = useState<Oath | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [clockNow, setClockNow] = useState<number | null>(null);
  const challengeDeadline = oath ? new Date(oath.deadline).getTime() : Number.POSITIVE_INFINITY;
  const challengeExpired = Boolean(oath && (!Number.isFinite(challengeDeadline) || (clockNow !== null && challengeDeadline <= clockNow)));

  useEffect(() => {
    const updateClock = () => setClockNow(Date.now());
    updateClock();
    const interval = window.setInterval(updateClock, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const fetchChallenge = async () => {
      setLoading(true);
      setError(null);
      setOath(null);

      if (isDemoSession()) {
        const local = getMockOaths().find((item) => item.id === oathId && item.oath_type === "duo");
        if (!cancelled) {
          setOath(local ?? null);
          if (!local) setError("This demo invitation is missing, expired, or no longer available.");
          setLoading(false);
        }
        return;
      }

      if (!isSupabaseConfigured()) {
        if (!cancelled) {
          setError("Challenge links are unavailable until the account backend is configured.");
          setLoading(false);
        }
        return;
      }

      try {
        const supabase = createClient();
        const { data, error: readError } = await supabase
          .from("oaths")
          .select("*, creator:profiles!oaths_creator_id_fkey(*)")
          .eq("id", oathId)
          .eq("oath_type", "duo")
          .single();

        if (cancelled) return;
        if (readError || !data) {
          setError("This invitation could not be found, has expired, or is no longer pending.");
        } else {
          setOath(data as Oath);
        }
      } catch {
        if (!cancelled) setError("Could not load this invitation. Check your connection and try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void fetchChallenge();
    return () => { cancelled = true; };
  }, [oathId]);

  const handleAccept = async () => {
    if (!oath) return;
    if (oath.status !== "pending" || !Number.isFinite(Date.parse(oath.deadline)) || Date.parse(oath.deadline) <= Date.now()) {
      setError("This invitation is no longer open or its deadline has passed.");
      return;
    }
    if (!user) {
      router.push(`/auth?redirect=/challenge/${oathId}`);
      return;
    }

    const isFinancial = (oath.stake_amount || 0) > 0;
    const stake = oath.stake_amount || 0;
    const fee = isFinancial ? (oath.stake_fee ?? calculateHouseCut(stake)) : 0;
    const total = isFinancial ? Number((stake + fee).toFixed(10)) : 0;

    if (isFinancial) {
      const confirmed = await confirmAction({
        title: "Accept Duo Challenge?",
        message: `Accepting this challenge locks your individual stake of ${formatCurrency(stake, region)} + ${formatCurrency(fee, region)} upfront platform fee (${formatCurrency(total, region)} total) into escrow. If you complete your daily proofs, your individual stake will be refunded. Do you consent to lock these funds?`,
        confirmLabel: `Lock ${formatCurrency(total, region)} & Accept`,
        cancelLabel: "Cancel",
        variant: "default",
      });
      if (!confirmed) return;
    }

    setAccepting(true);
    setError(null);
    try {
      const { error: acceptErr } = await acceptDuoChallenge(oath.id);
      if (acceptErr) {
        setError(acceptErr);
        return;
      }
      setAccepted(true);
      await refreshWallet();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Challenge could not be accepted. Try again.");
    } finally {
      setAccepting(false);
    }
  };

  if (loading) {
    return (
      <div className="invitation min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-[#09090b] text-zinc-950 dark:text-zinc-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 animate-spin border-t-zinc-400 dark:border-t-zinc-500 rounded-full" />
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-500">
            Loading Challenge
          </span>
        </div>
      </div>
    );
  }

  if (!oath) {
    return (
      <main className="invitation min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-[#09090b] px-4 py-8 text-zinc-950 dark:text-zinc-50">
        <section className="w-full max-w-md bg-white dark:bg-[#0a0a0f] p-6 sm:p-8 text-center">
          <AlertCircle className="mx-auto mb-4 h-8 w-8 text-red-600" />
          <h1 className="text-xl font-extrabold">Invitation unavailable</h1>
          <p role="alert" className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">{error ?? "This challenge does not exist or is no longer open."}</p>
          <Link href="/" className="mt-6 inline-flex min-h-11 w-full items-center justify-center bg-zinc-950 px-4 text-xs font-extrabold text-white dark:bg-zinc-100 dark:text-zinc-950">Back to OATH</Link>
        </section>
      </main>
    );
  }

  return (
    <div className="invitation min-h-screen flex flex-col items-center justify-center bg-zinc-50 dark:bg-[#09090b] text-zinc-950 dark:text-zinc-50 px-4 py-8 sm:px-6 sm:py-12 transition-colors duration-300">
      <div className="noise-overlay" aria-hidden="true" />
      <div className="scanline-overlay" aria-hidden="true" />

      <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain bg-white dark:bg-[#0a0a0f] p-5 sm:p-8 fade-in text-left">
        {/* Navigation */}
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </Link>
          <span className="px-2.5 py-1 text-xs font-extrabold bg-red-50 dark:bg-red-950/20 text-red-600">
            {isDemoSession() ? "Demo challenge" : "Duo challenge"}
          </span>
        </div>

        {accepted ? (
          <div className="text-center py-8 fade-in">
            <div className="w-16 h-16 bg-red-50 dark:bg-red-950/30 text-red-600 mx-auto flex items-center justify-center mb-4">
              <Check className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50 mb-2">
              Challenge Accepted
            </h2>
            <p className="text-sm font-bold text-zinc-700 dark:text-zinc-300 mb-6 leading-relaxed">
              Challenge accepted. Your proof is due by the deadline.
            </p>
            <Link
              href="/"
              className="inline-block w-full py-4 bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950 text-sm font-extrabold tracking-tight hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-all"
            >
              Enter Arena & Track Challenge
            </Link>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 flex items-center justify-center bg-red-50 dark:bg-red-950/20 text-red-600">
                <Swords className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50">
                  Head-to-Head Challenge
                </h1>
                <p className="text-xs font-bold text-zinc-500">
                  Invited by @{oath?.creator?.username ?? "challenger"}
                </p>
              </div>
            </div>

            {/* Oath Details Card */}
            <div className="p-5 bg-zinc-50 dark:bg-zinc-950/60 mb-6 space-y-4">
              <div>
                <span className="text-xs font-bold text-zinc-500 block mb-1">
                  The Oath You Must Fulfill
                </span>
                <p className="text-xl font-extrabold text-zinc-950 dark:text-zinc-50 leading-snug">
                  &ldquo;{oath?.oath_statement}&rdquo;
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-3">
                <div>
                  <span className="text-xs text-zinc-500 font-bold block">Your Individual Stake</span>
                  <span className="text-lg font-extrabold text-zinc-950 dark:text-zinc-100">
                    {formatCurrency(oath.stake_amount, region)}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-zinc-500 font-bold block">Upfront Platform Fee</span>
                  <span className="text-lg font-extrabold text-zinc-600 dark:text-zinc-400">
                    +{formatCurrency(oath.stake_fee ?? calculateHouseCut(oath.stake_amount), region)} (10%)
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                <span>Deadline: {oath ? new Date(oath.deadline).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""}</span>
              </div>
            </div>

            {/* Rules */}
            <div className="p-4 bg-zinc-100 dark:bg-zinc-900/30 text-xs space-y-1.5 mb-6 text-zinc-700 dark:text-zinc-400">
              {oath.stake_amount===0 ? <p>{oath.dare_text?"Dare Pact · If you miss, you agree to: "+oath.dare_text:oath.consequence_type==="rematch"?consequences.rematch[2]:oath.consequence_type==="public_shame"?consequences.public_shame[2]:"Each partner submits proof."}</p> : <><p>• <strong>Shared Accountability:</strong> Both partners lock equal individual stakes ({formatCurrency(oath.stake_amount, region)} each).</p>
              <p>• Both partners complete their own proofs. On success, each gets their own stake refunded—neither takes the other&apos;s money.</p></>}
            </div>

            {/* Error Message */}
            {error && (
              <div className="flex items-center gap-2 text-red-500 text-xs font-bold mb-4">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Action Buttons */}
            {user ? (
              <div className="space-y-3">
                {user.id === oath?.creator_id ? (
                  <div className="p-4 bg-zinc-100 dark:bg-zinc-900 text-xs text-center space-y-2">
                    <p className="font-bold text-zinc-950 dark:text-zinc-100">You created this challenge.</p>
                    {oath.status === "active" ? (
                      <div className="text-emerald-600 font-bold">
                        Challenge accepted by @{oath.opponent?.username || "opponent"}! Duel is active.
                      </div>
                    ) : oath.status === "cancelled" ? (
                      <div className="text-red-500 font-bold">
                        This challenge was cancelled and your escrow has been refunded.
                      </div>
                    ) : challengeExpired ? (
                      <div className="text-zinc-500 font-bold">
                        Challenge deadline has passed without an opponent.
                      </div>
                    ) : (
                      <>
                        <p className="text-zinc-600 dark:text-zinc-400">Share this link with your opponent so they can accept.</p>
                        <button
                          onClick={async () => {
                            const confirmed = await confirmAction({
                              title: "Cancel Duo Challenge?",
                              message: "Are you sure you want to cancel this challenge and reclaim your locked stake? The invitation link will be deactivated immediately.",
                              confirmLabel: "Cancel Challenge & Reclaim",
                              cancelLabel: "Keep Duo Open",
                              variant: "danger",
                              dangerWarning: "Your individual stake will be refunded back to your wallet.",
                            });
                            if (!confirmed) return;

                            const { error: cancelErr } = await cancelPendingOath(oath.id);
                            if (cancelErr) {
                              showToast(cancelErr, "error");
                            } else {
                              showToast("Challenge cancelled and escrow refunded to your wallet.", "success");
                              setOath((prev) => (prev ? { ...prev, status: "cancelled" } : null));
                              refreshWallet();
                            }
                          }}
                          className="px-4 py-2 bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors mt-2"
                        >
                          Cancel Challenge & Reclaim Escrow
                        </button>
                      </>
                    )}
                  </div>
                ) : oath.status !== "pending" || challengeExpired ? (
                  <div className="p-4 bg-zinc-100 dark:bg-zinc-900 text-xs text-center space-y-1">
                    <p className="font-bold text-zinc-800 dark:text-zinc-200">{challengeExpired ? "Invitation expired." : `Challenge is ${oath.status}.`}</p>
                    <p className="text-zinc-600 dark:text-zinc-400">Only a live pending invitation can be accepted.</p>
                  </div>
                ) : (
                  <>
                    <button
                      onClick={handleAccept}
                      disabled={accepting}
                      className="w-full py-4 text-sm font-extrabold tracking-tight transition-all bg-red-600 text-white hover:bg-red-700"
                    >
                      {accepting ? (
                        <span className="flex items-center justify-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin" /> Accepting challenge...
                        </span>
                      ) : oath.stake_amount > 0 ? (
                        `Lock ${formatCurrency(stakeWithFee(oath.stake_amount, oath.stake_fee), region)} & Accept Challenge`
                      ) : (
                        "Accept Challenge"
                      )}
                    </button>
                  </>
                )}
              </div>
            ) : (
              <Link
                href={`/auth?redirect=/challenge/${oathId}`}
                className="block text-center w-full py-4 bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950 text-sm font-extrabold tracking-tight hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-all"
              >
                Sign In to Accept Challenge
              </Link>
            )}
          </>
        )}
      </div>
    </div>
  );
}
