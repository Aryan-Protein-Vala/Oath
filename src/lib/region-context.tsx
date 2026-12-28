"use client";

import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import { stakeQuote, convertToLocal, parseMoney, formatCurrency as utilsFormatCurrency } from "./utils";

export type Region = "global" | "in";

interface RegionContextType {
  region: Region;
  setRegion: (r: Region) => void;
  isInitializing: boolean;
  formatCurrency: (usdAmount: number) => string;
}

const RegionContext = createContext<RegionContextType>({
  region: "global",
  setRegion: () => {},
  isInitializing: true,
  formatCurrency: (amt) => `$${amt}`,
});

export function RegionProvider({ children }: { children: React.ReactNode }) {
  const [region, setRegionState] = useState<Region>("global");
  const [isInitializing, setIsInitializing] = useState(true);

  const pendingDetection = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    pendingDetection.current = controller;
    const detectRegion = async (): Promise<Region> => {
      try {
        const saved = localStorage.getItem("oath_region");
        if (saved === "global" || saved === "in") return saved;
      } catch {
        // Storage is optional in private browsing.
      }
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz === "Asia/Kolkata" || tz === "Asia/Calcutta") return "in";

      const res = await fetch("https://ipapi.co/json/", { signal: controller.signal });
      if (!res.ok) return "global";
      const data = await res.json();
      return data.country_code === "IN" || data.country === "IN" ? "in" : "global";
    };
    const timeout = window.setTimeout(() => {
      controller.abort();
      setIsInitializing(false);
    }, 4000);
    void detectRegion().catch(() => "global" as const).then((detected) => {
      window.clearTimeout(timeout);
      if (controller.signal.aborted) return;
      setRegionState(detected);
      setIsInitializing(false);
    });
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  const setRegion = (newRegion: Region) => {
    pendingDetection.current?.abort();
    setIsInitializing(false);
    setRegionState(newRegion);
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("oath_region", newRegion);
      }
    } catch (e) {
      console.warn("Could not save region preference to localStorage", e);
    }
  };

  const formatCurrency = (usdAmount: number) => {
    return utilsFormatCurrency(usdAmount, region);
  };

  return (
    <RegionContext.Provider value={{ region, setRegion, isInitializing, formatCurrency }}>
      {children}
    </RegionContext.Provider>
  );
}

export function useRegion() {
  return useContext(RegionContext);
}

// Keep the original input so switching back never compounds rounding.
export function useCurrencyInput(initial?: {raw:string;region:Region}) {
  const { region } = useRegion();
  const [draft, setDraft] = useState(initial ?? { raw: "", region });
  const quote = stakeQuote(parseMoney(draft.raw), draft.region);
  const usd = quote.stakeUsd;
  const value = region === draft.region
    ? draft.raw
    : usd > 0 ? convertToLocal(usd, region).toFixed(2) : "";
  // Round only the converted estimate. Itemizing converted parts can add an extra cent.
  const formatStake = (amountUsd: number) => utilsFormatCurrency(amountUsd, draft.region);
  const estimate = region !== draft.region && usd > 0
    ? `Approx. ${utilsFormatCurrency(quote.totalUsd, region)} including the fee. Stake set in ${quote.currency}. Edit the amount to switch to ${region === "in" ? "INR" : "USD"}.`
    : null;
  return [value, (raw: string) => setDraft({ raw, region }), { ...quote, formatStake, estimate }] as const;
}
