import Link from "next/link";
import CurrencyPicker from "@/components/CurrencyPicker";
import ThemeToggle from "@/components/ThemeToggle";
import "@/app/design-concept/style.css";

// Three places to go, two settings and your shelf. Everything else a visitor
// rarely needs (requests, collection tracking, staff) lives in the footer.
export default function PublicHeader() {
  return <header className="rar-concept-header rar-public-header">
    <Link className="rar-concept-logo" href="/" aria-label="RAR Index home"><b>R</b><span>RAR</span><small>INDEX</small></Link>
    <nav aria-label="Main navigation">
      <Link href="/browse">Discover</Link>
      <Link href="/collectors">Collectors</Link>
      <Link href="/buy-manga">Buy manga</Link>
      <span className="rar-header-settings"><CurrencyPicker /><ThemeToggle /></span>
    </nav>
    <Link className="rar-concept-header-cta" href="/portfolio">Your shelf <span>↗</span></Link>
  </header>;
}
