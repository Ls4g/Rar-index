// The one place RAR's public address is written. When the site moves to its
// own domain, set NEXT_PUBLIC_SITE_URL in Vercel and every canonical link,
// sitemap entry and share picture follows it.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://rar-index.vercel.app").replace(/\/+$/, "");
