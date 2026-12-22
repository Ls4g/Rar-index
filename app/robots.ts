import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Staff pages sit behind sign-in and need no mention here: naming them would
// only advertise their addresses.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" }, sitemap: `${SITE_URL}/sitemap.xml` };
}
