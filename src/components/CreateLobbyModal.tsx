import { usePenaltyBox, isFutureDeadline } from "@/lib/client-time";
import { stakeWithFee, calculateHouseCut } from "@/lib/utils";
import { useState } from "react";
import { X, Users, DollarSign, Calendar, Target, Plus, Shield, AlertTriangle, Check } from "lucide-react";
import { createOath } from "@/lib/data-hooks";
import { showToast } from "./Toast";
import { formatCurrency, convertToUSD, convertToLocal, parseMoney } from "@/lib/utils";
import { useCurrencyInput, useRegion } from "@/lib/region-context";

interface CreateLobbyModalProps {
  walletBalance: number;
  penaltyBoxUntil?: string | null;
  onClose: () => void;
  onCreated: () => void;
}

export default function CreateLobbyModal({ walletBalance, penaltyBoxUntil, onClose, onCreated }: CreateLobbyModalProps) {
  const [statement, setStatement] = useState("");
  const [stakeAmount, setStakeAmount] = useCurrencyInput();
  const [deadline, setDeadline] = useState("");
  const [maxPlayers, setMaxPlayers] = useState(10);
  const [submitting, setSubmitting] = useState(false);
  const { region } = useRegion();

  const isPenaltyBoxActive = usePenaltyBox(penaltyBoxUntil);

  const stakeNum = parseMoney(stakeAmount);
  const stakeUsd = convertToUSD(stakeNum, region);
  const feeUsd = calculateHouseCut(stakeUsd);
  const totalChargedUsd = stakeWithFee(stakeUsd);
  const isOverBudget = totalChargedUsd > walletBalance;

  const handleSubmit = async () => {
    if (isPenaltyBoxActive) {
      showToast("Account locked in Penalty Box. Opening lobbies is suspended.", "error");
      return;
    }
    if (!statement.trim()) {
      showToast("Lobby needs a goal.", "error");
      return;
    }
    if (stakeUsd <= 0) {
      showToast("A stake is required.", "error");
      return;
    }
    if (isOverBudget) {
      showToast("Insufficient funds for this stake.", "error");
      return;
    }
    if (!deadline) {
      showToast("Set a deadline.", "error");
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

    setSubmitting(true);
    const { error } = await createOath({
      oath_statement: statement.trim(),
      deadline: deadlineDate.toISOString(),
      oath_type: "lobby",
      verification_method: "peer",
      consequence_type: "fiat",
      stake_amount: stakeUsd,
      min_players: 2,
      max_players: maxPlayers,
      group_mode: "survival",
    });
    setSubmitting(false);

    if (error) {
      showToast(error, "error");
    } else {
      showToast("Lobby created! Waiting for challengers.", "success");
      onCreated();
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="bg-white dark:bg-[#0a0a0f] w-full max-w-md flex flex-col max-h-[90dvh] sm:max-h-[90vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 bg-zinc-100 dark:bg-zinc-900/50">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5" />
            <h2 className="text-xl font-extrabold tracking-tight">Create Lobby</h2>
          </div>
          <button onClick={onClose} aria-label="Close modal" className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-5 sm:space-y-6">
          {isPenaltyBoxActive && (
            <div className="p-3 bg-red-500/10 text-center">
              <p className="text-xs font-bold text-red-500 flex items-center justify-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> Benched in Penalty Box
              </p>
              <p className="text-xs text-zinc-500 mt-0.5">
                Account suspended until {new Date(penaltyBoxUntil!).toLocaleDateString()} {new Date(penaltyBoxUntil!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-2 flex items-center gap-2">
              <Target className="w-3.5 h-3.5" />
              Lobby Goal
            </label>
            <input
              type="text"
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              placeholder="E.g., Read 20 pages a day"
              className="w-full bg-transparent text-base sm:text-sm font-bold p-2 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-2 flex items-center gap-2">
                <DollarSign className="w-3.5 h-3.5" />
                Stake
              </label>
              <div className="relative">
                <span className="absolute left-0 top-1/2 -translate-y-1/2 text-sm font-extrabold pl-2">
                  {formatCurrency(0, region).charAt(0)}
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01" value={stakeAmount}
                  onChange={(e) => setStakeAmount(e.target.value)}
                  placeholder="50"
                  className="w-full bg-transparent text-base sm:text-sm font-bold py-2 pl-6 focus:outline-none"
                />
              </div>
                {stakeAmount && stakeUsd <= 0 && <p role="alert" className="text-xs mt-2">Enter a positive amount with up to two decimals worth at least one US cent.</p>}
                {stakeUsd > 0 && convertToLocal(stakeUsd, region) !== stakeNum && <p className="text-xs mt-2">Stake adjusted to {formatCurrency(stakeUsd, region)} because balances settle in USD cents.</p>}
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-2 flex items-center gap-2">
                <Users className="w-3.5 h-3.5" />
                Max Players
              </label>
              <select
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(parseInt(e.target.value))}
                className="w-full bg-transparent text-base sm:text-sm font-bold p-2 focus:outline-none"
              >
                {[4, 6, 8, 10].map(n => (
                  <option key={n} value={n}>{n} Players</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-2 flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5" />
              Deadline
            </label>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full bg-transparent text-base sm:text-sm font-bold p-2 focus:outline-none"
            />
          </div>

          {stakeNum > 0 && (
            <div className="p-3 bg-zinc-100 dark:bg-zinc-900 text-xs space-y-1">
              <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                <span>Buy-in Escrow Stake:</span>
                <span className="font-bold text-zinc-900 dark:text-zinc-100">{formatCurrency(stakeUsd, region)}</span>
              </div>
              <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                <span>Platform Fee (+10% upfront):</span>
                <span className="font-bold text-amber-600 dark:text-amber-400">+{formatCurrency(feeUsd, region)}</span>
              </div>
              <div className="pt-1 flex justify-between font-bold text-zinc-950 dark:text-zinc-50">
                <span>Total Charged from Wallet:</span>
                <span className={isOverBudget ? "text-red-500" : "text-emerald-600 dark:text-emerald-400"}>
                  {formatCurrency(totalChargedUsd, region)}
                </span>
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 pt-0.5 leading-relaxed flex items-start gap-1">
                <Check className="w-3 h-3 text-zinc-500 shrink-0 mt-0.5" />
                <span>Non-refundable 10% platform fee is retained by Oath. Winners recover 100% of their buy-in stake. If failed, the buy-in is forfeited and the 10% fee remains with Oath.</span>
              </div>
            </div>
          )}
          
          {isOverBudget && (
            <p className="text-xs text-red-600 dark:text-red-500">
              Insufficient balance. You need {formatCurrency(totalChargedUsd, region)} ({formatCurrency(stakeUsd, region)} stake + 10% platform fee).
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-zinc-50 dark:bg-zinc-900/50 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <button
            onClick={handleSubmit}
            disabled={submitting || isOverBudget || !statement || stakeUsd <= 0 || !deadline || isPenaltyBoxActive}
            className="w-full py-3.5 bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 font-extrabold text-xs hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 min-h-[44px]"
          >
            {submitting ? "Opening Lobby..." : isPenaltyBoxActive ? "Locked in Penalty Box" : (
              <>
                <Plus className="w-4 h-4" />
                Lock {formatCurrency(totalChargedUsd, region)} & Launch Lobby
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
