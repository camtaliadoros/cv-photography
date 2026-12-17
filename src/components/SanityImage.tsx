"use client";

import Image, { type ImageProps } from "next/image";
import { sanityLoader } from "@/sanity/lib/image-loader";

/**
 * next/image with the Sanity loader attached. A loader is a function, so it
 * can't be passed from a Server Component — this wrapper sets it on the
 * client side instead.
 */
export function SanityImage(props: Omit<ImageProps, "loader">) {
  // alt is passed through in props; the lint rule can't see it.
  // eslint-disable-next-line jsx-a11y/alt-text
  return <Image {...props} loader={sanityLoader} />;
}
