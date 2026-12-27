"use client";
import { useRef, useState, useEffect } from "react";
import { X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ContractDetails } from "./ContractDetails";
import { links } from "@/lib/mcp/contracts";
import type { Oath } from "@/lib/types";
import { isMockMode } from "@/lib/data-hooks";

export function AiProofForm({
  oath,
  onClose,
  onSuccess,
}: {
  oath: Pick<Oath, "id" | "oath_statement">;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const sending = useRef(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function send(form: FormData) {
    if (sending.current) return;
    const text = String(form.get("note")).trim();
    const urls = links.safeParse(
      String(form.get("urls")).trim().split(/\s+/).filter(Boolean),
    );
    if (!urls.success)
      return setError("Use up to five public HTTPS links without credentials.");
    const images = files.filter((f) =>
      ["image/jpeg", "image/png", "image/webp"].includes(f.type),
    );
    const pdf = files.filter((f) => f.type === "application/pdf");
    if (
      images.length > 5 ||
      pdf.length > 1 ||
      images.length + pdf.length !== files.length ||
      files.some((f) => !f.size || f.size > 10485760) ||
      (pdf[0]?.size ?? 0) > 900000
    )
      return setError(
        "Choose up to five JPEG, PNG or WebP images (10 MB each) and one PDF (900 KB).",
      );
    if (!files.length && !urls.data.length && text.length < 10)
      return setError("Write at least ten characters or attach evidence.");
    if (isMockMode())
      return setError("Sign in with a linked account to submit real proof.");
    sending.current = true;
    setBusy(true);
    setError("");
    const db = createClient();
    const paths: string[] = [];
    let submitted = false;
    try {
      const {
        data: { user },
      } = await db.auth.getUser();
      if (!user) throw Error("Sign in again to submit proof.");
      let documentData: string | undefined;
      if (pdf.length) {
        const bytes = new Uint8Array(await pdf[0].arrayBuffer());
        const decode = new TextDecoder();
        if (
          decode.decode(bytes.slice(0, 5)) !== "%PDF-" ||
          !decode.decode(bytes.slice(-1024)).includes("%%EOF")
        )
          throw Error("Choose a valid PDF.");
        documentData = btoa(
          Array.from(bytes, (b) => String.fromCharCode(b)).join(""),
        );
      }
      for (const image of images) {
        const path =
          oath.id +
          "/" +
          user.id +
          "/" +
          crypto.randomUUID() +
          "." +
          image.type.split("/")[1];
        const { error } = await db.storage
          .from("oath-proofs")
          .upload(path, image, { upsert: false });
        if (error)
          throw Error(
            "Image upload failed. Check your connection and try again.",
          );
        paths.push(path);
      }
      submitted = true;
      const { error } = await db.rpc("submit_ai_bundle", {
        target: oath.id,
        evidence: { paths, links: urls.data, text, pdf: documentData },
      });
      if (error) {
        if (error.code) submitted = false;
        throw Error(
          "Couldn’t submit. Check the proof window and any pending review before retrying.",
        );
      }
      onSuccess();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Check your connection and refresh.",
      );
      if (!submitted && paths.length)
        await db.storage.from("oath-proofs").remove(paths);
    } finally {
      setBusy(false);
      sending.current = false;
    }
  }
  const field =
    "block w-full mt-2 p-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 font-normal text-base";
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      aria-labelledby="evidence-title"
      className="m-auto w-[94vw] max-w-lg max-h-[92dvh] overflow-auto rounded-3xl p-5 sm:p-7 bg-white text-zinc-950 dark:bg-zinc-950 dark:text-white backdrop:bg-black/60"
    >
      <div className="flex items-center justify-between">
        <h2 id="evidence-title" className="text-2xl font-bold">
          Submit proof
        </h2>
        <button
          disabled={busy}
          onClick={onClose}
          aria-label="Close"
          className="p-3"
        >
          <X size={18} />
        </button>
      </div>
      <p className="my-3 break-words">{oath.oath_statement}</p>
      <ContractDetails id={oath.id} />
      <form
        className="space-y-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void send(new FormData(e.currentTarget));
        }}
      >
        <fieldset disabled={busy} className="space-y-4">
          <label className="block font-bold">
            Evidence
            <textarea
              name="note"
              className={field}
              rows={3}
              maxLength={5000}
              placeholder="What does your proof show?"
            />
          </label>
          <label className="block font-bold">
            Public links
            <textarea
              name="urls"
              className={field}
              rows={2}
              placeholder="One HTTPS link per line"
            />
          </label>
          <label className="block font-bold">
            Photos and PDF
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
              className="block w-full my-2 file:mr-3 file:p-2 file:rounded-full file:bg-zinc-200 file:text-zinc-950"
            />
          </label>
          <p>
            Up to 5 images (10 MB each) and 1 PDF (900 KB). Your linked
            assistant can inspect this evidence. Return to chat for review
            within 24 hours.
          </p>
          {error && (
            <p role="alert" className="text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <button className="w-full rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black py-3 font-bold">
            {busy ? "Submitting…" : "Submit proof"}
          </button>
        </fieldset>
      </form>
    </dialog>
  );
}
