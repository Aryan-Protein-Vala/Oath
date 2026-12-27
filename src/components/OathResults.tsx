"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { demoLosses, isMockMode } from "@/lib/data-hooks";
import { consequenceLabel } from "@/lib/consequences";
import { ContractDetails } from "./ContractDetails";
import { ShareConfession } from "./SocialRansom";
import type { Oath } from "@/lib/types";

type Result = Pick<
  Oath,
  | "id"
  | "oath_statement"
  | "dare_text"
  | "consequence_type"
  | "social_ransom_phone"
  | "social_ransom_message"
  | "social_ransom_photo"
> & {
  has_photo: boolean;
  disposition: string;
  failed_users?: string[];
  closed_at?: string;
};
export default function OathResults({
  target,
  back,
}: {
  target?: string;
  back: () => void;
}) {
  const [items, setItems] = useState<Result[]>();
  const [revealed, reveal] = useState(target);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    async function load() {
      if (isMockMode()) {
        setItems(
          demoLosses
            .filter((o) => !target || o.id === target)
            .map((o) => ({
              ...o,
              has_photo: !!o.social_ransom_photo,
              disposition: "failed",
            })),
        );
        return;
      }
      const { data, error } = await createClient().rpc("my_oath_results", {
        target: target ?? null,
      });
      if (!live) return;
      if (error) setError(true);
      else setItems(data);
    }
    load();
    return () => {
      live = false;
    };
  }, [target]);
  return (
    <section className="flex-1 overflow-y-auto p-5">
      <div className="max-w-xl mx-auto space-y-5 pb-28">
        <button className="text-sm font-bold py-3" onClick={back}>
          Back to My oaths
        </button>
        <h1 className="page-title">
          {target ? "Oath result" : "Recent results"}
        </h1>
        {error
          ? "Couldn’t load results. Please try again."
          : !items
            ? "Loading results…"
            : !items.length
              ? "No results here yet."
              : items.map((o) => (
                  <article
                    key={o.id}
                    className="rounded-3xl bg-white dark:bg-zinc-900 p-5 space-y-3 [overflow-wrap:anywhere]"
                  >
                    <p className="text-xs font-bold text-muted">
                      {consequenceLabel(o.consequence_type)} ·{" "}
                      {o.disposition === "refund"
                        ? "Released"
                        : o.disposition === "failed"
                          ? "Missed"
                          : "Completed"}{" "}
                      {o.closed_at &&
                        new Date(o.closed_at).toLocaleDateString()}
                    </p>
                    <h2 className="text-xl font-bold">{o.oath_statement}</h2>
                    {target && <ContractDetails id={o.id} />}
                    {o.dare_text && (
                      <p>
                        {o.disposition === "failed"
                          ? "You owe this dare"
                          : "The dare"}{" "}
                        · {o.dare_text}
                      </p>
                    )}
                    {o.failed_users?.length &&
                    ["dare", "squad_duty", "rematch"].includes(
                      o.consequence_type,
                    ) ? (
                      <p className="text-sm">
                        On the hook ·{" "}
                        {o.failed_users.map((u) => "@" + u).join(", ")}
                      </p>
                    ) : null}
                    {o.social_ransom_phone &&
                      o.social_ransom_message &&
                      (revealed !== o.id ? (
                        <button
                          className="text-sm font-bold py-2"
                          onClick={() => reveal(o.id)}
                        >
                          Show my confession
                        </button>
                      ) : (
                        <ShareConfession
                          id={o.id}
                          phone={o.social_ransom_phone}
                          message={o.social_ransom_message}
                          hasPhoto={o.has_photo}
                          demoPhoto={o.social_ransom_photo}
                        />
                      ))}
                  </article>
                ))}
      </div>
    </section>
  );
}
