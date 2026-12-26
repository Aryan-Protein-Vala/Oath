"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  TrendingUp,
  TrendingDown,
  Wallet as WalletIcon,
  LogOut,
  AlertTriangle,
  Edit2,
  Mail,
  Globe,
  MapPin,
  Sun,
  Moon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { formatCurrency as utilsFormatCurrency, formatCurrencyPrecise as utilsFormatCurrencyPrecise, formatRelativeTime } from "@/lib/utils";
import type { Profile, Wallet, Transaction } from "@/lib/types";
import { useRegion, type Region } from "@/lib/region-context";
import { isMockMode } from "@/lib/data-hooks";
import { createClient } from "@/lib/supabase/client";
import UsernameModal from "./UsernameModal";

interface ProfileViewProps {
  profile: Profile;
  wallet: Wallet;
  transactions: Transaction[];
  onSignOut: () => void;
}

export default function ProfileView({ profile, wallet, transactions, onSignOut }: ProfileViewProps) {
  const { region, setRegion } = useRegion();
  const { resolvedTheme, setTheme } = useTheme();
  const [showEditUsernameModal, setShowEditUsernameModal] = useState(false);
  const isPenaltyBoxActive = !!profile.penalty_box_until && new Date(profile.penalty_box_until).getTime() > Date.now();
  const lossStreak = profile.loss_streak ?? 0;

  const resolvedOaths = profile.oaths_completed + profile.oaths_failed;
  const completionRate = resolvedOaths > 0
    ? Math.round((profile.oaths_completed / resolvedOaths) * 100)
    : 0;

  const winLossRatio = profile.oaths_failed > 0
    ? (profile.oaths_completed / profile.oaths_failed).toFixed(1)
    : profile.oaths_completed > 0
    ? `${profile.oaths_completed}.0`
    : "0.0";

  const reputationTier =
    profile.reputation_score >= 80
      ? "STALWART"
      : profile.reputation_score >= 50
      ? "RELIABLE"
      : "PARIAH";

  const repColor =
    profile.reputation_score >= 80
      ? "text-zinc-950 dark:text-zinc-200"
      : profile.reputation_score >= 50
      ? "text-zinc-700 dark:text-zinc-400"
      : "text-red-600 dark:text-red-500";

  return (
    <div className="account flex-1 min-h-0 flex flex-col sm:flex-row overflow-y-auto sm:overflow-hidden bg-zinc-50 dark:bg-transparent pb-16 sm:pb-0">
      {/* Profile summary */}
      <div className="w-full sm:w-72 shrink-0 flex flex-col sm:overflow-y-auto bg-white dark:bg-transparent">
        {/* Penalty Box Alert if benched */}
        {isPenaltyBoxActive && (
          <div className="p-4 bg-red-600 text-white">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 shrink-0 animate-bounce" />
              <span className="text-xs font-extrabold">PENALTY BOX LOCKOUT</span>
            </div>
            <p className="text-xs mt-1.5 text-red-100 font-bold leading-snug">
              Benched for 3 consecutive failures. Creating oaths and joining squads/lobbies is disabled.
            </p>
            <div className="mt-2 text-xs font-extrabold bg-red-950/70 p-2 flex flex-wrap justify-between items-center gap-1">
              <span>UNBENCH AT:</span>
              <span className="truncate">
                {new Date(profile.penalty_box_until!).toLocaleDateString()} {new Date(profile.penalty_box_until!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          </div>
        )}

        <h1 className="page-title">My <em>profile</em></h1>
        <div className="p-5">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center shrink-0">
              <span className="text-sm font-extrabold text-zinc-950 dark:text-zinc-300">
                {profile.username.substring(0, 2)}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-base font-extrabold text-zinc-950 dark:text-zinc-100 tracking-tight truncate">
                  @{profile.username}
                </p>
                <button
                  type="button"
                  onClick={() => setShowEditUsernameModal(true)}
                  className="px-2 py-0.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-200 text-xs font-bold transition-colors inline-flex items-center gap-1 shrink-0"
                  title="Edit username"
                >
                  <Edit2 className="w-2.5 h-2.5" />
                  <span>Edit</span>
                </button>
              </div>
              <p className="text-xs text-zinc-500">
                On the hook since {formatRelativeTime(profile.created_at)}
              </p>
            </div>
          </div>

          {/* Reputation */}
          <div className="mb-2">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-zinc-500">
                Reputation
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold px-1 py-0.5 text-zinc-600 dark:text-zinc-400">
                  {reputationTier}
                </span>
                <span className={`text-sm font-extrabold stake-number ${repColor}`}>
                  {profile.reputation_score}/100
                </span>
              </div>
            </div>
            <div className="progress-bar h-1 w-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className={`h-full transition-all ${
                  profile.reputation_score < 40 ? "bg-red-600" : "bg-zinc-900 dark:bg-zinc-300"
                }`}
                style={{ width: `${profile.reputation_score}%` }}
              />
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="stats grid grid-cols-2">
          <StatCell label="Created" value={profile.oaths_created} />
          <StatCell label="Completed" value={profile.oaths_completed} accent />
          <StatCell label="Failed" value={profile.oaths_failed} danger />
          <StatCell 
            label="Loss Streak" 
            value={`${lossStreak} / 3`} 
            danger={lossStreak >= 2} 
          />
          <StatCell label="Win/Loss" value={`${profile.oaths_completed}W / ${profile.oaths_failed}L`} />
          <StatCell label="Success" value={`${completionRate}%`} />
        </div>

        {/* Loss streak warning if approaching lockout */}
        {lossStreak > 0 && !isPenaltyBoxActive && (
          <div className="px-4 py-2 bg-red-500/10 flex items-center justify-between text-xs font-bold text-red-600 dark:text-red-400">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              {lossStreak} consecutive fail{lossStreak > 1 ? "s" : ""}
            </span>
            <span>{3 - lossStreak} more to Penalty Box</span>
          </div>
        )}

        {/* Money stats */}
        <div className="p-4 space-y-3">
          <MoneyRow label="Total staked" value={profile.total_staked} region={region} />
          <ReturnedStakes key={wallet.id} walletId={wallet.id} transactions={transactions} region={region} />
          <MoneyRow label="Stakes forfeited" value={profile.total_lost} negative region={region} />
        </div>

        {/* Wallet summary */}
        <div className="p-4 space-y-2">
          <p className="text-xs font-bold text-zinc-500 mb-2">
            {isMockMode() ? "Demo wallet · No real money" : "Your wallet · Where excuses get expensive"}
          </p>
          <div className="flex justify-between items-center">
            <span className="text-xs text-zinc-500 font-bold">Available</span>
            <span className="text-sm font-extrabold stake-number text-zinc-950 dark:text-zinc-200">
              {utilsFormatCurrencyPrecise(wallet.balance, region)}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-xs text-zinc-500 font-bold">Locked in active oaths</span>
            <span className="text-sm font-extrabold stake-number text-zinc-500">
              {utilsFormatCurrencyPrecise(wallet.escrow_locked, region)}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-xs text-zinc-500 font-bold">Total deposited</span>
            <span className="text-sm font-bold text-zinc-600 dark:text-zinc-400 stake-number">
              {utilsFormatCurrencyPrecise(wallet.total_deposited, region)}
            </span>
          </div>
        </div>

        {/* Mobile Quick Preferences (Region & Theme — hidden on desktop where TopNav has them) */}
        <div className="p-4 lg:hidden">
          <p className="text-xs font-bold text-zinc-500 mb-2">
            Preferences · Pick your poison
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setRegion(region === "global" ? "in" : "global")}
              className="flex items-center justify-center gap-2 py-2.5 px-3 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs font-bold"
            >
              {region === "global" ? <Globe className="w-3.5 h-3.5" /> : <MapPin className="w-3.5 h-3.5" />}
              <span>{region === "global" ? "Global · USD" : "India · INR"}</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              className="flex items-center justify-center gap-2 py-2.5 px-3 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs font-bold"
            >
              {resolvedTheme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{resolvedTheme === "dark" ? "Light Mode" : "Dark Mode"}</span>
            </button>
          </div>
        </div>

        {/* Support & Sign Out */}
        <div className="p-4 mt-auto space-y-2">
          <Link href="/connect" className="block text-center py-3 text-sm font-bold">Connected assistants</Link>
          <Link
            href="/contact"
            className="w-full flex items-center justify-center gap-2 py-2.5 text-xs font-bold text-zinc-900 dark:text-zinc-200 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 transition-colors"
          >
            <Mail className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-300" />
            Contact Us
          </Link>

          <button
            onClick={onSignOut}
            className="w-full flex items-center justify-center gap-2 py-3 text-xs font-bold text-zinc-700 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Right — Transaction History */}
      <div className="flex-1 min-h-0 flex flex-col sm:overflow-hidden bg-white dark:bg-transparent">
        <div className="px-5 py-4 bg-zinc-100 dark:bg-zinc-900/40">
          <h3 className="text-base font-extrabold tracking-tight text-zinc-950 dark:text-zinc-100">
            {isMockMode() ? "Demo transactions" : "Transaction history"}
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 font-bold">
            The Reaper keeps receipts. Up to 30 recent transactions.
          </p>
        </div>

        <div className="flex-1 sm:overflow-y-auto">
          {transactions.length === 0 ? (
            <div className="flex items-center justify-center h-48">
              <p className="text-xs font-bold text-zinc-500">No transactions. Your wallet sleeps soundly.</p>
            </div>
          ) : (
            transactions.map((tx, i) => <LedgerRow key={tx.id} tx={tx} index={i} region={region} />)
          )}
        </div>
      </div>

      {showEditUsernameModal && (
        <UsernameModal
          isOpen={true}
          mode="edit_profile"
          currentUsername={profile.username}
          onClose={() => setShowEditUsernameModal(false)}
        />
      )}
    </div>
  );
}

function StatCell({
  label,
  value,
  accent,
  danger,
}: {
  label: string;
  value: string | number;
  accent?: boolean;
  danger?: boolean;
}) {
  return (
    <div className="px-4 py-3">
      <p className="text-xs text-zinc-500 mb-0.5 font-bold">{label}</p>
      <p
        className={`text-xl font-extrabold stake-number ${
          danger ? "text-red-600" : accent ? "text-zinc-950 dark:text-zinc-200" : "text-zinc-700 dark:text-zinc-400"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

// The visible history is capped at 30. Sum oath releases independently, excluding
// withdrawal reversals, which also use the escrow_release transaction type.
function ReturnedStakes({ walletId, transactions, region }: {
  walletId: string;
  transactions: Transaction[];
  region: Region;
}) {
  const [total, setTotal] = useState<number | null>(null);
  const demo = isMockMode();
  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    async function load() {
      const db = createClient();
      let cents = 0;
      let cursor = "";
      const pageSize = 500;
      while (!controller.signal.aborted) {
        let query = db.from("transactions").select("id,amount")
          .eq("wallet_id", walletId).eq("type", "escrow_release")
          .eq("status", "completed").not("oath_id", "is", null)
          .is("refund_of", null).order("id").limit(pageSize);
        if (cursor) query = query.gt("id", cursor);
        const { data, error } = await query.abortSignal(controller.signal);
        if (controller.signal.aborted) return;
        if (error || !data) {
          setTotal(null);
          return;
        }
        for (const row of data) cents += Math.round(Number(row.amount) * 100);
        if (data.length < pageSize) {
          setTotal(cents / 100);
          return;
        }
        cursor = data[data.length - 1].id;
      }
    }
    void load();
    return () => controller.abort();
  }, [walletId, transactions, demo]);
  const amount = demo
    ? transactions.reduce((sum, tx) => tx.type === "escrow_release" && tx.oath_id ? sum + tx.amount : sum, 0)
    : total;
  return <MoneyRow label="Stakes returned" value={amount} positive region={region} />;
}

function MoneyRow({
  label,
  value,
  positive,
  negative,
  region,
}: {
  label: string;
  value: number | null;
  positive?: boolean;
  negative?: boolean;
  region: Region;
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-1.5">
        {positive && <TrendingUp className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-400" />}
        {negative && <TrendingDown className="w-3.5 h-3.5 text-red-600" />}
        {!positive && !negative && <WalletIcon className="w-3.5 h-3.5 text-zinc-500" />}
        <span className="text-xs text-zinc-600 dark:text-zinc-400 font-bold">{label}</span>
      </div>
      <span
        className={`text-sm font-extrabold stake-number ${
          positive ? "text-zinc-950 dark:text-zinc-300" : negative ? "text-red-600" : "text-zinc-700 dark:text-zinc-400"
        }`}
      >
        {value === null ? "—" : utilsFormatCurrency(value, region)}
      </span>
    </div>
  );
}

const TX_COLORS: Record<string, string> = {
  deposit: "text-zinc-950 dark:text-zinc-300",
  withdrawal: "text-red-600",
  escrow_lock: "text-zinc-600 dark:text-zinc-400",
  escrow_release: "text-zinc-950 dark:text-zinc-200",
  penalty: "text-red-600",
  reward: "text-zinc-950 dark:text-zinc-200",
  house_cut: "text-zinc-500",
};

const TX_PREFIX: Record<string, string> = {
  deposit: "+",
  withdrawal: "-",
  escrow_lock: "",
  escrow_release: "",
  penalty: "-",
  reward: "+",
  house_cut: "-",
};

function LedgerRow({ tx, index, region }: { tx: Transaction; index: number; region: Region }) {
  return (
    <div
      className="flex items-center justify-between px-5 py-3.5 hover:bg-zinc-100 dark:hover:bg-zinc-900/30 transition-colors fade-in"
      style={{ animationDelay: `${index * 30}ms` }}
    >
      <div className="flex-1 min-w-0">
        <p className="text-xs text-zinc-900 dark:text-zinc-300 font-bold truncate">{tx.description}</p>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-xs text-zinc-500 font-bold">
            {tx.type === "house_cut" ? "platform fee" : tx.type === "escrow_lock" ? "stake locked" : tx.type === "escrow_release" && tx.oath_id ? "stake returned" : tx.type.replace(/_/g, " ")}
          </span>
          <span className="text-zinc-400">·</span>
          <span className="text-xs text-zinc-500">
            {formatRelativeTime(tx.created_at)}
          </span>
        </div>
      </div>
      <span className={`text-sm font-extrabold stake-number ml-4 shrink-0 ${TX_COLORS[tx.type] ?? "text-zinc-500"}`}>
        {TX_PREFIX[tx.type]}{utilsFormatCurrency(tx.amount, region)}
      </span>
    </div>
  );
}
