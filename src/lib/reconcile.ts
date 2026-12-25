import Razorpay from "razorpay";
import { getPayPalOrder, PayPalLookupError } from "./paypal";
import { bounded, minorUnits, paypalCapture } from "./payment-validation";
import type { createAdminClient } from "./supabase/server";

export async function reconcile(admin: ReturnType<typeof createAdminClient>) {
  const { data, error } = await admin
    .from("payment_orders")
    .select("*")
    .eq("status", "pending")
    .lte("next_check", new Date().toISOString())
    .order("next_check")
    .limit(10);
  if (error) throw error;
  const results = await Promise.allSettled(
    data.map(async (row) => {
      const order = row.provider_order_id;
      let payment;
      let note = "Awaiting verified capture";
      try {
        if (row.provider === "paypal") {
          const capture = paypalCapture(await getPayPalOrder(order), order);
          if (
            capture &&
            row.currency === "USD" &&
            minorUnits(capture.amount) === minorUnits(row.gateway_amount)
          )
            payment = capture.id;
        } else {
          const api = new Razorpay({
            key_id: process.env.RAZORPAY_KEY_ID!,
            key_secret: process.env.RAZORPAY_KEY_SECRET!,
          });
          const payments = await bounded(api.orders.fetchPayments(order));
          payment = payments.items.find(
            (p) =>
              p.order_id === order &&
              p.status === "captured" &&
              !Number(p.amount_refunded) &&
              p.currency === row.currency &&
              Number(p.amount) === minorUnits(row.gateway_amount),
          )?.id;
        }
        if (payment) {
          const { error } = await admin.rpc("credit_verified_payment", {
            p_user_id: row.user_id,
            p_provider: row.provider,
            p_provider_payment_id: payment,
            p_provider_order_id: order,
            p_currency: row.currency,
            p_gateway_amount: row.gateway_amount,
          });
          if (error) throw error;
          return true;
        }
      } catch (error) {
        // A missing historical order is not evidence of a capture or cancellation.
        // Preserve the pending order for review and recheck it on the normal backoff.
        if (
          error instanceof PayPalLookupError &&
          error.missing &&
          Date.parse(row.created_at) < Date.now() - 30 * 86400000
        ) {
          note = "PayPal order unavailable (404), review required";
          return "review";
        }
        note = payment
          ? "Credit pending"
          : error instanceof PayPalLookupError
            ? error.message
            : "Provider lookup failed";
        throw error;
      } finally {
        const retry = Math.min(86400, 300 * 2 ** Math.min(row.attempts, 9));
        const { error } = await admin
          .from("payment_orders")
          .update({
            attempts: row.attempts + 1,
            next_check: new Date(Date.now() + retry * 1000).toISOString(),
            last_error: note,
          })
          .eq("id", row.id)
          .eq("status", "pending");
        if (error) throw error;
      }
      return false;
    }),
  );
  return {
    checked: results.length,
    credited: results.filter(
      (r) => r.status === "fulfilled" && r.value === true,
    ).length,
    review: results.filter(
      (r) => r.status === "fulfilled" && r.value === "review",
    ).length,
    failed: results.filter((r) => r.status === "rejected").length,
  };
}
