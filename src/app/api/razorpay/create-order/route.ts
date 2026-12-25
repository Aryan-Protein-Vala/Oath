import { minorUnits, bounded } from "@/lib/payment-validation";
import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { randomUUID } from "crypto";
import {
  createAdminClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";

const ALLOWED_CURRENCIES = ["INR"];
const MAX_DEPOSIT_INR = 500000;

export async function POST(request: Request) {
  try {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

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

    const body = (await request.json()) ?? {};
    const { amount, currency = "INR" } = body;
    const normalizedCurrency =
      typeof currency === "string" ? currency.toUpperCase() : "";

    const minor = minorUnits(amount);
    const numericAmount = minor / 100;
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return NextResponse.json(
        { error: "A valid positive amount is required" },
        { status: 400 },
      );
    }

    if (!ALLOWED_CURRENCIES.includes(normalizedCurrency)) {
      return NextResponse.json(
        { error: "Unsupported currency" },
        { status: 400 },
      );
    }

    if (numericAmount > MAX_DEPOSIT_INR) {
      return NextResponse.json(
        { error: `Deposit exceeds maximum limit of ${MAX_DEPOSIT_INR} INR` },
        { status: 400 },
      );
    }

    if (!keyId || !keySecret) {
      return NextResponse.json(
        { error: "Razorpay is not configured" },
        { status: 503 },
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
    const rate = Number(process.env.INR_PER_USD);
    if (
      !Number.isFinite(rate) ||
      rate < 1 ||
      rate > 1000 ||
      rate !== Number(rate.toFixed(5))
    )
      throw new Error("FX configuration");
    const walletAmount =
      Math.round((minor * 100000) / Math.round(rate * 100000)) / 100;
    if (!walletAmount)
      return NextResponse.json({ error: "Amount too small" }, { status: 400 });
    const razorpay = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });

    const receipt = `oath_${randomUUID().replaceAll("-", "").slice(0, 30)}`;
    const options = {
      amount: minor, // amount in paise
      currency: normalizedCurrency,
      receipt,
    };

    const order = await bounded(razorpay.orders.create(options));

    const { error: paymentOrderError } = await admin
      .from("payment_orders")
      .insert({
        provider: "razorpay",
        provider_order_id: order.id,
        user_id: user.id,
        gateway_amount: numericAmount,
        wallet_amount: walletAmount,
        fx_rate: rate,
        currency: normalizedCurrency,
      });
    if (paymentOrderError) {
      console.error("Could not persist Razorpay order:", paymentOrderError);
      throw new Error(
        "Could not prepare the payment securely. Please try again.",
      );
    }
    return NextResponse.json(order);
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
