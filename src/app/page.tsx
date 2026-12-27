"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import ActiveOathsView from "@/components/ActiveOathsView";
import CreateOathView from "@/components/CreateOathView";
import CommunityView from "@/components/CommunityView";
import ProfileView from "@/components/ProfileView";
import { Brand } from "@/components/ui/brand";
import LandingView from "@/components/LandingView";
import WalletModal from "@/components/WalletModal";
import NotificationsPanel, {useInbox} from "@/components/NotificationsPanel";
import UsernameModal from "@/components/UsernameModal";
import { showToast } from "@/components/Toast";
import { useAuth } from "@/lib/auth-context";
import { useOaths, useSquadLobbies, useWall, useTransactions, isMockMode } from "@/lib/data-hooks";
import { createClient } from "@/lib/supabase/client";
import {
  mockProfile,
  mockWallet,
  mockSquadOaths,
  mockWallOfShame,
  mockWallOfHonor,
  mockTransactions,
} from "@/lib/mock-data";

type View = "active" | "create" | "community" | "profile";

export default function Home() {
  const [currentView, setCurrentView] = useState<View>("active");
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const [target, setTarget] = useState<{id:string;key:number}>();

  const { user, profile, wallet, loading, signOut, refreshWallet } = useAuth();
  const userId = user?.id;
  const router = useRouter();

  // Real data hooks (only fire when user is logged in)
  const { oaths, loading: oathsLoading, refresh: refreshOaths } = useOaths();
  const { lobbies, refresh: refreshLobbies } = useSquadLobbies();
  const { entries: shameEntries } = useWall("shame");
  const { entries: honorEntries } = useWall("honor");
  const { transactions } = useTransactions();

  const inbox=useInbox(userId,showNotifications);

  // Handle return from PayPal redirect
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const paypalSuccess = params.get("paypal_success");
    const orderId = params.get("order_id");

    if (paypalSuccess === "true" && orderId) {
      window.history.replaceState({}, "", window.location.pathname);
      (async () => {
        try {
          const supabase = createClient();
          const { data: { session } } = await supabase.auth.getSession();
          const token = session?.access_token;

          const res = await fetch("/api/paypal/verify", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { "Authorization": `Bearer ${token}` } : {})
            },
            body: JSON.stringify({ paypal_order_id: orderId }),
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast("PayPal deposit completed successfully!", "success");
            refreshWallet();
          } else {
            showToast(data.error || "PayPal verification failed", "error");
          }
        } catch {
          showToast("Failed to verify PayPal payment", "error");
        }
      })();
    }
  }, [refreshWallet]);

  useEffect(() => {
    if (loading) return;
    const url = new URL(location.href);
    const id = url.searchParams.get("oath") ?? sessionStorage.getItem("pendingOath");
    if (!id || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) return;
    if (!userId) {
      sessionStorage.setItem("pendingOath", id);
      router.replace("/auth");
      return;
    }
    if (oathsLoading) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      sessionStorage.removeItem("pendingOath");
      url.searchParams.delete("oath");
      history.replaceState(history.state, "", url);
      setTarget({ id: id.toLowerCase(), key: Date.now() });
      setCurrentView("active");
    });
    return () => { cancelled = true };
  }, [loading, userId, oathsLoading, router]);

  if (loading) {
    return (
      <main role="status" className="grid min-h-dvh place-content-center justify-items-center gap-5">
        <Brand />
        <span className="sr-only">Checking your session…</span>
        <span aria-hidden className="h-1 w-16 rounded-full bg-red-600 motion-safe:animate-pulse" />
      </main>
    );
  }
  if (!user) return <LandingView />;

  if (!isMockMode() && (!profile || !wallet)) {
    return (
      <main className="min-h-[100dvh] grid place-items-center bg-zinc-50 p-6 text-center dark:bg-[#09090b]">
        <section className="max-w-md bg-white p-6 dark:bg-zinc-950">
          <h1 className="text-lg font-extrabold">Account data unavailable</h1>
          <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
            Oath could not load your account. No demo balance or mock data is shown in production.
          </p>
          <button className="mt-5 px-4 py-2 text-xs font-bold" onClick={() => void signOut()}>
            Sign out
          </button>
        </section>
      </main>
    );
  }

  // Fallback data is reachable only in the explicit development demo mode.
  const activeProfile = profile ?? mockProfile;
  const activeWallet = wallet ?? mockWallet;
  const activeOaths = oaths;
  const activeLobbies = (isMockMode() ? (lobbies.length > 0 ? lobbies : mockSquadOaths) : lobbies).filter((s) => s.oath_type === "lobby");
  const activeShame = isMockMode() ? (shameEntries.length > 0 ? shameEntries : mockWallOfShame) : shameEntries;
  const activeHonor = isMockMode() ? (honorEntries.length > 0 ? honorEntries : mockWallOfHonor) : honorEntries;
  const activeTx = isMockMode() ? (transactions.length > 0 ? transactions : mockTransactions) : transactions;

  const handleSignOut = async () => {
    await signOut();
    router.push("/");
  };

  const isPenaltyBoxActive = Boolean(
    activeProfile?.penalty_box_until && new Date(activeProfile.penalty_box_until).getTime() > Date.now()
  );

  const isGoogleUser = Boolean(
    user &&
    (user.app_metadata?.provider === "google" ||
      (Array.isArray(user.app_metadata?.providers) &&
        (user.app_metadata.providers as string[]).includes("google")) ||
      user.identities?.some((id) => id.provider === "google"))
  );

  const shouldShowGoogleUsernamePrompt = Boolean(
    isGoogleUser &&
    profile &&
    !profile.is_username_custom
  );

  return (
    <div className="dashboard h-full flex flex-col overflow-hidden bg-zinc-50 dark:bg-[#09090b] text-zinc-950 dark:text-zinc-50 transition-colors duration-300">
      {/* Top Navigation */}
      <TopNav
        wallet={activeWallet}
        currentView={currentView}
        onViewChange={(v) => {setTarget(undefined);setCurrentView(v as View)}}
        username={activeProfile.username}
        onWalletClick={() => setShowWalletModal(true)}
        onNotificationsClick={() => setShowNotifications(true)}
        unreadCount={inbox.items.length}
      />

      {/* Penalty Box Global Alert */}
      {isPenaltyBoxActive && (
        <div className="bg-red-600 text-white px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-inner z-20">
          <div className="flex items-center gap-2">
            <span className="bg-black text-red-500 px-1.5 py-0.5 text-xs font-extrabold">
              PENALTY BOX
            </span>
            <span>
              Account locked for 3 consecutive failures. Creating oaths and joining lobbies is suspended.
            </span>
          </div>
          <span className="text-xs tracking-tight font-extrabold">
            Expires {new Date(activeProfile.penalty_box_until!).toLocaleDateString()} {new Date(activeProfile.penalty_box_until!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      )}

      {/* Main Content */}
      <main className="workspace" id="main">
        {currentView === "active" && (
          <ActiveOathsView
            key={target?.key}
            initialOathId={target?.id}
            oaths={activeOaths}
            loading={oathsLoading}
            onProofSubmitted={() => { refreshOaths(); refreshWallet(); }}
            onCreateClick={() => {setTarget(undefined);setCurrentView("create")}}
          />
        )}
        {currentView === "create" && (
          <CreateOathView
            walletBalance={activeWallet.balance}
            penaltyBoxUntil={activeProfile.penalty_box_until}
            onOathCreated={() => { setCurrentView("active"); refreshOaths(); refreshLobbies(); refreshWallet(); }}
          />
        )}
        {currentView === "community" && (
          <CommunityView
            lobbiesProps={{
              squads: activeLobbies,
              wallet: activeWallet,
              penaltyBoxUntil: activeProfile.penalty_box_until,
              onJoined: () => { refreshOaths(); refreshLobbies(); refreshWallet(); },
              onCreateLobby: () => setCurrentView("create"),
            }}
            shameEntries={activeShame}
            honorEntries={activeHonor}
          />
        )}
        {currentView === "profile" && (
          <ProfileView
            profile={activeProfile}
            wallet={activeWallet}
            transactions={activeTx}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {/* Modals */}
      {showWalletModal && (
        <WalletModal
          wallet={activeWallet}
          transactions={activeTx}
          onClose={() => setShowWalletModal(false)}
          onRefresh={refreshWallet}
        />
      )}
      {showNotifications && (
        <NotificationsPanel
          inbox={inbox}
          onOpen={async id=>{
            setShowNotifications(false);
            if(!id){setShowWalletModal(true);return;}
            await refreshOaths();
            setTarget({id,key:Date.now()});
            setCurrentView("active");
          }}
          onClose={() => setShowNotifications(false)}
        />
      )}
      {shouldShowGoogleUsernamePrompt && (
        <UsernameModal
          isOpen={true}
          mode="google_onboarding"
          currentUsername={activeProfile.username}
        />
      )}
    </div>
  );
}
