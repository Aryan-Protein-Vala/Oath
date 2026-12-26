"use client";

import { wallOutcome } from "@/lib/utils";
import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Zap,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Camera,
  MessageSquare,
  Check,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import {
  useOaths,
  useSquadLobbies,
  useWall,
  useTransactions,
  isMockMode,
  passDailyWork,
  requestMoreProof,
  peerReviewProof,
  submitProof
} from "@/lib/data-hooks";
import { Oath, Proof, ProofStatus } from "@/lib/types";
import { formatCurrency, getTimeRemaining } from "@/lib/utils";
import { showToast } from "@/components/Toast";
import { confirmAction } from "@/components/ConfirmationModal";
import CreateLobbyModal from "@/components/CreateLobbyModal";
import CreateOathView from "@/components/CreateOathView";
import ChatRoom from "@/components/ChatRoom";
import WalletModal from "@/components/WalletModal";

type SimplifiedTab = "dashboard" | "create" | "community";

export default function SimplifiedPage() {
  const router = useRouter();
  const { user, profile, wallet, refreshWallet } = useAuth();
  const { oaths, refresh: refreshOaths } = useOaths();
  const { lobbies, refresh: refreshLobbies } = useSquadLobbies();
  const { entries: shameEntries } = useWall("shame");
  const { entries: honorEntries } = useWall("honor");
  const { transactions } = useTransactions();

  const [activeTab, setActiveTab] = useState<SimplifiedTab>("dashboard");
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [chatOath, setChatOath] = useState<Oath | null>(null);
  const [proofOath, setProofOath] = useState<Oath | null>(null);

  // Review modal state
  const [reviewModal, setReviewModal] = useState<{
    oath: Oath;
    type: "need_more_proof" | "reject";
  } | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  // Community sub-tab
  const [communityTab, setCommunityTab] = useState<"lobbies" | "shame" | "honor">("lobbies");

  // Filter oaths by role
  const isRefereeForOath = (oath: Oath): boolean => {
    if (!user) return false;
    if (oath.creator_id === user.id) return false;
    if (oath.oath_type === "solo") {
      const cleanUserEmail = user.email?.toLowerCase();
      const cleanUsername = profile?.username?.toLowerCase();
      const byNominees = oath.nominees?.some((n) => {
        if (n.nominee_user_id === user.id) return true;
        if (cleanUserEmail && n.email && n.email.toLowerCase() === cleanUserEmail) return true;
        if (cleanUsername && n.email) {
          const cleanNomineeEmail = n.email.toLowerCase();
          return cleanNomineeEmail === "@" + cleanUsername || cleanNomineeEmail === cleanUsername;
        }
        return false;
      });
      if (byNominees) return true;
      if (cleanUserEmail && oath.nominee_email && oath.nominee_email.toLowerCase() === cleanUserEmail) return true;
      if (cleanUsername && oath.nominee_email) {
        const cleanNominee = oath.nominee_email.toLowerCase();
        return cleanNominee === "@" + cleanUsername || cleanNominee === cleanUsername;
      }
      return false;
    }
    if (oath.oath_type === "duo" && oath.opponent_id === user.id) return true;
    return false;
  };

  // Categorize oaths into Two Lanes:
  // Lane 1: Action Required (Your Turn)
  // Lane 2: In Flight (Watching / Passive)
  const { actionRequiredOaths, inFlightOaths } = useMemo(() => {
    const actionRequired: Array<{ oath: Oath; role: "challenger" | "referee" | "member"; reason: string }> = [];
    const inFlight: Array<{ oath: Oath; role: "challenger" | "referee" | "member"; statusText: string }> = [];

    oaths.forEach((oath) => {
      if (oath.status !== "active") return;

      const isReferee = isRefereeForOath(oath);
      const isCreator = oath.creator_id === user?.id;
      const pendingProof = oath.proofs?.find((p) => p.status === "pending_review");
      const latestProof = pendingProof || (oath.proofs && [...oath.proofs].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]);

      if (isReferee) {
        // As a referee, action is required IF there is a pending proof
        if (latestProof && latestProof.status === "pending_review") {
          actionRequired.push({
            oath,
            role: "referee",
            reason: "Review submitted proof from challenger"
          });
        } else {
          inFlight.push({
            oath,
            role: "referee",
            statusText: "Waiting for challenger to submit proof"
          });
        }
      } else if (isCreator) {
        // As the creator/challenger
        if (latestProof?.status === "needs_more_proof") {
          actionRequired.push({
            oath,
            role: "challenger",
            reason: "Referee requested changes on your proof"
          });
        } else if (latestProof?.status === "pending_review") {
          inFlight.push({
            oath,
            role: "challenger",
            statusText: "Proof in review (24h countdown)"
          });
        } else if (latestProof?.status === "verified") {
          inFlight.push({
            oath,
            role: "challenger",
            statusText: "Today's milestone verified. Next opens tomorrow"
          });
        } else {
          // Proof due today!
          actionRequired.push({
            oath,
            role: "challenger",
            reason: "Daily proof due before deadline"
          });
        }
      } else {
        // Group member
        inFlight.push({
          oath,
          role: "member",
          statusText: "Squad oath in progress"
        });
      }
    });

    return { actionRequiredOaths: actionRequired, inFlightOaths: inFlight };
  }, [oaths, user]);

  // Handle pass work
  const handlePassTodayWork = async (oath: Oath) => {
    const confirmed = await confirmAction({
      title: "Pass Today's Work?",
      message: `Verify and approve today's proof for this oath? This will advance the streak.`,
      confirmLabel: "Pass Work",
      cancelLabel: "Cancel",
      variant: "default"
    });
    if (!confirmed) return;

    const targetProofId = oath.proofs?.find((p) => p.status === "pending_review")?.id || oath.proofs?.[0]?.id;
    setActionLoading(true);
    const { error } = await passDailyWork(oath.id, "Verified by referee via Simplified Dashboard", targetProofId);
    setActionLoading(false);

    if (error) {
      showToast(error, "error");
    } else {
      showToast("Work approved! Streak advanced.", "success");
      refreshOaths();
    }
  };

  // Handle reject / need more proof
  const handleConfirmReview = async () => {
    if (!reviewModal || !reviewNote.trim()) {
      showToast("Please enter a note / reason", "error");
      return;
    }

    const targetProofId = reviewModal.oath.proofs?.find((p) => p.status === "pending_review")?.id || reviewModal.oath.proofs?.[0]?.id;
    setActionLoading(true);
    if (reviewModal.type === "need_more_proof") {
      const { error } = await requestMoreProof(reviewModal.oath.id, reviewNote.trim(), targetProofId);
      setActionLoading(false);
      if (error) {
        showToast(error, "error");
      } else {
        showToast("Requested clearer proof from challenger.", "info");
        setReviewModal(null);
        setReviewNote("");
        refreshOaths();
      }
    } else {
      const { error } = await peerReviewProof(reviewModal.oath.id, false, reviewNote.trim(), targetProofId);
      setActionLoading(false);
      if (error) {
        showToast(error, "error");
      } else {
        showToast("Proof rejected. Challenger notified to re-submit before deadline.", "info");
        setReviewModal(null);
        setReviewNote("");
        refreshOaths();
      }
    }
  };

  return (
    <div className="compact-app min-h-[100dvh] bg-zinc-50 dark:bg-[#070709] text-zinc-950 dark:text-zinc-100 flex flex-col font-sans selection:bg-zinc-900 selection:text-white dark:selection:bg-zinc-100 dark:selection:text-zinc-900">
      {/* Top Banner comparing Simplified vs Original */}
      <div className="bg-zinc-950 dark:bg-zinc-900 text-white px-4 py-2.5 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 text-white font-extrabold text-xs">
            Quick view
          </span>
          <span className="hidden sm:inline text-zinc-400 font-medium">
            Your turn or theirs?
          </span>
        </div>
        <Link
          href="/"
          className="flex items-center gap-1.5 px-3 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Full app
        </Link>
      </div>

      {/* Main App Bar */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#070709]/95 backdrop-blur-md px-4 sm:px-8 py-3 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="text-xl sm:text-2xl font-extrabold tracking-tighter">
              OATH<span className="text-red-500">.</span>
            </span>
          </div>

          {/* 3 Core Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-zinc-100 dark:bg-zinc-900/60 p-1">
            <button
              onClick={() => setActiveTab("dashboard")}
              className={`px-4 py-1.5 text-xs font-extrabold transition-all ${
                activeTab === "dashboard"
                ? "bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-sm"
                : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100"
              }`}
            >
              Dashboard ({actionRequiredOaths.length > 0 ? actionRequiredOaths.length : "0"})
            </button>
            <button
              onClick={() => setActiveTab("create")}
              className={`px-4 py-1.5 text-xs font-extrabold transition-all ${
                activeTab === "create"
                ? "bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-sm"
                : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100"
              }`}
            >
              New Oath
            </button>
            <button
              onClick={() => setActiveTab("community")}
              className={`px-4 py-1.5 text-xs font-extrabold transition-all ${
                activeTab === "community"
                ? "bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-sm"
                : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100"
              }`}
            >
              Community & Lobbies
            </button>
          </nav>
        </div>

        {/* Right actions: Wallet & Profile */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowWalletModal(true)}
            className="flex items-center gap-2 px-3 py-1.5 bg-zinc-100 dark:bg-zinc-900 text-xs font-bold hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
          >
            <span className="text-zinc-500">WALLET:</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
              {formatCurrency(wallet?.balance ?? 0, "global")}
            </span>
          </button>
          {profile?.username && (
            <span className="hidden sm:inline-block text-xs font-bold text-zinc-600 dark:text-zinc-400 px-2.5 py-1">
              @{profile.username}
            </span>
          )}
        </div>
      </header>

      {/* Mobile Tab Bar */}
      <div className="md:hidden flex items-center bg-white dark:bg-[#070709] px-2 py-1.5">
        <button
          onClick={() => setActiveTab("dashboard")}
          className={`flex-1 py-2 text-center text-xs font-extrabold ${
            activeTab === "dashboard"
            ? " text-zinc-950 dark:text-zinc-100"
            : "text-zinc-500"
          }`}
        >
          Dashboard {actionRequiredOaths.length > 0 && `(${actionRequiredOaths.length})`}
        </button>
        <button
          onClick={() => setActiveTab("create")}
          className={`flex-1 py-2 text-center text-xs font-extrabold ${
            activeTab === "create"
            ? " text-zinc-950 dark:text-zinc-100"
            : "text-zinc-500"
          }`}
        >
          New Oath
        </button>
        <button
          onClick={() => setActiveTab("community")}
          className={`flex-1 py-2 text-center text-xs font-extrabold ${
            activeTab === "community"
            ? " text-zinc-950 dark:text-zinc-100"
            : "text-zinc-500"
          }`}
        >
          Lobbies
        </button>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6 md:p-8">
        {activeTab === "dashboard" && (
          <div className="space-y-8">
            {/* Quick Metrics Bar */}
            <div className="quick-stats grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3.5 bg-white dark:bg-zinc-900">
                <span className="text-xs text-zinc-500 font-bold block mb-1">
                  Active Oaths
                </span>
                <span className="text-xl sm:text-2xl font-extrabold">
                  {oaths.filter((o) => o.status === "active").length}
                </span>
              </div>
              <div className="p-3.5 bg-white dark:bg-zinc-900">
                <span className="text-xs text-zinc-500 font-bold block mb-1">
                  Action Required
                </span>
                <span className={`text-xl sm:text-2xl font-extrabold flex items-center gap-1.5 ${actionRequiredOaths.length > 0 ? "text-amber-500" : "text-emerald-500"}`}>
                  {actionRequiredOaths.length > 0 ? (
                    <>
                      <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block animate-pulse" />
                      {actionRequiredOaths.length}
                    </>
                  ) : (
                    <>
                      <Check className="w-5 h-5 text-emerald-500 inline-block" />
                      None
                    </>
                  )}
                </span>
              </div>
              <div className="col-span-2 sm:col-span-1 p-3.5 bg-white dark:bg-zinc-900">
                <span className="text-xs text-zinc-500 font-bold block mb-1">
                  Locked Escrow
                </span>
                <span className="text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(wallet?.escrow_locked ?? 0, "global")}
                </span>
              </div>
            </div>

            {/* ============================================================ */}
            {/* LANE 1: ACTION REQUIRED (YOUR TURN) */}
            {/* ============================================================ */}
            <section className="space-y-4">
              <div className="flex items-center justify-between pb-2">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-red-600 animate-pulse" />
                  <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                    YOUR TURN ({actionRequiredOaths.length})
                  </h2>
                </div>
                <span className="text-xs font-bold text-zinc-500">
                  Action Required Today
                </span>
              </div>

              {actionRequiredOaths.length === 0 ? (
                <div className="p-8 text-center bg-white dark:bg-zinc-900/40 border-dashed">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                  <p className="text-sm font-bold text-zinc-700 dark:text-zinc-300">
                    You are completely caught up!
                  </p>
                  <p className="text-xs text-zinc-500 mt-1">
                    No proofs are due from you right now, and no challenger is waiting on your review.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {actionRequiredOaths.map(({ oath, role, reason }) => {
                    const totalDays = oath.total_days ?? 1;
                    const currentDay = oath.current_day ?? 1;
                    const timeRem = getTimeRemaining(oath.daily_deadline || oath.deadline);

                    return (
                      <div
                        key={oath.id}
                        className="bg-white dark:bg-zinc-900 p-4 sm:p-5 space-y-4"
                      >
                        {/* Header Badge */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 text-xs font-extrabold">
                              {oath.oath_type}
                            </span>
                            <span className="px-2 py-0.5 bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-300 text-xs font-extrabold">
                              {reason}
                            </span>
                          </div>
                          <button
                            onClick={() => setChatOath(oath)}
                            className="p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-bold flex items-center gap-1 shrink-0"
                            title="Open Chat"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Chat</span>
                          </button>
                        </div>

                        {/* Statement */}
                        <div>
                          <h3 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-zinc-100 tracking-tight">
                            &ldquo;{oath.oath_statement}&rdquo;
                          </h3>
                          <div className="flex items-center gap-3 text-xs text-zinc-500 mt-1">
                            <span>Stake: <strong>{formatCurrency(oath.stake_amount, "global")}</strong></span>
                            <span>•</span>
                            <span className="text-red-600 dark:text-red-400 font-bold">
                              ⏳ Due in {timeRem.hours}h {timeRem.minutes}m
                            </span>
                          </div>
                        </div>

                        {/* Mechanical Streak Punch-Card (for multi-day oaths) */}
                        {totalDays > 1 && (
                          <div className="bg-zinc-100 dark:bg-zinc-950 p-3">
                            <div className="text-xs text-zinc-500 font-bold mb-2 flex justify-between">
                              <span>Accountability Punch-Card</span>
                              <span className="text-zinc-900 dark:text-zinc-100 font-bold">
                                Day {currentDay} of {totalDays}
                              </span>
                            </div>
                            <div className="grid grid-cols-7 gap-1 sm:gap-2">
                              {Array.from({ length: Math.min(totalDays, 14) }).map((_, idx) => {
                                const dayNum = idx + 1;
                                const isPassed = dayNum < currentDay;
                                const isToday = dayNum === currentDay;
                                return (
                                  <div
                                    key={dayNum}
                                    className={`py-1.5 text-center text-xs font-bold ${
                                      isPassed
                                      ? "bg-emerald-600 text-white "
                                      : isToday
                                      ? "text-white font-extrabold animate-pulse"
                                      : "bg-zinc-200 dark:bg-zinc-800 text-zinc-400 "
                                    }`}
                                  >
                                    {isPassed ? (
                                      <span className="flex items-center justify-center gap-0.5">
                                        <Check className="w-2.5 h-2.5 inline" /> D{dayNum}
                                      </span>
                                    ) : isToday ? (
                                      <span className="flex items-center justify-center gap-0.5">
                                        <Zap className="w-2.5 h-2.5 inline" /> D{dayNum}
                                      </span>
                                    ) : (
                                      <span>D{dayNum}</span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* SINGLE PRIMARY ACTION BUTTON */}
                        <div className="pt-2">
                          {role === "referee" ? (
                            <div className="flex flex-col sm:flex-row items-center gap-2">
                              <button
                                onClick={() => handlePassTodayWork(oath)}
                                disabled={actionLoading}
                                className="w-full sm:flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs transition-colors flex items-center justify-center gap-2"
                              >
                                <Check className="w-4 h-4" /> Pass Today&apos;s Work
                              </button>
                              <button
                                onClick={() => {
                                  setReviewModal({ oath, type: "need_more_proof" });
                                  setReviewNote("");
                                }}
                                disabled={actionLoading}
                                className="w-full sm:w-auto px-4 py-3 bg-amber-400 hover:bg-amber-500 text-zinc-950 font-extrabold text-xs transition-colors flex items-center justify-center gap-1.5"
                              >
                                <AlertTriangle className="w-4 h-4" /> Need More Proof
                              </button>
                              <button
                                onClick={() => {
                                  setReviewModal({ oath, type: "reject" });
                                  setReviewNote("");
                                }}
                                disabled={actionLoading}
                                className="w-full sm:w-auto px-4 py-3 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs transition-colors flex items-center justify-center gap-1.5"
                              >
                                <X className="w-4 h-4" /> Reject
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setChatOath(oath)}
                              className="w-full py-3.5 bg-zinc-950 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-950 font-extrabold text-xs transition-colors flex items-center justify-center gap-2"
                            >
                              <Camera className="w-4 h-4" /> Submit Today&apos;s Proof in Chat
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* ============================================================ */}
            {/* LANE 2: IN FLIGHT (WATCHING / WAITING) */}
            {/* ============================================================ */}
            <section className="space-y-4">
              <div className="flex items-center justify-between pb-2">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-zinc-400" />
                  <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                    IN FLIGHT ({inFlightOaths.length})
                  </h2>
                </div>
                <span className="text-xs font-bold text-zinc-500">
                  Passive Progress & Waiting
                </span>
              </div>

              {inFlightOaths.length === 0 ? (
                <div className="p-6 text-center bg-white dark:bg-zinc-900/20">
                  <p className="text-xs text-zinc-500">No passive oaths currently in flight.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {inFlightOaths.map(({ oath, statusText }) => (
                    <div
                      key={oath.id}
                      className="bg-white dark:bg-zinc-900/60 p-4 flex flex-col justify-between space-y-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="px-2 py-0.5 bg-zinc-100 dark:bg-zinc-800 text-xs font-bold">
                            {oath.oath_type}
                          </span>
                          <span className="text-xs text-zinc-500 font-bold">
                            {statusText}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold line-clamp-2">
                          &ldquo;{oath.oath_statement}&rdquo;
                        </h4>
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                          {formatCurrency(oath.stake_amount, "global")}
                        </span>
                        <button
                          onClick={() => setChatOath(oath)}
                          className="px-3 py-1.5 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-bold transition-colors flex items-center gap-1.5"
                        >
                          <MessageSquare className="w-3.5 h-3.5" /> Open Chat
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* 3-Step Creation Wizard */}
        {activeTab === "create" && (
          <SimplifiedCreationWizard
            onSuccess={() => {
              setActiveTab("dashboard");
              refreshOaths();
              refreshWallet();
            }}
          />
        )}

        {/* Community & Lobbies */}
        {activeTab === "community" && (
          <div className="space-y-6">
            <div className="flex items-center gap-2 pb-2">
              <button
                onClick={() => setCommunityTab("lobbies")}
                className={`px-4 py-1.5 text-xs font-extrabold ${
                  communityTab === "lobbies"
                  ? "bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950"
                  : "text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100"
                }`}
              >
                Public Lobbies ({lobbies.filter((l) => l.oath_type === "lobby").length})
              </button>
              <button
                onClick={() => setCommunityTab("shame")}
                className={`px-4 py-1.5 text-xs font-extrabold ${
                  communityTab === "shame"
                  ? "bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950"
                  : "text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100"
                }`}
              >
                Wall of Shame ({shameEntries.length})
              </button>
              <button
                onClick={() => setCommunityTab("honor")}
                className={`px-4 py-1.5 text-xs font-extrabold ${
                  communityTab === "honor"
                  ? "bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950"
                  : "text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100"
                }`}
              >
                Wall of Honor ({honorEntries.length})
              </button>
            </div>

            {communityTab === "lobbies" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {lobbies.filter((l) => l.oath_type === "lobby").map((lobby) => (
                  <div
                    key={lobby.id}
                    className="p-5 bg-white dark:bg-zinc-900 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 bg-indigo-600 text-white text-xs font-extrabold">
                        GLOBAL LOBBY
                      </span>
                      <span className="text-xs font-bold text-zinc-500">
                        {lobby.members?.length ?? 1}/{lobby.max_players ?? 10} Players
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold">
                      &ldquo;{lobby.oath_statement}&rdquo;
                    </h3>
                    <div className="flex items-center justify-between pt-2">
                      <span className="text-xs font-bold">
                        Buy-in: {formatCurrency(lobby.stake_amount, "global")}
                      </span>
                      <button
                        onClick={() => setChatOath(lobby)}
                        className="px-3 py-1.5 bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 text-xs font-extrabold"
                      >
                        View & Chat
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {communityTab === "shame" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {shameEntries.map((e) => (
                  <div key={e.id} className="p-4 bg-red-50 dark:bg-red-950/20 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-red-700 dark:text-red-400">@{e.username}</span>
                      <span className="text-zinc-500">{wallOutcome(e.stake_amount, true, "global")}</span>
                    </div>
                    <p className="text-sm font-bold">&ldquo;{e.oath_statement}&rdquo;</p>
                    {e.excuse && (
                      <p className="text-xs italic text-red-800 dark:text-red-300 bg-red-100 dark:bg-red-950/40 p-2">
                        Excuse: &ldquo;{e.excuse}&rdquo;
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {communityTab === "honor" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {honorEntries.map((e) => (
                  <div key={e.id} className="p-4 bg-emerald-50 dark:bg-emerald-950/20 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-emerald-700 dark:text-emerald-400">@{e.username}</span>
                      <span className="text-zinc-500">{wallOutcome(e.stake_amount, false, "global")}</span>
                    </div>
                    <p className="text-sm font-bold">&ldquo;{e.oath_statement}&rdquo;</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Review Modal (Need More Proof / Reject) */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white dark:bg-zinc-900 p-6">
            <h3 className="text-base font-extrabold mb-2">
              {reviewModal.type === "need_more_proof" ? "Request More Proof" : "Reject Proof as Fraud"}
            </h3>
            <p className="text-xs text-zinc-500 mb-4">
              {reviewModal.type === "need_more_proof"
                ? "Specify what clearer evidence is needed from the challenger:"
                : "Specify the exact reason for rejecting this oath:"}
            </p>
            <textarea
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Enter note..."
              className="w-full p-3 bg-zinc-50 dark:bg-zinc-950 text-sm mb-4 focus:outline-none"
              rows={3}
              autoFocus
            />
            <div className="flex items-center gap-3">
              <button
                onClick={handleConfirmReview}
                disabled={actionLoading}
                className={`flex-1 py-3 text-xs font-extrabold ${
                  reviewModal.type === "need_more_proof"
                  ? "bg-amber-400 hover:bg-amber-500 text-zinc-950"
                  : "bg-red-600 hover:bg-red-700 text-white"
                }`}
              >
                {actionLoading ? "Submitting..." : "Confirm Verdict"}
              </button>
              <button
                onClick={() => setReviewModal(null)}
                className="px-4 py-3 text-xs font-bold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Embedded Chat Modal */}
      {chatOath && (
        <ChatRoom oath={chatOath} onClose={() => { setChatOath(null); refreshOaths(); }} />
      )}

      {/* Embedded Wallet Modal */}
      {showWalletModal && wallet && (
        <WalletModal
          wallet={wallet}
          transactions={transactions}
          onRefresh={refreshWallet}
          onClose={() => { setShowWalletModal(false); refreshWallet(); }}
        />
      )}
    </div>
  );
}

// -------------------------------------------------------------
// Share the creation rules with the main app.
function SimplifiedCreationWizard({onSuccess}:{onSuccess:()=>void}){
  const {profile,wallet}=useAuth();
  const [lobby,setLobby]=useState(false);
  const props={walletBalance:wallet?.balance??0,penaltyBoxUntil:profile?.penalty_box_until};
  return <div className="max-w-2xl mx-auto">
    <button className="px-4 py-3 font-bold bg-surface text-sm" onClick={()=>setLobby(true)}>Open public lobby</button>
    <CreateOathView {...props} onOathCreated={onSuccess}/>
    {lobby&&<CreateLobbyModal {...props} onClose={()=>setLobby(false)} onCreated={onSuccess}/>}
  </div>
}
