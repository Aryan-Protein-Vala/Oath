import { Brand, Reaper } from "@/components/ui/brand";
import Link from "next/link";
export default function Missing() {
  return (
    <main className="blueprint min-h-dvh flex flex-col gap-7 items-center justify-center">
      <Brand />
      <div className="w-36">
        <Reaper/>
      </div>
      <h1 className="headline text-4xl sm:text-6xl text-center">
        404
        <br />
        Page missing
      </h1>
      <Link href="/" className="action">
        Back to Oath
      </Link>
    </main>
  );
}
