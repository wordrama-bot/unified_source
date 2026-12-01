import { cache } from "react";
import { unstable_cache } from "next/cache";
import { API_BASE_URL } from "@/lib/config";
import type { SiteUpdate } from "./site-updates";

export type PublishedUpdate = Omit<SiteUpdate, "link"> & {
  link: SiteUpdate["link"] | null;
  seo_title: string | null;
  seo_description: string | null;
  updated_at: string;
};

const loadPublishedUpdates = unstable_cache(async (): Promise<PublishedUpdate[]> => {
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, "")}/api/v3/site-updates`, { cache: "no-store" });
  if (!response.ok) throw new Error("Unable to load published site updates");
  const { data } = await response.json();
  if (!Array.isArray(data)) throw new Error("Invalid site updates response");
  return data;
}, ["wordrama-published-site-updates"], { revalidate: 30 });
export const getPublishedUpdates = cache(loadPublishedUpdates);
export function yearsFor(updates: PublishedUpdate[]) {
  return Array.from(new Set(updates.map(u => u.date.slice(0,4)))).sort().reverse();
}
