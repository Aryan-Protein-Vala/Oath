"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Bell, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isMockMode } from "@/lib/data-hooks";
import { formatRelativeTime } from "@/lib/utils";
import { showToast } from "./Toast";

type Item = {
  ids: string[];
  title: string;
  goal?: string;
  oath_id?: string;
  created_at: string;
};

export function useInbox(userId: string | undefined, open: boolean) {
  const [state, setState] = useState<{ owner: string; items: Item[] }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!userId || isMockMode()) return;
    const owner = userId;
    const client = createClient();
    let version = 0;
    async function refresh() {
      const current = ++version;
      const { data, error } = await client.rpc("my_oath_inbox");
      if (current !== version) return;
      setFailed(!!error);
      if (!error) setState({ owner, items: data });
    }
    refresh();
    const channel = client
      .channel("inbox:" + owner)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: "user_id=eq." + owner,
        },
        refresh,
      )
      .subscribe();
    window.addEventListener("oath_data_updated", refresh);
    return () => {
      version++;
      window.removeEventListener("oath_data_updated", refresh);
      client.removeChannel(channel);
    };
  }, [userId, open]);
  const items = state && state.owner === userId ? state.items : [];
  async function dismiss(rows: Item[]) {
    const ids = rows.flatMap((item) => item.ids);
    const { error } = await createClient()
      .from("notifications")
      .update({ status: "read" })
      .in("id", ids);
    if (error) {
      showToast("Couldn’t mark as read.", "error");
      return;
    }
    setState(
      (prev) =>
        prev && {
          ...prev,
          items: prev.items.filter(
            (row) => !row.ids.every((id) => ids.includes(id)),
          ),
        },
    );
  }
  return { items, failed, dismiss };
}

export default function NotificationsPanel({
  inbox,
  onClose,
  onOpen,
}: {
  inbox: ReturnType<typeof useInbox>;
  onClose: () => void;
  onOpen: (id?: string) => void;
}) {
  const { items, failed, dismiss } = inbox;
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  return (
    <>
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
        onClick={onClose}
      />
      <section
        role="dialog"
        aria-label="Inbox"
        className="fixed top-0 right-0 h-full w-full max-w-md bg-white dark:bg-zinc-950 z-50 shadow-2xl flex flex-col p-5"
      >
        <div className="flex gap-3 items-center pb-5">
          <Bell size={20} />
          <h2 className="font-bold flex-1">Inbox</h2>
          {!!items.length && (
            <button
              className="text-xs font-bold"
              onClick={() => dismiss(items)}
            >
              Mark all read
            </button>
          )}
          <button aria-label="Close" className="p-2" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto space-y-3">
          {failed ? (
            <p>Couldn’t refresh your inbox.</p>
          ) : !items.length ? (
            <p className="text-sm text-muted">All quiet. Suspicious.</p>
          ) : null}
          {items.map((item) => (
            <div
              key={item.ids[0]}
              className="flex items-center bg-zinc-100 dark:bg-zinc-900 rounded-2xl"
            >
              <button
                className="flex items-center gap-2 p-4 text-left flex-1 min-w-0"
                onClick={() => {
                  void dismiss([item]);
                  onOpen(item.oath_id);
                }}
              >
                <span className="flex-1 min-w-0">
                  <strong className="block text-sm">{item.title}</strong>
                  <span className="block truncate text-sm">{item.goal}</span>
                  <small className="text-muted">
                    {formatRelativeTime(item.created_at)}
                  </small>
                </span>
                <ArrowRight size={16} />
              </button>
              <button
                className="p-3"
                aria-label={"Dismiss " + item.title}
                onClick={() => dismiss([item])}
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
