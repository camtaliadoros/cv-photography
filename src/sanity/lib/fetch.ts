import { client } from "./client";

/**
 * All content on this site changes rarely and is read on every request, so
 * everything is cached rather than fetched fresh. Tagged so the Sanity publish
 * webhook (api/revalidate) can purge a single type straight away; the daily
 * timer is only a backstop in case a webhook call is missed. Each timed
 * refresh makes the next visitor wait while the page rebuilds, so it stays
 * long.
 */
export async function sanityFetch<T>(
  query: string,
  params: Record<string, unknown> = {},
  tags: string[] = [],
): Promise<T | null> {
  try {
    return await client.fetch<T>(query, params, {
      next: { revalidate: 86400, tags },
    });
  } catch (error) {
    // A CMS outage should degrade the page, not take the site down. Pages
    // fall back to their built-in defaults when this returns null.
    console.error("Sanity fetch failed:", error);
    return null;
  }
}
