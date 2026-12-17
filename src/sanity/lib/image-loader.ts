import type { ImageLoaderProps } from "next/image";

/**
 * Asks Sanity's image CDN for each width directly, instead of routing every
 * photograph through Next's /_next/image optimiser. On Netlify that optimiser
 * missed its cache on every request and added roughly a second per image;
 * Sanity resizes at its own edge and caches the result.
 *
 * `src` is a cdn.sanity.io URL from `urlFor()`, which may already carry crop
 * parameters (rect, etc.) — those are kept and the size is set on top.
 */
export function sanityLoader({ src, width, quality }: ImageLoaderProps): string {
  const url = new URL(src);
  url.searchParams.set("w", String(width));
  url.searchParams.set("q", String(quality ?? 75));
  // Never upscale past the original; next/image asks for widths up to 3840.
  url.searchParams.set("fit", "max");
  // WebP or AVIF where the browser takes it, JPEG otherwise.
  url.searchParams.set("auto", "format");
  return url.toString();
}
