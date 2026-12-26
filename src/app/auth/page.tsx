"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { Brand, Reaper } from "@/components/ui/brand";
import { Eye, EyeOff, AlertCircle, Loader2, CheckCircle } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useRouter, useSearchParams } from "next/navigation";
import { showToast } from "@/components/Toast";
import { checkUsernameAvailable } from "@/lib/data-hooks";

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] w-full flex items-center justify-center bg-zinc-50 dark:bg-[#09090b]">
          <div className="text-center">
            <Link href="/"><Brand /></Link>
            <noscript><p>Enable JavaScript to sign in.</p></noscript>
          </div>
        </div>
      }
    >
      <AuthForm />
    </Suspense>
  );
}

function AuthForm() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { signIn, signUp, signInWithGoogle } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get("redirect") || "/";
  const redirectUrl =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//")
      ? rawRedirect
      : "/";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setLoading(true);

    if (mode === "signup") {
      const cleanUsername = username.trim().toLowerCase().replace(/\s+/g, "_");
      if (cleanUsername.length < 3) {
        setError("Username must be at least 3 characters.");
        setLoading(false);
        return;
      }
      if (!/^[a-z0-9_]+$/.test(cleanUsername)) {
        setError(
          "Username can only contain letters, numbers, and underscores.",
        );
        setLoading(false);
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        setLoading(false);
        return;
      }

      const { available, error: availErr } =
        await checkUsernameAvailable(cleanUsername);
      if (!available) {
        setError(
          availErr ||
            `Username "@${cleanUsername}" is already taken. Please choose another.`,
        );
        setLoading(false);
        return;
      }

      const { error: err, confirmationRequired } = await signUp(
        email.trim(),
        password,
        cleanUsername,
      );

      if (err) {
        setError(err);
        showToast(err, "error");
      } else if (confirmationRequired) {
        setInfoMessage(
          "Account created. We sent a verification email to your address. Please verify to continue.",
        );
        showToast("Account created. Check your email to verify.", "success");
        setMode("signin");
      } else {
        showToast("Account created and verified! Welcome to OATH.", "success");
        router.push(redirectUrl);
      }
    } else {
      const { error: err } = await signIn(email.trim(), password);
      if (err) {
        setError(err);
        showToast(err, "error");
      } else {
        router.push(redirectUrl);
      }
    }
    setLoading(false);
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    const { error: err } = await signInWithGoogle(redirectUrl);
    if (err) {
      setError(err);
      showToast(err, "error");
    }
    setLoading(false);
  };

  return (
    <main className="access blueprint">
      <aside>
        <Link href="/">
          <Brand />
        </Link>
        <h2 className="headline">
          Keep your
          <br />
          word.
        </h2>
        <Reaper/>
      </aside>
      <div className="sheet">
        <h1 className="headline">
          {mode === "signin" ? "Welcome back" : "Join Oath"}
        </h1>
        <p className="mb-6 text-muted">
          {mode === "signin"
            ? "Your deadlines asked if you were still alive."
            : "Your excuses had a good run."}
        </p>
        {/* Toggle */}
        <div className="flex mb-6 bg-zinc-100 dark:bg-[#09090b] p-1">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError(null);
              setInfoMessage(null);
            }}
            className={`flex-1 py-2.5 text-xs font-extrabold transition-all ${
              mode === "signin"
                ? "bg-zinc-950 text-white dark:bg-zinc-800/80 dark:text-zinc-100 "
                : "text-zinc-500 hover:text-zinc-950 dark:text-zinc-500 dark:hover:text-zinc-300"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
              setInfoMessage(null);
            }}
            className={`flex-1 py-2.5 text-xs font-extrabold transition-all ${
              mode === "signup"
                ? "bg-zinc-950 text-white dark:bg-zinc-800/80 dark:text-zinc-100 "
                : "text-zinc-500 hover:text-zinc-950 dark:text-zinc-500 dark:hover:text-zinc-300"
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Informational Message */}
        {infoMessage && (
          <div className="mb-4 p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-start gap-2">
            <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
            <span>{infoMessage}</span>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="mb-4 p-3 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-bold flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Username (signup only) */}
          {mode === "signup" && (
            <div className="fade-in">
              <label
                htmlFor="auth-username"
                className="text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1.5 block"
              >
                Username
              </label>
              <input
                id="auth-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="iron_will"
                className="w-full px-3.5 py-3 text-base sm:text-sm font-medium bg-white dark:bg-zinc-950/50 outline-none transition-colors text-zinc-950 dark:text-zinc-50"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck="false"
                required
              />
            </div>
          )}

          {/* Email */}
          <div>
            <label
              htmlFor="auth-email"
              className="text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1.5 block"
            >
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="w-full px-3.5 py-3 text-base sm:text-sm font-medium bg-white dark:bg-zinc-950/50 outline-none transition-colors text-zinc-950 dark:text-zinc-50"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck="false"
              required
            />
          </div>

          {/* Password */}
          <div>
            <label
              htmlFor="auth-password"
              className="text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1.5 block"
            >
              Password{" "}
              {mode === "signup" && (
                <span className="text-xs text-zinc-400">(min 8 chars)</span>
              )}
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPw ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-3 pr-11 text-base sm:text-sm font-medium bg-white dark:bg-zinc-950/50 outline-none transition-colors text-zinc-950 dark:text-zinc-50"
                autoComplete={
                  mode === "signin" ? "current-password" : "new-password"
                }
                autoCapitalize="none"
                autoCorrect="off"
                minLength={mode === "signup" ? 8 : undefined}
                required
              />
              <button
                type="button"
                onClick={() => setShowPw(!showPw)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors p-2 min-w-[36px] min-h-[36px] flex items-center justify-center"
                aria-label={showPw ? "Hide password" : "Show password"}
              >
                {showPw ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-4 bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 font-extrabold text-xs hover:bg-zinc-800 dark:hover:bg-zinc-200 active:translate-x-0.5 active:translate-y-0.5 transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:pointer-events-none mt-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Processing...</span>
              </>
            ) : mode === "signin" ? (
              "Sign in"
            ) : (
              "Create Account & Join"
            )}
          </button>
        </form>

        <div className="mt-6 mb-6">
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full"></div>
            </div>
            <div className="relative flex justify-center text-xs font-bold">
              <span className="bg-white dark:bg-[#09090b] px-2 text-zinc-500">
                Or continue with
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="mt-4 w-full py-3.5 px-4 bg-white dark:bg-[#09090b] text-zinc-950 dark:text-zinc-50 font-extrabold text-xs hover:bg-zinc-50 dark:hover:bg-zinc-900 active:translate-x-0.5 active:translate-y-0.5 transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:pointer-events-none"
          >
            <svg
              viewBox="0 0 24 24"
              className="w-5 h-5 mr-1"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#EA4335"
              />
            </svg>
            Google
          </button>
        </div>

        {/* Footer info */}
        <div className="mt-2 pt-4 text-center">
          <p className="text-xs text-zinc-500">
            By signing in, you agree to Oath&apos;s{" "}
            <Link
              href="/terms"
              className="underline hover:text-zinc-950 dark:hover:text-zinc-200"
            >
              Terms
            </Link>{" "}
            and{" "}
            <Link
              href="/privacy"
              className="underline hover:text-zinc-950 dark:hover:text-zinc-200"
            >
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>
    </main>
  );
}
