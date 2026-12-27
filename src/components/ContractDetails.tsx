"use client";
import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { isMockMode } from "@/lib/data-hooks";

interface Contract {
  criteria: string[];
  exclusions: string[];
  frequency: string;
  window?: { milestone?: string };
  remind: boolean;
  findings?: { criterion: string; result: string; reason: string }[];
}

export function ContractDetails({ id }: { id: string }) {
  const [terms, setTerms] = useState<Contract | null>(null);
  useEffect(() => {
    if (isMockMode()) return;
    let stale = false;
    createClient()
      .rpc("my_oath_contract", { target: id })
      .then(({ data }) => {
        if (!stale) setTerms(data);
      });
    return () => {
      stale = true;
    };
  }, [id]);
  if (!terms) return null;
  return (
    <details className="w-full max-w-md mx-auto mb-5 rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-4 py-3 text-left text-sm break-words">
      <summary className="font-bold cursor-pointer">
        Agreed proof · {terms.frequency}
      </summary>
      {terms.window?.milestone && (
        <p className="mt-3 font-bold">This window · {terms.window.milestone}</p>
      )}
      <ul className="my-3 list-disc pl-5 space-y-1">
        {terms.criteria.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
      {!!terms.exclusions.length && (
        <>
          <strong>Doesn’t count</strong>
          <ul className="my-2 list-disc pl-5">
            {terms.exclusions.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </>
      )}
      {terms.findings?.length ? (
        <div className="mt-3 space-y-2">
          <strong>Latest review</strong>
          {terms.findings.map((f, i) => (
            <p key={i}>
              <b className="capitalize">{f.result}</b> · {f.criterion}
              <br />
              {f.reason}
            </p>
          ))}
        </div>
      ) : null}
      {terms.remind && (
        <p className="mt-2">Inbox reminder in the final hour.</p>
      )}
    </details>
  );
}
