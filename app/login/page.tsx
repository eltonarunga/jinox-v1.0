"use client";

import { FormEvent, Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { getSafeRedirectPath } from "@/lib/auth/safe-redirect";
import { getPublicSupabaseConfig } from "@/lib/supabase/public-config";

function LoginPageContent() {
  const searchParams = useSearchParams();
  const authConfigured = Boolean(getPublicSupabaseConfig());
  // Enabled only on the dedicated staging preview; production remains invite/Google-only.
  const allowEmailAuth = process.env.NEXT_PUBLIC_JINOX_ALLOW_EMAIL_AUTH === "true";
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(() => {
    const code = searchParams.get("error");
    if (code === "oauth_callback") return "Google sign-in could not be completed. Please try again. If the problem continues, ask the platform administrator to verify the OAuth callback configuration.";
    if (code === "configuration") return "Authentication is not configured for this deployment. Workspace access is disabled until the administrator completes setup.";
    if (code === "auth_unavailable") return "We could not verify your session. Please try again when authentication is available.";
    return "";
  });
  const [notice, setNotice] = useState("");

  function safeNextPath() {
    return getSafeRedirectPath(searchParams.get("next"), window.location.origin);
  }

  function authCallbackUrl() {
    const callbackUrl = new URL("/auth/callback", window.location.origin);
    callbackUrl.searchParams.set("next", safeNextPath());
    return callbackUrl.toString();
  }

  async function signInWithGoogle() {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) throw new Error("Sign-in is not configured for this deployment. Please contact the platform administrator.");
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: authCallbackUrl(),
          queryParams: { access_type: "offline", prompt: "select_account" },
        },
      });
      if (authError) throw authError;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start Google sign-in. Please try again.");
      setLoading(false);
    }
  }

  async function submitEmailAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) throw new Error("Sign-in is not configured for this deployment.");
      const normalizedEmail = email.trim().toLowerCase();
      if (mode === "signin") {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (authError) throw authError;
        window.location.assign(safeNextPath());
        return;
      }

      const { data, error: authError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: { emailRedirectTo: authCallbackUrl() },
      });
      if (authError) throw authError;
      if (data.session) {
        window.location.assign(safeNextPath());
        return;
      }
      setNotice("Account request created. Check your email for the confirmation link before signing in. A new account has no project access until a project owner grants a role.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication could not be completed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-white px-5 py-12 text-neutral-950">
      <section className="w-full max-w-md">
        <div className="border border-neutral-200 bg-white p-7 sm:p-9">
          <p className="text-xs font-semibold uppercase tracking-[.18em] text-neutral-500">JinoX account access</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-3 text-sm leading-6 text-neutral-600">Authentication confirms your identity; access to projects, datasets and case records is still controlled by your assigned permissions.</p>

          {allowEmailAuth && (
            <div className="mt-7">
              <div className="grid grid-cols-2 border border-neutral-200 p-1" role="group" aria-label="Email authentication mode">
                <button type="button" onClick={() => { setMode("signin"); setError(""); setNotice(""); }} aria-pressed={mode === "signin"} className={mode === "signin" ? "bg-black px-3 py-2 text-sm font-semibold text-white" : "px-3 py-2 text-sm font-medium text-neutral-600 hover:bg-neutral-50"}>Sign in</button>
                <button type="button" onClick={() => { setMode("signup"); setError(""); setNotice(""); }} aria-pressed={mode === "signup"} className={mode === "signup" ? "bg-black px-3 py-2 text-sm font-semibold text-white" : "px-3 py-2 text-sm font-medium text-neutral-600 hover:bg-neutral-50"}>Create account</button>
              </div>
              <form className="mt-4 space-y-3" onSubmit={submitEmailAuth}>
                <label className="block text-sm font-medium">Email address
                  <input type="email" name="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="jx-field" disabled={loading || !authConfigured} />
                </label>
                <label className="block text-sm font-medium">Password
                  <input type="password" name="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} className="jx-field" disabled={loading || !authConfigured} />
                </label>
                <button type="submit" disabled={loading || !authConfigured} className="jx-button-primary w-full disabled:cursor-not-allowed disabled:opacity-60">
                  {loading ? "Please wait…" : mode === "signin" ? "Sign in with email" : "Create staging account"}
                </button>
              </form>
              <p className="mt-3 text-xs leading-5 text-neutral-500">Email account creation is enabled only for the dedicated staging preview. New accounts receive no project access until an owner assigns a project role.</p>
            </div>
          )}

          <div className="mt-7">
            {allowEmailAuth && <div className="mb-5 flex items-center gap-3 text-xs text-neutral-400"><span className="h-px flex-1 bg-neutral-200" /><span>OR CONTINUE WITH</span><span className="h-px flex-1 bg-neutral-200" /></div>}
            <button type="button" onClick={signInWithGoogle} disabled={loading || !authConfigured || searchParams.get("error") === "configuration"}
              className="flex min-h-12 w-full items-center justify-center gap-3 border border-neutral-300 bg-black px-4 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60">
              <span aria-hidden="true" className="grid h-5 w-5 place-items-center border border-white/70 text-xs font-bold">G</span>
              {loading ? "Redirecting…" : "Continue with Google"}
            </button>
          </div>

          {(!authConfigured || error) ? <p role="alert" className="mt-4 border border-neutral-200 bg-neutral-50 p-3 text-sm leading-6 text-neutral-700">{error || "Authentication is not configured for this deployment. Workspace access is disabled until the administrator completes setup."}</p> : null}
          {notice && <p role="status" className="mt-4 border border-neutral-200 bg-neutral-50 p-3 text-sm leading-6 text-neutral-700">{notice}</p>}
          <p className="mt-6 text-xs leading-5 text-neutral-500">By continuing, you acknowledge the <Link href="/terms" className="font-semibold text-neutral-800 underline underline-offset-2">Terms of Service</Link> and <Link href="/privacy" className="font-semibold text-neutral-800 underline underline-offset-2">Privacy Policy</Link>.</p>
          <p className="mt-4 border-t border-neutral-200 pt-4 text-xs leading-5 text-neutral-500">JinoX AI is a platform prototype. Its outputs are not validated clinical decision support and must not replace professional judgment.</p>
        </div>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return <Suspense fallback={<main className="flex min-h-[70vh] items-center justify-center bg-white"><p className="text-sm text-neutral-600">Loading sign-in…</p></main>}><LoginPageContent /></Suspense>;
}
