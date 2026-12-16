import Image from "next/image";
import Link from "next/link";
import { NewsletterForm } from "./NewsletterForm";
import { Eyebrow } from "./sections";

const headingClass =
  "mb-4 font-sans text-[13px] font-black tracking-[0.18em] text-straw uppercase";
const linkClass =
  "text-linen underline underline-offset-[3px] decoration-1 transition-colors hover:text-straw";

export function Footer({
  brandName,
  email,
  instagramUrl,
  newsletterHeading,
  newsletterBody,
  newsletterPrivacyNote,
  blurb,
  seoLine,
}: {
  brandName: string;
  email: string;
  instagramUrl: string;
  newsletterHeading: string;
  newsletterBody: string;
  newsletterPrivacyNote: string;
  blurb: string;
  seoLine: string;
}) {
  return (
    <>
      {/* Newsletter sits on linen above the footer, not inside it. */}
      <section className="border-t border-linen-deep bg-linen-soft px-(--gutter) py-[clamp(56px,7vw,88px)]">
        <div className="mx-auto grid max-w-[1200px] grid-cols-[repeat(auto-fit,minmax(280px,1fr))] items-center gap-[clamp(28px,4vw,64px)]">
          <div className="min-w-0">
            <Eyebrow>Keep in touch</Eyebrow>
            <h2 className="mt-4 mb-3 text-[clamp(24px,3vw,38px)]">
              {newsletterHeading}
            </h2>
            <p className="max-w-[44ch] text-muted">{newsletterBody}</p>
          </div>
          <div className="min-w-0">
            <NewsletterForm source="Footer" privacyNote={newsletterPrivacyNote} />
          </div>
        </div>
      </section>

      {/*
        A deeper forest than the section backgrounds — the design derives it
        with oklch lightness * 0.62.
      */}
      <footer className="bg-[oklch(from_var(--forest)_calc(l*0.62)_c_h)] px-(--gutter) pt-[clamp(56px,7vw,72px)] pb-8">
        <div className="mx-auto max-w-[1200px]">
          <div className="grid gap-x-[clamp(24px,3vw,48px)] gap-y-10 sm:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr_1fr]">
            <div className="min-w-0">
              <Link href="/" aria-label={`${brandName} — home`} className="inline-block">
                <Image
                  src="/logo/logo-stamp-linen.png"
                  alt={brandName}
                  width={2830}
                  height={2830}
                  sizes="112px"
                  className="h-[112px] w-auto"
                />
              </Link>
              <p className="mt-7 max-w-[34ch] text-[16px] leading-[1.85] text-straw">
                {blurb}
              </p>
            </div>

            <div className="min-w-0">
              <h2 className={headingClass}>Where I work</h2>
              <p className="max-w-[32ch] text-[16px] leading-[1.85] text-linen">{seoLine}</p>
            </div>

            <div className="min-w-0">
              <h2 className={headingClass}>Say hello</h2>
              <ul className="flex flex-col gap-2.5 text-[16px]">
                <li>
                  <a href={`mailto:${email}`} className={linkClass}>
                    {email}
                  </a>
                </li>
                <li>
                  <a
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={linkClass}
                  >
                    Instagram
                  </a>
                </li>
                <li>
                  <Link href="/gift-vouchers" className={linkClass}>
                    Gift vouchers
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className={linkClass}>
                    Privacy policy
                  </Link>
                </li>
              </ul>
            </div>

            <div className="min-w-0">
              <h2 className={headingClass}>For businesses</h2>
              <p className="text-[16px] leading-[1.85] text-linen">
                Corporate and event photography
              </p>
              <a
                href="https://velucciphotography.com"
                target="_blank"
                rel="noopener"
                className="mt-2 inline-block border-b border-linen pb-0.5 font-display text-[18px] text-linen transition-colors hover:border-straw hover:text-straw"
              >
                velucciphotography.com <span aria-hidden="true">&rarr;</span>
              </a>
            </div>
          </div>

          <div className="mt-[clamp(56px,8vw,120px)] border-t border-linen/15 pt-6">
            <p className="text-[14px] text-straw">
              &copy; {new Date().getFullYear()} {brandName}
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
