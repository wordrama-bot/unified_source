import { getPublishedUpdates, yearsFor } from "@/data/published-site-updates";
export const dynamic = "force-dynamic";
export async function GET() {
  const updates = await getPublishedUpdates();
  const urls = ["/whats-new", ...yearsFor(updates).map(y => `/whats-new/${y}`), ...updates.map(u => `/whats-new/${u.date.slice(0,4)}/${u.slug}`)];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(url => `<url><loc>https://wordrama.io${url}</loc></url>`).join("")}</urlset>`, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store" } });
}
