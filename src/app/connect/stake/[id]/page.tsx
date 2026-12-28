import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import StakeReview from "./review";

export const metadata = {
  title: "Review your proposal · OATH",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export default async function StakePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)) notFound();
  const db = await createServerSupabaseClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user)
    redirect("/auth?redirect=" + encodeURIComponent("/connect/stake/" + id));
  const { data, error } = await db.rpc("read_stake_link", { target: id });
  if (!data || error)
    return (
      <main className="max-w-md mx-auto py-24 px-6 space-y-5">
        <h1 className="text-3xl font-bold">Proposal unavailable</h1>
        <p>
          {error
            ? "Couldn’t load the proposal. Try again shortly."
            : "This link expired, was already used or belongs to another account. Check My oaths before requesting another link."}
        </p>
        <Link className="underline" href="/">
          My oaths
        </Link>
      </main>
    );
  return <StakeReview proposal={data} owner={user.id} />;
}
