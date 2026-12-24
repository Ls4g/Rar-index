"use client";

import { FormEvent, useEffect, useRef } from "react";
import EditionCover from "@/components/EditionCover";

export type AuthCover = {
  id: string;
  title: string | null;
  series: string | null;
  volume_number: string | null;
  language: string | null;
  cover_image_url: string | null;
  cover_verification_status: string | null;
};

export type AuthMode = "sign-up" | "sign-in" | "forgot";
type Mode = AuthMode;

type PortfolioAuthProps = {
  mode: Mode;
  setMode: (mode: Mode) => void;
  email: string;
  setEmail: (value: string) => void;
  password: string;
  setPassword: (value: string) => void;
  authMessage: string;
  authPending: boolean;
  signUpSentTo: string | null;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  initialEditionId: string;
  authCovers: AuthCover[];
};

// Feature preview only — never a numeric mockup. A fabricated "£1,240" or a
// fake gain percentage here would be exactly the kind of invented figure
// AGENTS.md forbids everywhere else on the site; the real dashboard earns
// its numbers from verified evidence after sign-in.
const PREVIEW_TILES = [
  { icon: "◒", title: "Everything you own", copy: "Every edition on one shelf, down to the publisher and language." },
  { icon: "↗", title: "Share your shelf", copy: "Show your collection off with your own collector page, when you choose." },
  { icon: "◈", title: "Real prices, when you need them", copy: "Verified completed sales only. Never asking prices or guesses." },
  { icon: "◐", title: "Private until you share", copy: "Choose what to show. What you paid always stays yours." },
];

export default function PortfolioAuth({ mode, setMode, email, setEmail, password, setPassword, authMessage, authPending, signUpSentTo, onSubmit, initialEditionId, authCovers }: PortfolioAuthProps) {
  const sentHeading = useRef<HTMLHeadingElement>(null);
  const signUpSent = signUpSentTo !== null;
  useEffect(() => {
    if (signUpSent) sentHeading.current?.focus();
  }, [signUpSent]);

  return (
    <section className="portfolio-auth">
      <div className="portfolio-auth-intro">
        <div className="portfolio-auth-cover-wall" aria-hidden="true">{authCovers.map((edition) => <div key={edition.id}><EditionCover title={edition.title} series={edition.series} volumeNumber={edition.volume_number} language={edition.language} imageUrl={edition.cover_image_url} imageStatus={edition.cover_verification_status} /></div>)}</div>
        <div className="portfolio-auth-intro-copy">
        <p className="eyebrow">The home for manga collectors</p>
        <h1>All your manga. <em>One shelf.</em></h1>
        <p className="portfolio-auth-lede">Track what you own, share your collection, and see verified sale prices when you need them. <strong>Free.</strong></p>
        {initialEditionId ? (
          <p className="portfolio-add-context">You&apos;re adding a specific manga. Create an account or sign in and it will be waiting for you.</p>
        ) : null}
        <div className="portfolio-preview-grid" aria-hidden="true">
          {PREVIEW_TILES.map((tile) => (
            <div className="portfolio-preview-tile" key={tile.title}>
              <span className="portfolio-preview-icon">{tile.icon}</span>
              <strong>{tile.title}</strong>
              <p>{tile.copy}</p>
            </div>
          ))}
        </div>
        </div>
      </div>
      {signUpSent ? (
        <div className="portfolio-auth-form portfolio-auth-sent">
          <h2 ref={sentHeading} tabIndex={-1}>Check your email</h2>
          {/* Supabase returns the same response for an existing account, so this must not promise an email was sent. */}
          <p>If <strong>{signUpSentTo}</strong> is new to RAR, a confirmation link is on its way. Open it to finish creating your account.</p>
        </div>
      ) : (
      <form className="portfolio-auth-form" onSubmit={onSubmit} aria-busy={authPending}>
        <div className="portfolio-auth-options" aria-label="Portfolio access">
          <button className={mode === "sign-up" ? "selected" : ""} type="button" onClick={() => setMode("sign-up")}>Create free account</button>
          <button className={mode !== "sign-up" ? "selected" : ""} type="button" onClick={() => setMode("sign-in")}>Sign in</button>
        </div>
        <p className="eyebrow">{mode === "sign-in" ? "Welcome back" : mode === "forgot" ? "Reset your password" : "Start your private portfolio"}</p>
        <label>Email<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" /></label>
        {mode === "forgot" ? null : <label>Password<input type="password" required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === "sign-in" ? "current-password" : "new-password"} /></label>}
        <button type="submit" disabled={authPending}>{mode === "sign-in" ? "Sign in" : mode === "forgot" ? "Email me a reset link" : "Create free account"}</button>
        {mode === "sign-in" ? <button className="portfolio-auth-link" type="button" onClick={() => setMode("forgot")}>Forgot your password?</button> : null}
        {mode === "forgot" ? <button className="portfolio-auth-link" type="button" onClick={() => setMode("sign-in")}>Back to sign in</button> : null}
        {authMessage ? <p role="status">{authMessage}</p> : null}
        <p className="portfolio-auth-note">{mode === "sign-up" ? "Create a free account to keep your holdings private and available across devices." : mode === "forgot" ? "We'll email a link that lets you choose a new password." : "No holding data is ever shown before you sign in."}</p>
      </form>
      )}
    </section>
  );
}
