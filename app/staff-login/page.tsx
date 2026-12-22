import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import StaffLoginForm from "@/components/StaffLoginForm";
import ThemeToggle from "@/components/ThemeToggle";

export const metadata: Metadata = {
  title: "Staff sign-in | RAR Index",
  robots: { index: false, follow: false },
};

export default function StaffLoginPage() {
  return (
    <main className="review-page staff-login-page">
      <header className="site-header">
        <Link className="brand" href="/" aria-label="RAR Index home"><span className="brand-mark">R</span><span>RAR</span><em>Index</em></Link>
        <div className="staff-header-actions"><span className="header-note">Staff access</span><ThemeToggle /></div>
      </header>
      <section className="staff-login-card">
        <p className="eyebrow">RAR internal tools</p>
        <h1>Staff sign in</h1>
        <p>Sign in with your staff credentials.</p>
        <Suspense fallback={<p className="staff-login-loading">Loading secure sign-in...</p>}>
          <StaffLoginForm />
        </Suspense>
      </section>
    </main>
  );
}
