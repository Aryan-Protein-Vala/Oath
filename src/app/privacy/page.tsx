import {ArrowLeft, ArrowUpRight} from "lucide-react";
import Link from "next/link";
import { Brand, Reaper } from "@/components/ui/brand";
export const metadata = { title: "Privacy Policy | OATH" };
export default function Policy() {
  return (
    <main className="policy">
      <header className="blueprint">
        <Link href="/">
          <Brand />
        </Link>
        <h1 className="headline">Privacy Policy</h1>
        <Reaper/>
      </header>
      <article>
        <div className="prose prose-zinc dark:prose-invert prose-headings:font-extrabold prose-headings:tracking-tighter prose-headings: prose-p: prose-p:text-sm prose-p:leading-relaxed prose-a:text-red-600 hover:prose-a:text-red-500 max-w-none">
          <p className="text-lg font-bold">Last Updated: September 2026</p>

          <h2>1. Data Collection</h2>
          <p>
            Oath collects information necessary to facilitate your commitment
            contracts (Oaths), including your email address, phone number, and
            financial transaction metadata. We do not sell your personal data to
            third parties. Oath is a habit-building, productivity, and health
            platform, not a gambling or betting application. Our sole purpose is
            to hold you accountable to your personal goals.
          </p>

          <h2>2. Financial Data</h2>
          <p>
            Your payment information is securely processed by our authorized
            payment gateways (including Razorpay and Paytm for our Indian
            users). We do not store your full credit card numbers or raw bank
            account credentials on our servers. Your &ldquo;Wallet&rdquo;
            balance merely reflects the ledger of your escrow deposits used for
            personal accountability. All funds are strictly held in escrow and
            returned upon successful completion of your self-defined goals,
            minus standard Oath Platform Fees.
          </p>

          <h2>3. Proof Submissions & Media</h2>
          <p>
            When you submit proof of your oath completion (images, videos, or
            text), this data is shared with your designated Nominee or Squad
            members for verification. Proof submissions may be temporarily
            retained to resolve disputes and maintain the integrity of the
            platform, after which they are subject to routine deletion.
          </p>

          <p>
            Social Ransom stores your chosen number, message and optional photo
            privately with your oath. Your referee cannot see them. You choose
            the recipient and confirm delivery in your messaging app. Dare Pact
            terms are visible to invited players before they join.
          </p>

          <h2>4. Public Profiles & The Wall</h2>
          <p>
            If you select &ldquo;Wall of Shame&rdquo; as a consequence for your
            Oath, you explicitly consent to having your failure excuse, original
            goal, and username published publicly on the Oath platform. Your
            username and reputation score are publicly visible on your profile
            to maintain platform accountability.
          </p>

          <h2>5. Third-Party Integrations</h2>
          <p>
            For features such as &ldquo;Anti-Charity&rdquo; donations, we may
            share minimal necessary transaction data with associated charities
            or automated webhooks to execute the promised donation on your
            behalf upon failure.
          </p>

          <h2>6. Data Deletion</h2>
          <p>
            You may request the deletion of your account at any time. Active
            funds in your wallet will be returned to you. However, records of
            completed or failed Oaths may be retained in anonymized formats for
            ledger integrity and legal compliance under Indian IT regulations.
          </p>
        </div>
      </article>
      <nav>
        <Link href="/"><ArrowLeft className="inline" size={16}/> Home</Link>
        <Link href="/contact">Contact us <ArrowUpRight className="inline" size={16}/></Link>
      </nav>
    </main>
  );
}
