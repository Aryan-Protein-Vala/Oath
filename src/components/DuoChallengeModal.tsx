"use client";
import { isFutureDeadline } from "@/lib/client-time";

import {ArrowRight as VectorArrow} from "lucide-react";
import { calculateHouseCut, stakeWithFee } from "@/lib/utils";
import { useState, useEffect } from "react";
import {
  X,
  Users,
  DollarSign,
  Zap,
  UserCheck,
  Swords,
  Loader2,
  CheckCircle,
  Copy,
  Check,
} from "lucide-react";
import { createDuoChallenge, cancelDuoChallenge } from "@/lib/data-hooks";
import { formatCurrency, convertToUSD, convertToLocal, parseMoney } from "@/lib/utils";
import { showToast } from "./Toast";
import { confirmAction } from "./ConfirmationModal";
import type { Wallet } from "@/lib/types";
import { useCurrencyInput, useRegion } from "@/lib/region-context";

interface DuoChallengeModalProps {
  wallet: Wallet;
  onClose: () => void;
  onSuccess: () => void;
}

export default function DuoChallengeModal({ wallet, onClose, onSuccess }: DuoChallengeModalProps) {
  const [step, setStep] = useState<"setup" | "invite" | "done">("setup");
  const [statement, setStatement] = useState("");
  const [deadline, setDeadline] = useState("");
  const [stake, setStake] = useCurrencyInput();
  const [opponentUsername, setOpponentUsername] = useState("");
  const [loading, setLoading] = useState(false);
  const [oathId, setOathId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const { region } = useRegion();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const stakeNum = parseMoney(stake);
  const stakeUsd = convertToUSD(stakeNum, region);
  const feeUsd = calculateHouseCut(stakeUsd);
  const totalUsd = stakeWithFee(stakeUsd);
  const isOverBudget = totalUsd > wallet.balance;
  const inviteLink = oathId ? `${typeof window !== "undefined" ? window.location.origin : ""}/challenge/${oathId}` : "";

  const handleCreate = async () => {
    if (!statement.trim() || statement.trim().length > 500 || stakeUsd <= 0 || !deadline) {
      showToast("Add a statement (up to 500 characters), positive stake, and deadline.", "error");
      return;
    }
    let deadlineDate: Date;
    if (!deadline.includes("T")) {
      const [year, month, day] = deadline.split("-").map(Number);
      deadlineDate = new Date(year, month - 1, day, 23, 59, 59, 999);
    } else {
      deadlineDate = new Date(deadline);
    }
    if (!isFutureDeadline(deadlineDate)) {
      showToast("Deadline must be in the future.", "error");
      return;
    }
    if (isOverBudget) {
      showToast("Your available balance is too low.", "error");
      return;
    }

    setLoading(true);
    try {
      const { oath, error } = await createDuoChallenge({
        oath_statement: statement,
        deadline: deadlineDate.toISOString(),
        stake_amount: stakeUsd,
        opponent_username: opponentUsername.trim() || undefined,
      });

      if (error || !oath) {
        showToast(error ?? "Failed to create challenge.", "error");
        return;
      }

      setOathId(oath.id);
      setStep("invite");
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : "Could not create challenge. Check your connection and try again.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("Could not access clipboard. Copy the invitation link manually.", "error");
    }
  };

  const handleCancel = async () => {
    if (!oathId) return;
    const confirmed = await confirmAction({
      title: "Cancel Challenge Invitation?",
      message: "Cancel this duel invitation and refund your locked stake immediately?",
      confirmLabel: "Cancel Invitation & Refund",
      cancelLabel: "Keep Invitation",
      variant: "danger",
      dangerWarning: "Your locked escrow will be refunded back to your wallet.",
    });
    if (!confirmed) return;

    setLoading(true);
    try {
      const { error } = await cancelDuoChallenge(oathId);
      if (error) {
        showToast(error, "error");
        return;
      }
      showToast("Invitation cancelled. Your stake is back in your wallet.", "success");
      onSuccess();
      onClose();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Unable to cancel invitation.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="duo-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain bg-white dark:bg-[#0a0a0f] fade-in">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4">
          <div className="flex items-center gap-2">
            <Swords className="w-5 h-5 text-red-500" />
            <h3 id="duo-modal-title" className="text-sm font-extrabold text-zinc-950 dark:text-zinc-100 tracking-tight">DUO CHALLENGE</h3>
          </div>
          <button onClick={onClose} aria-label="Close modal" className="text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-200 transition-colors p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step: Setup */}
        {step === "setup" && (
          <div className="p-5 space-y-4">
            {/* Oath Statement */}
            <div>
              <label className="text-xs text-zinc-500 dark:text-zinc-400 mb-1.5 block font-bold">
                The Shared Oath
              </label>
              <textarea
                maxLength={500}
                value={statement}
                onChange={(e) => setStatement(e.target.value)}
                placeholder="Both of you swear to..."
                className="w-full px-3.5 py-3 text-sm bg-zinc-50 dark:bg-zinc-950/50 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 resize-none transition-colors outline-none"
                rows={2}
              />
            </div>

            {/* Opponent (optional) */}
            <div>
              <label className="text-xs text-zinc-500 dark:text-zinc-400 mb-1.5 block font-bold">
                Opponent username (optional)
              </label>
              <div className="flex items-center gap-2">
                <span className="text-zinc-500 dark:text-zinc-400 text-sm font-bold">@</span>
                <input
                  type="text"
                  value={opponentUsername}
                  onChange={(e) => setOpponentUsername(e.target.value)}
                  placeholder="their_username"
                  className="flex-1 px-3 py-2.5 text-sm bg-zinc-50 dark:bg-zinc-950/50 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 transition-colors outline-none"
                />
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-500 mt-1">
                Leave empty to send an invite link instead.
              </p>
            </div>

            {/* Stake + Deadline */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-zinc-50 dark:bg-zinc-950/50">
                <label className="text-xs text-zinc-500 dark:text-zinc-400 mb-1.5 block font-bold">
                  Each stake
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="text-zinc-500 dark:text-zinc-400 font-extrabold text-lg">{region === "in" ? "₹" : "$"}</span>
                  <input
                    type="number"
                    step="0.01" value={stake}
                    onChange={(e) => setStake(e.target.value)}
                    placeholder="0"
                    className="flex-1 min-w-0 text-2xl font-extrabold text-zinc-950 dark:text-zinc-100 bg-transparent stake-number outline-none border-none"
                  />
                </div>
                {stake && stakeUsd <= 0 && <p role="alert" className="text-xs mt-2">Enter a positive amount with up to two decimals worth at least one US cent.</p>}
                {stakeUsd > 0 && convertToLocal(stakeUsd, region) !== stakeNum && <p className="text-xs mt-2">Stake adjusted to {formatCurrency(stakeUsd, region)} because balances settle in USD cents.</p>}
                {isOverBudget && (
                  <p className="text-xs text-red-500 font-bold mt-1">Over budget</p>
                )}
              </div>
              <div className="p-3 bg-zinc-50 dark:bg-zinc-950/50">
                <label className="text-xs text-zinc-500 dark:text-zinc-400 mb-1.5 block font-bold">
                  Deadline
                </label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  min={new Date().toISOString().split("T")[0]}
                  className="w-full text-sm bg-transparent text-zinc-900 dark:text-zinc-100 outline-none border-none"
                />
              </div>
            </div>

            {/* How it works */}
            <div className="p-3 bg-zinc-50 dark:bg-zinc-950/30 space-y-1.5">
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-2 font-bold">
                How Duo Works
              </p>
              <Rule icon={<UserCheck className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-300" />} text="Each player locks an equal individual stake into escrow" />
              <Rule icon={<Users className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-300" />} text="Both players submit daily proofs; each partner reviews the other's evidence" />
              <Rule icon={<DollarSign className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-300" />} text="On completion, each participant gets their own 100% stake refunded" />
            </div>

            {/* Preview */}
            {statement && stakeNum > 0 && (
              <div className="p-3 bg-zinc-100 dark:bg-zinc-950/80 fade-in">
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mb-1.5 font-bold">Preview</p>
                <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  Both players lock an individual stake of{" "}
                  <span className="font-bold text-zinc-950 dark:text-zinc-100">{formatCurrency(stakeUsd, region)}</span>.
                  Each pays {formatCurrency(totalUsd, region)} including a non-refundable fee of {formatCurrency(feeUsd, region)}. Complete the oath to get the stake back.
                </p>
              </div>
            )}

            <button
              onClick={handleCreate}
              disabled={!statement || stakeUsd <= 0 || isOverBudget || loading}
              className={`w-full flex items-center justify-center gap-2 py-3 text-sm font-extrabold transition-all ${
                !statement || stakeUsd <= 0 || isOverBudget || loading
                ? "bg-zinc-200 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-600 cursor-not-allowed "
                : "bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
              }`}
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              {loading ? "Creating..." : "Create Challenge"}
            </button>
          </div>
        )}

        {/* Step: Invite */}
        {step === "invite" && (
          <div className="p-5 space-y-4 fade-in">
            <div className="flex flex-col items-center text-center py-4">
              <CheckCircle className="w-10 h-10 text-emerald-500 mb-3" />
              <h3 className="text-base font-extrabold text-zinc-950 dark:text-zinc-100">Challenge Created</h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                Your stake is already locked. The other player must accept and lock an equal stake before the deadline.
              </p>
            </div>

            <div className="bg-zinc-50 dark:bg-zinc-900/50 p-3 flex items-center gap-3">
              <p className="flex-1 text-xs text-zinc-800 dark:text-zinc-300 truncate">{inviteLink}</p>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-zinc-950 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>

            <div className="text-xs text-zinc-500 dark:text-zinc-400 space-y-1">
              <p><VectorArrow size={15} className="inline"/> Your stake was locked when the challenge was created.</p>
              <p><VectorArrow size={15} className="inline"/> Acceptance closes at the oath deadline; cancel below to return your stake.</p>
              <p><VectorArrow size={15} className="inline"/> Only the invited opponent can verify completion.</p>
            </div>

            <button
              onClick={handleCancel}
              disabled={loading}
              className="w-full py-2.5 text-red-700 dark:text-red-400 text-xs font-extrabold hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50"
            >
              {loading ? "Cancelling..." : "Cancel invitation & return stake"}
            </button>
            <button
              onClick={() => { onSuccess(); onClose(); }}
              className="w-full py-3 bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 text-sm font-extrabold transition-all"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Rule({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-zinc-600 dark:text-zinc-400">{icon}</span>
      <span className="text-xs text-zinc-600 dark:text-zinc-400">{text}</span>
    </div>
  );
}
