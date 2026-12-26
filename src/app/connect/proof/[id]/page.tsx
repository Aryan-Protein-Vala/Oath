import { redirect, notFound } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import Upload from "./upload";
export default async function Proof({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[\da-f-]{36}$/i.test(id)) notFound();
  const db = await createServerSupabaseClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user)
    redirect("/auth?redirect=" + encodeURIComponent("/connect/proof/" + id));
  const { data } = await db
    .from("oaths")
    .select("id,oath_statement,verification_method")
    .eq("creator_id", user.id)
    .eq("id", id)
    .eq("verification_method", "ai")
    .eq("status", "active")
    .maybeSingle();
  if (!data)
    return <p className="p-8">No active AI oath found for this account.</p>;
  return <Upload oath={data} />;
}
