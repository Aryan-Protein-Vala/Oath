import { validSweepSignature } from "@/lib/sweep-auth";
import { reconcile } from "@/lib/reconcile";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    // The Supabase scheduler authenticates with the production secret. A signed-in administrator
    // may also trigger a manual sweep from the protected admin dashboard.
    const authHeader = request.headers.get("authorization");
    let authorized = validSweepSignature(request.headers, process.env.CRON_SECRET);

    if (!authorized && authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const requester = await createServerSupabaseClient(token);
      const {
        data: { user },
      } = await requester.auth.getUser(token);
      if (user) {
        const { data: isAdmin } = await requester.rpc("is_admin");
        authorized = isAdmin === true;
      }
    }
    if (!authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json(
        { error: "Supabase configuration missing on server" },
        { status: 500 },
      );
    }

    // 2. Initialize Supabase Client
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const [ghosted, expired, payments, reminders] = await Promise.all([
      supabase.rpc("auto_resolve_ghosted_proofs"),
      supabase.rpc("auto_resolve_expired_oaths"),
      reconcile(supabase),
      supabase.rpc("oath_reminders"),
    ]);
    const success = !ghosted.error && !expired.error && !payments.failed && !reminders.error;
    return NextResponse.json(
      {
        success,
        payments,
        reminders: reminders.data ?? 0,
        resolved_ghosted_proofs: ghosted.data ?? 0,
        resolved_expired_oaths: expired.data?.resolved_count ?? 0,
        timestamp: new Date().toISOString(),
      },
      { status: success ? 200 : 503 },
    );
  } catch {
    return NextResponse.json({ error: "Sweep incomplete" }, { status: 503 });
  }
}
