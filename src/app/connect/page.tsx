import Link from "next/link";
import { redirect } from "next/navigation";
import { account, parameters, resource } from "@/lib/mcp/oauth";
import { createAdminClient } from "@/lib/supabase/server";
import { Brand } from "@/components/ui/brand";
export const metadata = {
  title: "Connect an assistant · OATH",
  robots: { index: false },
  referrer: "same-origin" as const,
};
export default async function ConnectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === "string") q.set(key, value);
    else if (value) return <p>Invalid connection request.</p>;
  }
  const params = parameters(q);
  if (q.size && !params)
    return (
      <p className="p-10">
        Invalid OATH connection. Start again from your assistant.
      </p>
    );
  const user = await account();
  if (!user)
    redirect(
      "/auth?redirect=" +
        encodeURIComponent("/connect" + (q.size ? "?" + q : "")),
    );
  const connections = params
    ? null
    : await createAdminClient()
        .from("mcp_connections")
        .select("id,redirect_uri,created_at")
        .eq("owner_id", user.id)
        .is("code_hash", null)
        .gt("refresh_until", new Date().toISOString());
  return (
    <main className="h-dvh overflow-auto px-6 py-12">
      <div className="max-w-lg mx-auto space-y-6">
        <Link href="/">
          <Brand />
        </Link>
        <h1 className="text-3xl font-bold">
          {params
            ? "Connect " + new URL(params.redirect).hostname + "?"
            : "Connected assistants"}
        </h1>
        <p className="text-sm break-words">Signed in as {user.email}</p>
        {params ? (
          <form
            action="/api/connect/authorize"
            method="post"
            className="space-y-5"
          >
            {Array.from(q)
              .filter(([key]) =>
                [
                  "client_id",
                  "response_type",
                  "scope",
                  "redirect_uri",
                  "state",
                  "resource",
                  "code_challenge",
                  "code_challenge_method",
                ].includes(key),
              )
              .map(([key, value]) => (
                <input key={key} type="hidden" name={key} value={value} />
              ))}
            <p>
              This assistant can see your goals, results and wallet balance,
              draft and create free oaths, invite players, cancel eligible free
              oaths, and submit, review or reconsider AI proof. Your assistant
              can inspect your photos, links, PDFs and notes. It can prepare an
              editable stake proposal. Only you can confirm the charge on OATH.
            </p>
            <p>
              Judgments can change streaks, publish results for Public Shame or
              trigger a temporary lockout. The assistant cannot charge you,
              withdraw funds or send your private confession.
            </p>
            <p className="text-sm">
              Connect only a service you trust. Access lasts up to 30 days.
              Disconnect anytime in Profile.
            </p>
            <div className="flex gap-4">
              <button name="choice" value="deny" className="p-3">
                Cancel
              </button>
              <button
                name="choice"
                value="allow"
                className="px-6 py-3 rounded-full bg-red-600 text-white font-bold"
              >
                Allow access
              </button>
            </div>
          </form>
        ) : (
          <>
            <p>
              Add this remote MCP URL in your assistant and choose OAuth with
              dynamic registration.
            </p>
            <code className="block break-all">{resource}</code>
            {connections?.error ? (
              <p>Couldn’t load connections.</p>
            ) : !connections?.data?.length ? (
              <p>No assistants connected yet.</p>
            ) : (
              connections.data.map((c) => (
                <form
                  key={c.id}
                  action="/api/connect/disconnect"
                  method="post"
                  className="flex flex-wrap items-center justify-between gap-4"
                >
                  <input type="hidden" name="id" value={c.id} />
                  <span>
                    {new URL(c.redirect_uri).hostname} ·{" "}
                    {new Date(c.created_at).toLocaleDateString()}
                  </span>
                  <button className="text-red-600 font-bold">Disconnect</button>
                </form>
              ))
            )}
            <Link className="block font-bold" href="/">
              Back to OATH
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
