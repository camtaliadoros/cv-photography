import type { Metadata } from "next";
import Image from "next/image";
import { sanityFetch } from "@/sanity/lib/fetch";
import { siteSettingsQuery } from "@/sanity/lib/queries";
import type { SiteSettings } from "@/sanity/lib/types";
import { Cta } from "@/components/Cta";
import { Eyebrow } from "@/components/sections";
import { giftVoucherContent as c } from "@/lib/content";
import { pageOpenGraph } from "@/lib/metadata";
import { site } from "@/lib/site";
import dadAndDaughter from "@/assets/gift-vouchers/dad-and-daughter.jpg";
import babyAndSister from "@/assets/gift-vouchers/baby-and-sister.jpg";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: c.seoTitle,
    description: c.seoDescription,
    alternates: { canonical: "/gift-vouchers" },
    openGraph: await pageOpenGraph("/gift-vouchers"),
  };
}

/** A card label that is also the card's heading, so the page outline reads properly. */
const cardHeading =
  "font-sans text-xs font-black tracking-[0.18em] uppercase leading-[1.7]";

export default async function GiftVouchersPage() {
  const settings = await sanityFetch<SiteSettings>(siteSettingsQuery, {}, ["siteSettings"]);
  const email = settings?.contactEmail ?? site.email;

  return (
    <>
      {/* ---------- Hero ---------- */}
      <section className="px-(--gutter) pt-(--section-lg) pb-[clamp(56px,7vw,80px)]">
        <div className="mx-auto grid max-w-[1200px] items-center gap-[clamp(40px,5vw,64px)] lg:grid-cols-[1.05fr_1fr]">
          <div className="min-w-0">
            <Eyebrow>{c.heroEyebrow}</Eyebrow>
            <h1 className="mt-4 text-[clamp(36px,4.6vw,56px)] leading-[1.1]">{c.heroHeading}</h1>
            <p className="mt-6 max-w-[520px]">{c.heroBody}</p>
            <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
              <Cta href="#vouchers">{c.heroCta}</Cta>
              <a
                href={`mailto:${email}`}
                className="text-[15px] text-forest underline underline-offset-[3px] transition-colors hover:text-honey-deep"
              >
                {c.heroQuestion}
              </a>
            </div>
          </div>

          {/* A preview of the voucher itself, not a filled card of copy. */}
          <div className="flex min-w-0 gap-3.5 rounded-2xl bg-forest p-[18px]">
            <div className="w-[42%] shrink-0 self-center">
              <Image
                src={dadAndDaughter}
                alt={c.heroImageAlt}
                placeholder="blur"
                priority
                sizes="(max-width: 1024px) 38vw, 220px"
                className="block h-auto w-full"
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2.5 border border-straw bg-linen px-[clamp(14px,2vw,20px)] py-[clamp(16px,2.2vw,22px)] text-forest">
              <p className="text-[10px] font-black tracking-[0.22em] text-honey-deep uppercase">
                {c.previewLabel}
              </p>
              <p className="font-display text-[clamp(19px,2.2vw,24px)] leading-[1.15]">
                {c.previewHeading}
              </p>
              <div aria-hidden className="h-px w-8 bg-honey" />
              <p className="text-[13px] leading-[1.6]">{c.previewBody}</p>
              <p className="mt-auto text-[11px] leading-normal text-forest/80">{c.previewNote}</p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Vouchers ---------- */}
      <section id="vouchers" className="scroll-mt-24 px-(--gutter) pb-(--section)">
        <div className="mx-auto max-w-[1200px]">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="flex min-w-0 flex-col rounded-3xl bg-forest p-[clamp(28px,3.4vw,40px)] text-linen">
              <h2 className={`${cardHeading} text-straw`}>{c.fullLabel}</h2>
              <p className="mt-3 font-display text-[clamp(42px,4.4vw,52px)] leading-[1.1]">
                {c.fullPrice}
              </p>
              <div aria-hidden className="mt-6 mb-[22px] h-px bg-linen/20" />
              <ul className="flex flex-col gap-3 text-base">
                {c.fullIncludes.map((point) => (
                  <li key={point} className="flex gap-3.5">
                    <span aria-hidden className="text-honey">
                      ✱
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-8">
                <Cta href={site.voucherCheckout.fullSession} tone="onDark">
                  {c.fullCta}
                </Cta>
              </div>
            </div>

            <div className="flex min-w-0 flex-col rounded-3xl border border-linen-deep bg-linen-soft p-[clamp(28px,3.4vw,40px)] text-forest">
              <h2 className={`${cardHeading} text-honey-deep`}>{c.anyLabel}</h2>
              <p className="mt-3 font-display text-[clamp(34px,3.4vw,40px)] leading-[1.1]">
                {c.anyHeading}
              </p>
              <div aria-hidden className="mt-6 mb-[22px] h-px bg-linen-deep" />
              <p className="text-base">{c.anyBody}</p>
              <div className="mt-auto pt-8">
                <Cta href={site.voucherCheckout.anyAmount}>{c.anyCta}</Cta>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-12 gap-y-6 rounded-3xl border border-straw px-[clamp(28px,3.4vw,40px)] py-8 text-forest">
            <div className="min-w-0 flex-[1_1_420px]">
              <h2 className={`${cardHeading} text-honey-deep`}>{c.extrasLabel}</h2>
              <p className="mt-2.5 font-display text-[clamp(22px,2.2vw,26px)] leading-[1.25]">
                {c.extrasHeading}
              </p>
              <p className="mt-2.5 text-base">{c.extrasBody}</p>
            </div>
            <Cta href={site.voucherCheckout.fullSession} className="shrink-0">
              {c.extrasCta}
            </Cta>
          </div>
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section className="bg-marigold-tint px-(--gutter) py-[clamp(56px,7vw,88px)]">
        <div className="mx-auto max-w-[1200px]">
          <Eyebrow>{c.stepsEyebrow}</Eyebrow>
          <h2 className="mt-3.5 text-[clamp(30px,3.4vw,40px)] leading-[1.15]">{c.stepsHeading}</h2>
          <ol className="mt-12 grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-10">
            {c.steps.map((step, i) => (
              <li key={step.heading} className="text-forest">
                <p aria-hidden className="font-display text-[40px] leading-[1.2] text-honey-deep">
                  {i + 1}
                </p>
                <h3 className="mt-2 font-sans text-[15px] font-black tracking-normal">
                  {step.heading}
                </h3>
                <p className="mt-1.5 text-base">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- Good to know ---------- */}
      <section className="px-(--gutter) py-(--section)">
        <div className="mx-auto grid max-w-[1200px] gap-[clamp(40px,5vw,64px)] lg:grid-cols-[1fr_1.4fr]">
          <div className="min-w-0">
            <Eyebrow>{c.detailsEyebrow}</Eyebrow>
            <h2 className="mt-3.5 text-[clamp(30px,3.4vw,40px)] leading-[1.15]">
              {c.detailsHeading}
            </h2>
            <Image
              src={babyAndSister}
              alt={c.detailsImageAlt}
              placeholder="blur"
              sizes="(max-width: 1024px) 100vw, 460px"
              className="mt-9 block h-auto w-full"
            />
          </div>
          <div className="flex min-w-0 flex-col">
            {c.details.map((item) => (
              <div key={item.question} className="border-b border-straw py-6">
                <h3 className="text-[21px] leading-[1.35] tracking-normal">{item.question}</h3>
                <p className="mt-2 text-base">{item.answer}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Closing ---------- */}
      <section className="bg-forest px-(--gutter) py-[clamp(56px,7vw,88px)] text-center">
        <div className="mx-auto max-w-[720px]">
          <h2 className="text-[clamp(28px,3vw,36px)] leading-[1.2] text-linen">{c.closingHeading}</h2>
          <p className="mt-4 text-linen/85">{c.closingBody}</p>
          <div className="mt-7">
            <Cta href={`mailto:${email}`} tone="onDark">
              {email}
            </Cta>
          </div>
        </div>
      </section>
    </>
  );
}
