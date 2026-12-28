// ============================================================
// OATH — Utility Functions
// ============================================================

const configuredRate = Number(process.env.NEXT_PUBLIC_INR_PER_USD ?? 90);
const rateUnits = Math.round(configuredRate * 100000);
if (
  !Number.isFinite(configuredRate) ||
  configuredRate < 1 ||
  configuredRate > 1000 ||
  rateUnits / 100000 !== configuredRate
) {
  throw new Error("Invalid INR_PER_USD rate");
}

type Region = "global" | "in";
const cents = (amount: number) => Math.round(amount * 100);

export function wallOutcome(amount: number, failed: boolean, region: Region) {
  if (!(amount > 0)) return failed ? "Oath broken" : "Oath kept";
  return formatCurrency(amount, region) + (failed ? " forfeited" : " returned");
}

export function parseMoney(input: string): number {
  return /^(?:[0-9]+(?:[.][0-9]{0,2})?|[.][0-9]{1,2})$/.test(input) &&
    Number.isSafeInteger(cents(Number(input)))
    ? Number(input)
    : 0;
}

// Display only. Stake accounting preserves sub-cent USD values until presentation.
export function convertToLocal(
  usdAmount: number,
  region: Region = "global",
): number {
  return region === "in"
    ? Math.round(usdAmount * rateUnits / 1000) / 100
    : cents(usdAmount) / 100;
}

export function convertToUSD(
  localAmount: number,
  region: Region = "global",
): number {
  const minor = cents(localAmount);
  return region === "in"
    ? Math.round((minor * 100000) / rateUnits) / 100
    : minor / 100;
}

const formats = {
  in: new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }),
  global: new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }),
};

export function formatCurrency(
  amount: number,
  region: Region = "global",
): string {
  return formats[region].format(convertToLocal(amount, region));
}
export const formatCurrencyPrecise = formatCurrency;
// Mirrors create_oath_with_stake. Round the fee once in the entered currency.
export function stakeQuote(amount: number, region: Region) {
  const rate = region === "in" ? configuredRate : 1;
  const fee = calculateHouseCut(amount);
  const ledger = (value: number) => Number((value / rate).toFixed(10));
  const stakeUsd = ledger(amount);
  const feeUsd = ledger(fee);
  return {
    currency: region === "in" ? "INR" as const : "USD" as const,
    amount, fee, rate, stakeUsd, feeUsd,
    total: (cents(amount) + cents(fee)) / 100,
    totalUsd: Number((stakeUsd + feeUsd).toFixed(10)),
  };
}

export function stakeWithFee(stake: number, fee?: number | null) {
  if (fee != null) return Number((stake + fee).toFixed(10));
  return (cents(stake) + cents(calculateHouseCut(stake))) / 100;
}

/**
 * Calculate time remaining from a deadline
 */
export function getTimeRemaining(deadline: string): {
  total: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isExpired: boolean;
  isUrgent: boolean;
} {
  const deadlineTime = new Date(deadline).getTime();
  if (isNaN(deadlineTime)) {
    return {
      total: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      isExpired: true,
      isUrgent: false,
    };
  }
  const total = deadlineTime - Date.now();
  const isExpired = total <= 0;

  if (isExpired) {
    return {
      total: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      isExpired: true,
      isUrgent: true,
    };
  }

  return {
    total,
    days: Math.floor(total / (1000 * 60 * 60 * 24)),
    hours: Math.floor((total / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((total / (1000 * 60)) % 60),
    seconds: Math.floor((total / 1000) % 60),
    isExpired: false,
    isUrgent: total < 24 * 60 * 60 * 1000, // Less than 24 hours
  };
}

/**
 * Format time remaining as a string
 */
export function formatTimeRemaining(deadline: string): string {
  const { days, hours, minutes, seconds, isExpired } =
    getTimeRemaining(deadline);

  if (isExpired) return "EXPIRED";
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  return `${minutes}m ${seconds}s`;
}

/**
 * Format a date relative to now
 */
export function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSecs < 60) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/**
 * Generate a unique ID (for client-side mock operations)
 */
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Calculate house cut
 */
export function calculateHouseCut(
  amount: number,
  percent: number = 10,
): number {
  return Math.round((cents(amount) * percent) / 100) / 100;
}

/**
 * Calculate net payout after house cut
 */
export function calculateNetPayout(
  amount: number,
  percent: number = 10,
): number {
  return (cents(amount) - cents(calculateHouseCut(amount, percent))) / 100;
}

/**
 * Pad a number with leading zeros
 */
export function padZero(n: number, length: number = 2): string {
  return n.toString().padStart(length, "0");
}

/**
 * Truncate text with ellipsis
 */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + "...";
}

/**
 * Clamp a number between min and max
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
