"use client";
import { useMounted } from "@/lib/client-time";

import { useState, useRef } from "react";
import Link from "next/link";

import { useTheme } from "next-themes";
import { useAuth } from "@/lib/auth-context";
import {
  ArrowLeft,
  Paperclip,
  X,
  Send,
  Loader2,
  Sun,
  Moon,
  Bug,
  Flame,
  Lightbulb,
  ShieldAlert,
  HelpCircle,
  Terminal,
  User,
  Mail,
  FileText,
  AlertCircle,
} from "lucide-react";

const CONTACT_EMAIL = "aryansharma24112003@gmail.com";

const TOPICS = [
  {
    value: "bug",
    label: "Bug / Broken Flow",
    icon: Bug,
    iconColor: "text-red-600 dark:text-red-400",
  },
  {
    value: "feedback",
    label: "Beta Roast & Feedback",
    icon: Flame,
    iconColor: "text-amber-500",
  },
  {
    value: "feature",
    label: "Feature Request",
    icon: Lightbulb,
    iconColor: "text-yellow-500 dark:text-yellow-400",
  },
  {
    value: "exploit",
    label: "Security & Exploit",
    icon: ShieldAlert,
    iconColor: "text-purple-600 dark:text-purple-400",
  },
  {
    value: "other",
    label: "General Question",
    icon: HelpCircle,
    iconColor: "text-zinc-500",
  },
];

