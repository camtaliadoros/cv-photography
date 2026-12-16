export const site = {
  name: "Cam Velucci Photography",
  url: "https://camvelucci.com",
  email: "hello@camvelucci.com",
  instagram: "camvelucciphotography",
  instagramUrl: "https://instagram.com/camvelucciphotography",
  /** Where mini-session slots are booked and paid for. */
  miniBookingUrl:
    "https://camvelucciphotography.pixieset.com/booking/pumpkin-festival-minis",
  /**
   * Stripe Payment Links for gift vouchers. The full-session link also offers
   * the extra images as optional items at checkout, so "Add images to a
   * voucher" uses it too.
   */
  voucherCheckout: {
    fullSession: "https://buy.stripe.com/28EaEXa8i6X28q25MdbV601",
    anyAmount: "https://buy.stripe.com/6oU9ATa8i6X29u6eiJbV602",
  },
  region: "Hertfordshire",
  areasServed: [
    "St Albans",
    "Harpenden",
    "Hitchin",
    "Welwyn Garden City",
    "Hertford",
    "London",
  ],
  tagline: "Expressive photography for families who feel it all.",
  subline: "Story-led family and motherhood sessions",
} as const;

export const nav = [
  { href: "/portfolio", label: "Portfolio" },
  { href: "/about", label: "About" },
  { href: "/sessions", label: "Sessions" },
  { href: "/mini-sessions", label: "Mini sessions" },
] as const;
