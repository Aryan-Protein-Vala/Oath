import { createHmac, timingSafeEqual } from "node:crypto";
import { getPayPalAccessToken, getPayPalApiBaseUrl } from "@/lib/paypal";
import { createAdminClient } from "@/lib/supabase/server";

// Signed events schedule reconciliation. Never trust event amounts for credit.
export async function POST(request: Request) {
  const headers = request.headers;
  const raw = await request.text();
  if (raw.length > 262144) return new Response(null, { status: 413 });
  const invalid = () => new Response(null, { status: 400 });
  try {
    const event = JSON.parse(raw);
    if (!event || typeof event !== "object") return invalid();
    const razor = headers.has("x-razorpay-signature");
    let id, order, payment, kind;
    if (razor) {
      const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
      const sig = headers.get("x-razorpay-signature")!;
      if (
        !secret ||
        !/^[a-f0-9]{64}$/.test(sig) ||
        !timingSafeEqual(
          createHmac("sha256", secret).update(raw).digest(),
          Buffer.from(sig, "hex"),
        )
      )
        return invalid();
      id = headers.get("x-razorpay-event-id");
      order =
        event.payload?.payment?.entity?.order_id ??
        event.payload?.order?.entity?.id;
      payment =
        event.payload?.refund?.entity?.payment_id ??
        event.payload?.dispute?.entity?.payment_id;
      kind = event.event;
    } else {
      if (
        !headers.has("paypal-transmission-sig") ||
        !process.env.PAYPAL_WEBHOOK_ID
      )
        return invalid();
      const res = await fetch(
        getPayPalApiBaseUrl() + "/v1/notifications/verify-webhook-signature",
        {
          method: "POST",
          signal: AbortSignal.timeout(10000),
          headers: {
            Authorization: "Bearer " + (await getPayPalAccessToken()),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            auth_algo: headers.get("paypal-auth-algo"),
            cert_url: headers.get("paypal-cert-url"),
            transmission_id: headers.get("paypal-transmission-id"),
            transmission_sig: headers.get("paypal-transmission-sig"),
            transmission_time: headers.get("paypal-transmission-time"),
            webhook_id: process.env.PAYPAL_WEBHOOK_ID,
            webhook_event: event,
          }),
        },
      );
      if (!res.ok) throw new Error("Verification unavailable");
      if ((await res.json()).verification_status !== "SUCCESS")
        return invalid();
      id = event.id;
      kind = event.event_type;
      const related = event.resource?.supplementary_data?.related_ids;
      order = related?.order_id;
      payment =
        related?.capture_id ??
        event.resource?.disputed_transactions?.[0]?.seller_transaction_id ??
        (kind === "PAYMENT.CAPTURE.REVERSED" ? event.resource?.id : undefined);
    }
    if (!id || typeof kind !== "string") return invalid();
    const provider = razor ? "razorpay" : "paypal";
    const admin = createAdminClient();
    if (!order && payment) {
      const { data } = await admin
        .from("payment_orders")
        .select("provider_order_id")
        .eq("provider", provider)
        .eq("provider_payment_id", payment)
        .maybeSingle();
      order = data?.provider_order_id;
    }
    const reversal = /refund|revers|dispute|chargeback/i.test(kind);
    if (!order) return new Response(null, { status: reversal ? 503 : 204 });
    const { error } = await admin.rpc("payment_event", {
      p_provider: provider,
      p_event: id,
      p_order: order,
      p_kind: reversal ? "reversal" : kind,
    });
    return new Response(null, { status: error ? 503 : 204 });
  } catch (error) {
    return error instanceof SyntaxError
      ? invalid()
      : new Response(null, { status: 503 });
  }
}