export default function ContactPage() {

  const { user, profile } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();

  const [enteredUsername, setUsername] = useState<string>();
  const username = enteredUsername ?? (profile?.username ? `@${profile.username}` : "");
  const [enteredEmail, setEmail] = useState<string>();
  const email = enteredEmail ?? user?.email ?? "";
  const [topic, setTopic] = useState("bug");
  const [message, setMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextUrl = mounted ? window.location.origin + "/contact/success" : "/contact/success";

  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      // Limit file to 10MB
      if (selected.size > 10 * 1024 * 1024) {
        setError("Attachment must be smaller than 10MB.");
        return;
      }
      setError(null);
      setFile(selected);
    }
  };

  const removeFile = () => {
    setFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    setError(null);

    if (!username.trim()) {
      e.preventDefault();
      setError("Please drop your username or name.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      e.preventDefault();
      setError("Please provide a valid email so we can reach you.");
      return;
    }
    if (!message.trim() || message.trim().length < 5) {
      e.preventDefault();
      setError("Please write a message before sending.");
      return;
    }

    // Do NOT preventDefault! FormSubmit only captures and attaches binary files
    // on a native multipart form POST. FormSubmit forwards the attachment to
    // aryansharma24112003@gmail.com and redirects to _next (/contact/success).
    setLoading(true);
  };

  const selectedTopic = TOPICS.find((t) => t.value === topic);
  const subjectLine = `[OATH BETA] ${selectedTopic?.label || "Message"} from ${username || "Anonymous"}`;

  return (
    <div className="support min-h-[100dvh] w-full bg-zinc-50 dark:bg-[#09090b] text-zinc-950 dark:text-zinc-50 flex flex-col font-sans transition-colors duration-200">
      {/* Top Bar with Generous Spacing */}
      <header className="w-full max-w-2xl mx-auto px-6 pt-8 pb-4 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-bold text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-red-600" />
          <span>Back to Oath</span>
        </Link>

        {mounted && (
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="p-2 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
            aria-label="Toggle theme"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="w-4 h-4 text-zinc-300" />
            ) : (
              <Moon className="w-4 h-4 text-zinc-800" />
            )}
          </button>
        )}
      </header>

      {/* Main Container */}
      <main className="flex-1 w-full max-w-2xl mx-auto px-6 pb-20 pt-4 flex flex-col justify-center">
        {/* Simple Headline and Joke with pretty SVG icon */}
        <div className="mb-10 text-left">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 text-xs font-extrabold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/20 mb-4">
            <Terminal className="w-3.5 h-3.5" />
            <span>OATH support</span>
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight leading-tight text-zinc-950 dark:text-zinc-50 mb-3">
            Talk to the devs.
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-lg">
            Found a bug? Give it a name and tell us where it lives.

          </p>
        </div>

        {/* Clean, Sexy Form with Ample Whitespace */}
        <div className="bg-white dark:bg-[#0c0c11] p-6 sm:p-10">
          {error && (
            <div className="mb-6 p-3.5 bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form
            ref={formRef}
            action={`https://formsubmit.co/${CONTACT_EMAIL}`}
            method="POST"
            encType="multipart/form-data"
            onSubmit={handleSubmit}
            className="space-y-6"
          >
            <input
              type="hidden"
              name="_next"
              value={nextUrl}
            />
            <input
              type="hidden"
              name="_subject"
              value={subjectLine}
            />
            <input type="hidden" name="_captcha" value="false" />
            <input type="hidden" name="_template" value="table" />
            {/* Honeypot: hidden from humans; FormSubmit silently drops submissions that fill it */}
            <input
              type="text"
              name="_honey"
              style={{ display: "none" }}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
            />
            <input type="hidden" name="_blacklist" value="accsmarket" />
            <input type="hidden" name="topic" value={selectedTopic?.label || topic} />

            {/* Username & Email Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label
                  htmlFor="contact-username"
                  className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-800 dark:text-zinc-200 mb-2"
                >
                  <User className="w-3.5 h-3.5 text-zinc-500" />
                  <span>Your Handle / Name</span>
                </label>
                <input
                  id="contact-username"
                  type="text"
                  name="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="@iron_will"
                  required
                  className="w-full px-4 py-3 font-bold text-sm bg-zinc-50 dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-email"
                  className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-800 dark:text-zinc-200 mb-2"
                >
                  <Mail className="w-3.5 h-3.5 text-zinc-500" />
                  <span>Your Email</span>
                </label>
                <input
                  id="contact-email"
                  type="email"
                  name="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  required
                  className="w-full px-4 py-3 font-bold text-sm bg-zinc-50 dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 focus:outline-none"
                />
              </div>
            </div>

            {/* Category Selector with Pretty SVG Icons */}
            <div>
              <span className="block text-xs font-extrabold text-zinc-800 dark:text-zinc-200 mb-2.5">
                What do you want to tell us?
              </span>

              {/* Responsive SVG Pill Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TOPICS.map((t) => {
                  const Icon = t.icon;
                  const isSelected = topic === t.value;
                  return (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => setTopic(t.value)}
                      className={`flex items-center gap-2.5 px-3 py-2.5 text-left text-xs font-bold transition-all cursor-pointer ${
                        isSelected
                        ? " bg-red-500/10 text-red-600 dark:text-red-400 "
                        : " bg-zinc-50 dark:bg-zinc-900/40 text-zinc-700 dark:text-zinc-300 "
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isSelected ? "text-red-600 dark:text-red-400" : t.iconColor}`} />
                      <span className="truncate">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Message Box */}
            <div>
              <label
                htmlFor="contact-message"
                className="block text-xs font-extrabold text-zinc-800 dark:text-zinc-200 mb-2"
              >
                Message
              </label>
              <textarea
                id="contact-message"
                name="message"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="What happened? What were you doing? Be as blunt or funny as you want..."
                required
                className="w-full px-4 py-3 font-medium text-sm bg-zinc-50 dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 focus:outline-none resize-y leading-relaxed"
              />
            </div>

            {/* Attachment Option with Clean SVG */}
            <div>
              <input
                ref={fileInputRef}
                type="file"
                name={file ? "attachment" : undefined}
                onChange={handleFileChange}
                accept="image/*,application/pdf,text/plain"
                className="hidden"
                id="file-upload-input"
              />

              {!file ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 border-dashed text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Paperclip className="w-3.5 h-3.5 text-zinc-500" />
                  <span>Attach screenshot or log (optional)</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-2 px-3.5 py-2 bg-zinc-100 dark:bg-zinc-900 text-xs font-bold">
                  <FileText className="w-4 h-4 text-red-600" />
                  <span className="truncate max-w-[200px] sm:max-w-xs">{file.name}</span>
                  <button
                    type="button"
                    onClick={removeFile}
                    className="p-1 hover:text-red-600 transition-colors ml-1 cursor-pointer"
                    title="Remove attachment"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Submit Action */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 px-6 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs sm:text-sm transition-all active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>SENDING...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>SEND TO DEVS</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
