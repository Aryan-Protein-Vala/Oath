import { paypalCapture } from "@/lib/payment-validation";
import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  createAdminClient,
} from "@/lib/supabase/server";
import { capturePayPalOrder } from "@/lib/paypal";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) ?? {};
    const { paypal_order_id } = body;

    if (!paypal_order_id) {
      return NextResponse.json(
        { error: "Missing required payment fields" },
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
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (
      typeof paypal_order_id !== "string" ||
      paypal_order_id.startsWith("PAYPAL_MOCK_ORDER_")
    ) {
      return NextResponse.json(
        { error: "Invalid PayPal order" },
        { status: 400 },
      );
    }

    const supabaseAdmin = createAdminClient();
    const { data: recordedOrder, error: recordedOrderError } =
      await supabaseAdmin
        .from("payment_orders")
        .select("provider_order_id, provider_payment_id, status")
        .eq("provider", "paypal")
        .eq("provider_order_id", paypal_order_id)
        .eq("user_id", user.id)
        .maybeSingle();
    if (recordedOrderError || !recordedOrder) {
      return NextResponse.json(
        { error: "Unknown payment order" },
        { status: 404 },
      );
    }
    if (recordedOrder.status === "cancelled")
      return NextResponse.json({ error: "Order closed" }, { status: 409 });
    if (recordedOrder.status === "credited") {
      return NextResponse.json({
        success: true,
        already_credited: true,
        captureId: recordedOrder.provider_payment_id,
      });
    }

    const { error: denied } = await supabaseAdmin.rpc("prepare_checkout", {
      p_user: user.id,
    });
    if (denied)
      return NextResponse.json(
        { error: "Checkout unavailable" },
        { status: 429 },
      );
    // Capture the real PayPal order
    const captureData = await capturePayPalOrder(paypal_order_id);

    const capture = paypalCapture(captureData, paypal_order_id);
    if (!capture)
      return NextResponse.json(
        { error: "Capture not completed" },
        { status: 409 },
      );
    const { id: captureId, amount: capturedValue } = capture;
    const capturedCurrency = "USD";
    const { data: creditResult, error: creditError } = await supabaseAdmin.rpc(
      "credit_verified_payment",
      {
        p_provider: "paypal",
        p_provider_order_id: paypal_order_id,
        p_provider_payment_id: captureId,
        p_user_id: user.id,
        p_gateway_amount: capturedValue,
        p_currency: capturedCurrency,
      },
    );

    if (creditError) {
      console.error(
        "Failed to credit wallet after verified PayPal payment:",
        creditError,
      );
      return NextResponse.json(
        { error: "Failed to credit wallet" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      captureId,
      amount: creditResult?.wallet_amount,
      already_credited: creditResult?.already_credited ?? false,
      status: "COMPLETED",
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
