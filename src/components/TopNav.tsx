"use client";
import Link from "next/link";
import {
  OathScroll,
  GhostCrew,
  BonePen,
  Hood,
  BiteWallet,
  GhostBell,
} from "./ui/oath-icons";
import { Sun, Moon, Mail } from "lucide-react";
import { useTheme } from "next-themes";
import { formatCurrencyPrecise } from "@/lib/utils";
import { useRegion } from "@/lib/region-context";
import type { Wallet as WalletType } from "@/lib/types";
import { Brand } from "./ui/brand";
interface TopNavProps {
  wallet: WalletType;
  currentView: string;
  onViewChange: (view: string) => void;
  username: string;
  onWalletClick: () => void;
  onNotificationsClick: () => void;
  unreadCount?: number;
}
const tabs = [
  ["active", "My oaths", OathScroll],
  ["create", "Create", BonePen],
  ["community", "Community", GhostCrew],
  ["profile", "Profile", Hood],
] as const;
export default function TopNav({
  wallet,
  currentView,
  onViewChange,
  username,
  onWalletClick,
  onNotificationsClick,
  unreadCount,
}: TopNavProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const { region, setRegion } = useRegion();
  return (
    <header className="appbar blueprint">
      <button onClick={() => onViewChange("active")}>
        <Brand />
      </button>
      <nav aria-label="Dashboard">
        {tabs.map(([key, label, Icon]) => (
          <button
            key={key}
            aria-current={key === currentView ? "page" : undefined}
            title={key === "profile" ? username : label}
            onClick={() => onViewChange(key)}
          >
            <Icon />
            {label}
          </button>
        ))}
      </nav>
      <div className="tools">
        <Link href="/contact" aria-label="Contact support">
          <Mail />
        </Link>
        <button
          onClick={() => {
            const india = region === "global";
            setRegion(india ? "in" : "global");
          }}
          aria-label="Toggle region"
          title={
            region === "global"
              ? "Switch to India · INR"
              : "Switch to Global · USD"
          }
        >
          {region === "global" ? "USD" : "INR"}
        </button>
        <button
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          aria-label="Toggle theme"
        >
          <Sun className="hidden dark:block" />
          <Moon className="dark:hidden" />
        </button>
        <button
          onClick={onNotificationsClick}
          aria-label={"Notifications, " + (unreadCount || 0) + " unread"}
        >
          <GhostBell />
          {!!unreadCount && <b>{unreadCount}</b>}
        </button>
        <button className="balance" onClick={onWalletClick} title="Wallet">
          <BiteWallet />
          <span>
            {formatCurrencyPrecise(wallet.balance, region)}
            <small>
              {formatCurrencyPrecise(wallet.escrow_locked, region)} locked
            </small>
          </span>
        </button>
      </div>
    </header>
  );
}
