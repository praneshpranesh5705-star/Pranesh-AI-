"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, CircleAlert, KeyRound, Mail, Sparkles } from "lucide-react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

type Mode = "signin" | "signup" | "reset";

export default function AccountPage() {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [userEmail, setUserEmail] = useState("");

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => setUserEmail(data.user?.email ?? ""));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? "");
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage(""); setError("");
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError("Supabase is not configured yet. Add the two public environment variables in Vercel and redeploy.");
      setBusy(false); return;
    }
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin + "/account" },
        });
        if (error) throw error;
        setMessage("Account request created. Check your email for the confirmation link before signing in.");
      } else if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        setMessage("You're signed in. Your account is ready.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin + "/account",
        });
        if (error) throw error;
        setMessage("If this email belongs to an account, a password reset link is on its way.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setError(error.message);
    else { setMessage("You have signed out."); setUserEmail(""); }
  }

  return (
    <main className="account-shell">
      <div className="account-orb account-orb-one" />
      <div className="account-orb account-orb-two" />
      <header className="account-header">
        <Link href="/" className="account-brand"><span><Sparkles size={19}/></span> Pranesh <b>AI</b></Link>
        <Link href="/" className="account-back"><ArrowLeft size={15}/> Back to workspace</Link>
      </header>
      <section className="account-layout">
        <div className="account-story">
          <div className="account-kicker"><i/> YOUR SPACE. YOUR INTELLIGENCE.</div>
          <h1>Think bigger.<br/><span>Build beyond.</span></h1>
          <p>One secure account for your AI workspace. Sign in to prepare your personal cloud space and keep your conversations connected.</p>
          <div className="account-perks">
            <div><CheckCircle2 size={16}/> Private account access</div>
            <div><CheckCircle2 size={16}/> Cloud conversation foundation</div>
            <div><CheckCircle2 size={16}/> Built for what's next</div>
          </div>
        </div>
        <div className="account-card">
          <div className="account-card-icon"><KeyRound size={20}/></div>
          {userEmail ? (
            <>
              <div className="account-kicker">ACCOUNT CONNECTED</div>
              <h2>Welcome back.</h2>
              <p className="account-subtitle">Signed in as <strong>{userEmail}</strong></p>
              <div className="account-success"><CheckCircle2 size={17}/> Your Pranesh AI account is active.</div>
              <button className="account-submit" onClick={() => { window.location.href = "/"; }}>Open workspace <ArrowRight size={16}/></button>
              <button className="account-switch" onClick={signOut}>Sign out</button>
            </>
          ) : (
            <>
              <div className="account-kicker">{mode === "signup" ? "CREATE YOUR ACCOUNT" : mode === "reset" ? "ACCOUNT RECOVERY" : "WELCOME BACK"}</div>
              <h2>{mode === "signup" ? "Join Pranesh AI." : mode === "reset" ? "Reset password." : "Your next idea starts here."}</h2>
              <p className="account-subtitle">{mode === "signup" ? "Set up your personal AI workspace." : mode === "reset" ? "We'll email you a secure reset link." : "Sign in to continue to your workspace."}</p>
              <form onSubmit={submit} className="account-form">
                <label>Email address</label>
                <div className="account-input"><Mail size={16}/><input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required/></div>
                {mode !== "reset" && <><label>Password</label><div className="account-input"><KeyRound size={16}/><input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" minLength={8} autoComplete={mode === "signup" ? "new-password" : "current-password"} required/></div></>}
                <button className="account-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"} <ArrowRight size={16}/></button>
              </form>
              <div className="account-feedback">
                {error && <span className="account-error"><CircleAlert size={15}/>{error}</span>}
                {message && <span className="account-success"><CheckCircle2 size={15}/>{message}</span>}
              </div>
              <div className="account-links">
                {mode === "signin" ? <><button onClick={() => { setMode("signup"); setMessage(""); setError(""); }}>Create account</button><button onClick={() => { setMode("reset"); setMessage(""); setError(""); }}>Forgot password?</button></> : <button onClick={() => { setMode("signin"); setMessage(""); setError(""); }}>Back to sign in</button>}
              </div>
            </>
          )}
          {!isSupabaseConfigured() && <p className="account-config-note">Setup needed: configure Supabase URL and publishable key in your deployment environment.</p>}
        </div>
      </section>
      <footer className="account-footer">PRANESH AI <span>·</span> PERSONAL INTELLIGENCE, REIMAGINED</footer>
    </main>
  );
}
