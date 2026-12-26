"use client";

import { useState, useRef, useEffect } from "react";
import {
  X,
  Upload,
  Camera,
  Link2,
  FileText,
  Loader2,
  CheckCircle,
  Image as ImageIcon,
} from "lucide-react";
import { submitProof, uploadProofFile } from "@/lib/data-hooks";
import { showToast } from "./Toast";
import type { Oath } from "@/lib/types";

interface ProofUploadModalProps {
  oath: Pick<Oath, "id" | "oath_statement" | "verification_method">;
  onClose: () => void;
  onSuccess: () => void;
}

type ProofType = "photo" | "video" | "screenshot" | "link" | "text";

export default function ProofUploadModal({ oath, onClose, onSuccess }: ProofUploadModalProps) {
  const [proofType, setProofType] = useState<ProofType>("photo");
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [textNote, setTextNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleFile = (f: File) => {
    setFile(f);
    if (f.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = (e) => setFilePreview(e.target?.result as string);
      reader.readAsDataURL(f);
    } else {
      setFilePreview(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  };

  const handleSubmit = async () => {
    setLoading(true);

    let proof_url: string | undefined;

    // Upload file if needed
    if ((proofType === "photo" || proofType === "video" || proofType === "screenshot") && file) {
      const url = await uploadProofFile(file, oath.id);
      if (!url) {
        showToast("File upload failed. Try again.", "error");
        setLoading(false);
        return;
      }
      proof_url = url;
    } else if (proofType === "link") {
      proof_url = linkUrl;
    }

    const { error } = await submitProof({
      oath_id: oath.id,
      proof_type: proofType,
      proof_url,
      proof_text: textNote || undefined,
    });

    if (error) {
      showToast(error, "error");
      setLoading(false);
      return;
    }

    setDone(true);
    showToast("Proof submitted! Entering review window.", "success");
    setTimeout(() => {
      onSuccess();
      onClose();
    }, 1800);
  };

  const canSubmit = (() => {
    if (proofType === "link") return /^https?:\/\/.+/i.test(linkUrl.trim());
    if (proofType === "text") return textNote.trim().length >= 10 && textNote.length <= 500;
    return file !== null;
  })();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="proof-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#0a0a0f] fade-in max-h-[90dvh] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)] sm:pb-0">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 sm:py-4 shrink-0">
          <div className="min-w-0 flex-1 pr-2">
            <h3 id="proof-modal-title" className="text-sm font-extrabold text-zinc-950 dark:text-zinc-100 tracking-tight">SUBMIT PROOF</h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-500 mt-0.5 truncate">
              {oath.oath_statement}
              {oath.verification_method==="ai"&&<span className="block text-sm mt-2">Your assistant can see this evidence. Return to your chat for review after uploading.</span>}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close modal" className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-300 transition-colors shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {done ? (
          <div className="flex flex-col items-center justify-center py-16 fade-in">
            <CheckCircle className="w-10 h-10 text-zinc-950 dark:text-zinc-300 mb-3" />
            <p className="text-sm font-bold text-zinc-950 dark:text-zinc-200">Proof submitted</p>
            <p className="text-xs text-zinc-600 mt-1">Sent for review. You may now pace.</p>
          </div>
        ) : (
          <div className="p-4 sm:p-5 space-y-5 sm:space-y-6">
            {/* Proof Type Selector */}
            <div>
              <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-2 block">
                Proof Type
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 sm:gap-2">
                {(["photo", "screenshot", "video", "link", "text"] as ProofType[]).filter(t=>oath.verification_method!=="ai"||!["video","link"].includes(t)).map((t) => (
                  <button
                    key={t}
                    onClick={() => { setProofType(t); setFile(null); setFilePreview(null); }}
                    className={`flex flex-col items-center justify-center gap-1 py-2.5 sm:py-2 text-xs transition-all min-h-[44px] sm:min-h-0 ${
                      proofType === t
                      ? " bg-zinc-950 text-white dark:bg-zinc-800/60 dark:text-zinc-200 "
                      : " text-zinc-600 hover:text-zinc-950 bg-zinc-50 dark:bg-transparent"
                    }`}
                  >
                    {t === "photo" && <Camera className="w-3.5 h-3.5" />}
                    {t === "screenshot" && <ImageIcon className="w-3.5 h-3.5" />}
                    {t === "video" && <Upload className="w-3.5 h-3.5" />}
                    {t === "link" && <Link2 className="w-3.5 h-3.5" />}
                    {t === "text" && <FileText className="w-3.5 h-3.5" />}
                    <span className="truncate max-w-full px-1">{t}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* File Drop Zone + 1-Tap Mobile Camera Button */}
            {(proofType === "photo" || proofType === "screenshot" || proofType === "video") && (
              <div className="space-y-2">
                {(proofType === "photo" || proofType === "video") && (
                  <div className="sm:hidden">
                    <input
                      ref={cameraRef}
                      type="file"
                      capture="environment"
                      className="hidden"
                      accept={proofType === "video" ? "video/*" : "image/*"}
                      onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                    />
                    <button
                      type="button"
                      onClick={() => cameraRef.current?.click()}
                      className="w-full py-2.5 px-3 bg-zinc-950 text-white dark:bg-zinc-800 dark:text-zinc-100 text-xs font-extrabold flex items-center justify-center gap-2"
                    >
                      <Camera className="w-4 h-4" />
                      <span>{proofType === "video" ? "Record Video with Camera" : "Snap Photo with Camera"}</span>
                    </button>
                  </div>
                )}
                <div
                  onDrop={handleDrop}
                  onDragOver={(e) => e.preventDefault()}
                  onClick={() => fileRef.current?.click()}
                  className={`relative border-dashed cursor-pointer transition-all ${
                    file ? " bg-zinc-100 dark:bg-zinc-900/40" : " bg-white dark:bg-transparent"
                  }`}
                >
                  <input
                    ref={fileRef}
                    type="file"
                    className="hidden"
                    accept={proofType === "video" ? "video/*" : "image/*"}
                    onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                  />

                  {filePreview ? (
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={filePreview} alt="Proof preview" className="w-full max-h-48 object-cover" />
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                        <p className="text-xs font-bold text-white">Click to change</p>
                      </div>
                    </div>
                  ) : file ? (
                    <div className="flex items-center gap-3 px-4 py-6">
                      <Upload className="w-5 h-5 text-zinc-950 dark:text-zinc-500" />
                      <div>
                        <p className="text-sm text-zinc-950 dark:text-zinc-300 font-bold">{file.name}</p>
                        <p className="text-xs text-zinc-500">
                          {(file.size / 1024 / 1024).toFixed(1)} MB
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-10 gap-2">
                      <Upload className="w-6 h-6 text-zinc-400 dark:text-zinc-700" />
                      <p className="text-xs text-zinc-500 font-bold">Drop file or click to upload</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Link Input */}
            {proofType === "link" && (
              <div className="fade-in">
                <label className="text-xs font-bold text-zinc-600 dark:text-zinc-500 mb-1.5 block">
                  URL
                </label>
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-3 text-base sm:text-sm bg-zinc-50 dark:bg-zinc-950/50 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none transition-colors"
                />
              </div>
            )}

            {/* Text Note */}
            {proofType === "text" && (
              <div className="fade-in">
                <label className="text-xs font-bold text-zinc-600 dark:text-zinc-500 mb-1.5 block">
                  Description
                </label>
                <textarea
                  value={textNote}
                  onChange={(e) => setTextNote(e.target.value)}
                  maxLength={500}
                  placeholder="What did you do? Bring receipts, not lore."
                  className="w-full px-3.5 py-3 text-base sm:text-sm bg-zinc-50 dark:bg-zinc-950/50 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none transition-colors resize-none"
                  rows={4}
                />
                <p className="text-xs font-bold text-zinc-500 mt-1.5">{textNote.length}/500</p>
              </div>
            )}

            {/* Optional note for file types */}
            {(proofType === "photo" || proofType === "screenshot" || proofType === "video" || proofType === "link") && (
              <div>
                <label className="text-xs font-bold text-zinc-600 dark:text-zinc-500 mb-1.5 block">
                  Context (optional)
                </label>
                <textarea
                  value={textNote}
                  onChange={(e) => setTextNote(e.target.value)}
                  maxLength={500}
                  placeholder="Anything the jury should know?"
                  className="w-full px-3.5 py-3 text-base sm:text-sm bg-zinc-50 dark:bg-zinc-950/50 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none transition-colors resize-none"
                  rows={2}
                />
              </div>
            )}

            {/* Submit */}
            <button
              onClick={handleSubmit}
              disabled={!canSubmit || loading}
              className={`w-full flex items-center justify-center gap-2 py-4 text-sm font-extrabold transition-all ${
                !canSubmit || loading
                ? "bg-zinc-300 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-600 cursor-not-allowed "
                : "bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 "
              }`}
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {loading ? "Uploading..." : "Submit Proof"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
