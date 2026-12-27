"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import ProofUploadModal from "@/components/ProofUploadModal";
import type { Oath } from "@/lib/types";
export default function Upload({
  oath,
}: {
  oath: Pick<Oath, "id" | "oath_statement" | "verification_method">;
}) {
  const router = useRouter();
  const [done, setDone] = useState(false);
  if (done)
    return (
      <main className="p-10 space-y-5">
        <h1 className="text-2xl font-bold">Proof received.</h1>
        <p>
          Return to your assistant and ask it to review your proof before the
          24-hour review window closes.
        </p>
        <Link href={`/?oath=${oath.id}`}>My oaths</Link>
      </main>
    );
  return (
    <ProofUploadModal
      oath={oath}
      onClose={() => router.push(`/?oath=${oath.id}`)}
      onSuccess={() => setDone(true)}
    />
  );
}
