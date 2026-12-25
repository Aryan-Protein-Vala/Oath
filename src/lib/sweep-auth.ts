import { createHmac, timingSafeEqual } from "node:crypto";

export function validSweepSignature(
  headers: Headers,
  secret: string | undefined,
  now = Date.now(),
) {
  const timestamp = headers.get("x-oath-time") ?? "";
  const signature = headers.get("x-oath-signature") ?? "";
  if (
    !secret ||
    secret.length < 32 ||
    !/^\d{10}$/.test(timestamp) ||
    Math.abs(Math.floor(now / 1000) - Number(timestamp)) > 60 ||
    !/^[a-f0-9]{64}$/.test(signature)
  )
    return false;
  const expected = createHmac("sha256", secret)
    .update("GET /api/cron/sweep " + timestamp)
    .digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}
