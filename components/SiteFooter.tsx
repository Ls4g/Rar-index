import Link from "next/link";

// Small footer on every page, holding what the header leaves out: requests,
// collection tracking, the About, Privacy and Terms pages, and staff sign-in.
export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <nav aria-label="About RAR Index">
        <Link href="/collection">Track your collection</Link>
        <Link href="/request-edition">Request a manga</Link>
        <Link href="/about">About</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/staff-login">Staff</Link>
      </nav>
      <p>RAR Index is independent and is not affiliated with eBay or any publisher.</p>
    </footer>
  );
}
