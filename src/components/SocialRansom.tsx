"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import { ImagePlus, Share2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { showToast } from "./Toast";

async function resize(file: File) {
  if (
    !/^image\/(jpeg|png|webp)$/.test(file.type) ||
    file.size > 12 * 1024 * 1024
  )
    throw Error();
  const src = URL.createObjectURL(file);
  try {
    const image = new window.Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.83, 0.67, 0.5, 0.32]) {
      const result = canvas.toDataURL("image/jpeg", quality);
      if (result.startsWith("data:image/jpeg;") && result.length <= 800023)
        return result;
    }
    throw Error();
  } finally {
    URL.revokeObjectURL(src);
  }
}

export function PhotoField({
  photo,
  onPhoto,
  busy,
  onBusy,
}: {
  photo?: string;
  onPhoto: (v?: string) => void;
  busy: boolean;
  onBusy: (v: boolean) => void;
}) {
  return (
    <div className="space-y-2 text-sm">
      <label className="relative flex cursor-pointer items-center gap-3 p-4 rounded-2xl bg-zinc-100 dark:bg-zinc-800 focus-within:ring-2">
        {photo ? (
          <Image
            unoptimized
            src={photo}
            alt="Selected confession photo"
            width={72}
            height={72}
            className="object-contain rounded-xl"
          />
        ) : (
          <ImagePlus />
        )}
        <span>
          <strong>
            {busy
              ? "Preparing photo…"
              : photo
                ? "Replace photo"
                : "Add photo (optional)"}
          </strong>
          <small className="block text-muted">
            Only you can see it until you share. JPG, PNG or WebP up to 12 MB.
          </small>
        </span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            onBusy(true);
            try {
              onPhoto(await resize(file));
            } catch {
              showToast(
                "Couldn’t attach that photo. Try a JPG, PNG or WebP under 12 MB.",
                "error",
              );
            } finally {
              onBusy(false);
            }
          }}
        />
      </label>
      {photo && (
        <button
          type="button"
          className="font-bold p-2"
          disabled={busy}
          onClick={() => onPhoto(undefined)}
        >
          Remove photo
        </button>
      )}
    </div>
  );
}

export function ShareConfession({
  id,
  phone,
  message,
  hasPhoto,
  demoPhoto,
}: {
  id: string;
  phone: string;
  message: string;
  hasPhoto: boolean;
  demoPhoto?: string;
}) {
  const [photo, setPhoto] = useState(demoPhoto);
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!hasPhoto || demoPhoto) return;
    let live = true;
    createClient()
      .from("oath_private_details")
      .select("social_ransom_photo")
      .eq("oath_id", id)
      .single()
      .then(({ data }) => {
        if (!live) return;
        if (data?.social_ransom_photo) setPhoto(data.social_ransom_photo);
        else setError(true);
      });
    return () => {
      live = false;
    };
  }, [id, hasPhoto, demoPhoto, attempt]);
  async function share() {
    try {
      const files = photo
        ? [
            new File(
              [
                Uint8Array.from(atob(photo.split(",")[1]), (c) =>
                  c.charCodeAt(0),
                ),
              ],
              "oath.jpg",
              { type: "image/jpeg" },
            ),
          ]
        : undefined;
      const payload = files ? { files, text: message } : { text: message };
      if (navigator.canShare && !navigator.canShare(payload)) throw Error();
      await navigator.share(payload);
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError"))
        showToast(
          "Sharing unavailable. Copy the message and attach the downloaded photo if needed.",
          "error",
        );
    }
  }
  return (
    <div className="space-y-3 text-sm">
      <p>
        To <strong>{phone}</strong>
      </p>
      <p className="whitespace-pre-wrap break-words">{message}</p>
      {photo && (
        <Image
          unoptimized
          src={photo}
          alt="Your confession attachment"
          width={320}
          height={240}
          className="max-h-52 object-contain rounded-xl"
        />
      )}
      {hasPhoto &&
        !photo &&
        (error ? (
          <button
            onClick={() => {
              setError(false);
              retry(attempt + 1);
            }}
          >
            Photo unavailable · Retry
          </button>
        ) : (
          <p>Loading photo…</p>
        ))}
      <p className="text-muted">
        Choose {phone} in your messaging app. Check{" "}
        {hasPhoto ? "both the photo and message" : "the message"} before
        sending.
      </p>
      <div className="flex flex-wrap items-center gap-3 font-bold">
        {hasPhoto ? (
          photo &&
          typeof navigator.share === "function" && (
            <button
              className="bg-zinc-950 text-white dark:bg-white dark:text-black px-4 py-3 flex gap-2"
              onClick={share}
            >
              <Share2 size={18} />
              Share photo & message
            </button>
          )
        ) : (
          <a
            href={
              "sms:" +
              phone.replace(/[^+0-9]/g, "") +
              "?body=" +
              encodeURIComponent(message)
            }
          >
            Open Messages
          </a>
        )}
        {photo && (
          <a download="oath.jpg" href={photo}>
            Download photo
          </a>
        )}
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(message);
              showToast("Message copied.", "success");
            } catch {
              showToast("Select the message to copy it.", "error");
            }
          }}
        >
          Copy message
        </button>
      </div>
    </div>
  );
}
