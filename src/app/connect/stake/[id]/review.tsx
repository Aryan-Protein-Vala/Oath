"use client";
import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { useRegion } from "@/lib/region-context";
import { useTransactions } from "@/lib/data-hooks";
import { Brand } from "@/components/ui/brand";
import CreateOathView, {
  type StakeProposal,
} from "@/components/CreateOathView";
import WalletModal from "@/components/WalletModal";

export default function StakeReview({
  proposal,
  owner,
}: {
  proposal: StakeProposal;
  owner: string;
}) {
  const { user, profile, wallet, loading, refreshWallet } = useAuth();
  const { transactions } = useTransactions();
  const { region, setRegion, isInitializing, formatCurrency } = useRegion();
  const [show, setShow] = useState(false);
  if (loading || isInitializing)
    return (
      <main className="grid min-h-dvh place-items-center" role="status">
        Loading your proposal…
      </main>
    );
  if (!wallet || !profile || user?.id !== owner)
    return (
      <main className="p-8">
        Open this link with your connected OATH account.{" "}
        <Link href="/" className="underline">
          Back to OATH
        </Link>
      </main>
    );
  return (
    <div className="dashboard flex flex-col overflow-hidden">
      <header className="appbar">
        <Link href="/" aria-label="My oaths">
          <Brand />
        </Link>
        <div className="tools text-sm">
          <button
            aria-label="Toggle region"
            onClick={() => setRegion(region === "in" ? "global" : "in")}
          >
            {region === "in" ? "INR" : "USD"}
          </button>
          <button aria-label="Open wallet" onClick={() => setShow(true)}>
            {formatCurrency(wallet.balance)}
          </button>
        </div>
      </header>
      <main className="workspace">
        <CreateOathView
          proposal={proposal}
          walletBalance={wallet.balance}
          penaltyBoxUntil={profile.penalty_box_until}
          onOathCreated={() => window.location.replace("/")}
        />
      </main>
      {show && (
        <WalletModal
          wallet={wallet}
          transactions={transactions}
          onRefresh={refreshWallet}
          onClose={() => setShow(false)}
        />
      )}
    </div>
  );
}
