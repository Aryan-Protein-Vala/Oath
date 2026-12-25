import { minorUnits } from "@/lib/payment-validation";
import { NextResponse } from "next/server";
import { createPayPalOrder } from "@/lib/paypal";
import {
  createAdminClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const { amount, currency = "USD" } = (await request.json()) ?? {};
    const normalizedCurrency =
      typeof currency === "string" ? currency.toUpperCase() : "";

    const minor = minorUnits(amount);
    const numericAmount = minor / 100;
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return NextResponse.json({ error: "Invalid amount" }, { status: 400 });
    }
    if (numericAmount > 50000) {
      return NextResponse.json(
        { error: "Amount exceeds maximum deposit limit" },
        { status: 400 },
      );
    }
    if (normalizedCurrency !== "USD") {
      return NextResponse.json(
        { error: "PayPal deposits support USD only" },
        { status: 400 },
      );
    }

    const authHeader = request.headers.get("authorization");
    const token = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7)
      : undefined;
    const supabase = await createServerSupabaseClient(token);
    const {
      data: { user },
    } = await supabase.auth.getUser(token);
    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized. Sign in to deposit funds." },
        { status: 401 },
      );
    }

    const admin = createAdminClient();
    const { error: denied } = await admin.rpc("prepare_checkout", {
      p_user: user.id,
    });
    if (denied)
      return NextResponse.json(
        { error: "Checkout unavailable" },
        { status: 429 },
      );
    const order = await createPayPalOrder(
      numericAmount,
      normalizedCurrency,
      "OATH Wallet Deposit",
    );
    if (!order.id) {
      throw new Error("PayPal did not return an order identifier");
    }

    const { error: orderError } = await admin.from("payment_orders").insert({
      provider: "paypal",
      provider_order_id: order.id,
      user_id: user.id,
      gateway_amount: numericAmount,
      wallet_amount: numericAmount,
      currency: normalizedCurrency,
    });
    if (orderError) {
      console.error("Could not persist PayPal order:", orderError);
      throw new Error(
        "Could not prepare the payment securely. Please try again.",
      );
    }

    const approveLink = order.links?.find(
      (l: { rel: string; href: string }) => l.rel === "approve",
    );

    return NextResponse.json({
      id: order.id,
      status: order.status,
      links: order.links,
      approveUrl: approveLink ? approveLink.href : null,
      amount: numericAmount,
      currency: normalizedCurrency,
    });
  } catch (error: unknown) {
    if (
      error instanceof SyntaxError ||
      (error instanceof TypeError && error.message.includes("destructure"))
    ) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    const reference = globalThis.crypto.randomUUID();
    console.error(
      "Payment operation failed",
      reference,
      error instanceof Error ? error.name : "Provider",
    );
    return NextResponse.json(
      { error: "Payment temporarily unavailable", reference },
      { status: 503 },
    );
  }
}
