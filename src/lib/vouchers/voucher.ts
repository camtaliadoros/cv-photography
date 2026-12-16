import type Stripe from "stripe";

/**
 * Everything about one gift voucher, worked out from a paid Stripe checkout
 * session. Pure: no network, so it can be tested on its own.
 */
export interface VoucherDetails {
  kind: "fullSession" | "anyAmount";
  sessionId: string;
  buyerName: string;
  buyerEmail: string;
  to?: string;
  from?: string;
  message?: string;
  /** Extras bought with a full session voucher, in the order they're shown. */
  extras: ("fiveExtra" | "fullGallery")[];
  /** In pounds. */
  amountPaid: number;
  /** YYYY-MM-DD, in Europe/London. */
  dateIssued: string;
  /** YYYY-MM-DD, twelve months after dateIssued. */
  validUntil: string;
}

/** The design fits about 150 characters of message. */
export const MESSAGE_MAX = 150;
/** Stripe allows 255 characters in a text field; a name longer than this wouldn't fit the For row. */
export const NAME_MAX = 30;

const FULL_SESSION_INCLUDES = "Full session (2h, 5 hand-edited images)";

export function voucherKind(
  session: Pick<Stripe.Checkout.Session, "payment_link">,
  links: { fullSession?: string; anyAmount?: string },
): VoucherDetails["kind"] | null {
  const link =
    typeof session.payment_link === "string" ? session.payment_link : session.payment_link?.id;
  if (!link) return null;
  if (link === links.fullSession) return "fullSession";
  if (link === links.anyAmount) return "anyAmount";
  return null;
}

export function buildVoucherDetails(
  session: Stripe.Checkout.Session,
  kind: VoucherDetails["kind"],
  lineItems: Pick<Stripe.LineItem, "description">[],
  now: Date = new Date(),
): VoucherDetails {
  const dateIssued = londonDate(now);
  return {
    kind,
    sessionId: session.id,
    buyerName: clean(session.customer_details?.name) ?? "",
    buyerEmail: session.customer_details?.email ?? "",
    to: truncate(customField(session, "to"), NAME_MAX),
    from: truncate(customField(session, "from"), NAME_MAX),
    message: truncate(customField(session, "message"), MESSAGE_MAX),
    extras: kind === "fullSession" ? extrasFrom(lineItems) : [],
    amountPaid: (session.amount_total ?? 0) / 100,
    dateIssued,
    validUntil: addTwelveMonths(dateIssued),
  };
}

/** The Airtable "Includes" text. */
export function includesText(v: VoucherDetails): string {
  if (v.kind === "anyAmount") return `${formatPounds(v.amountPaid)} towards a session`;
  const extras = v.extras.map((e) => (e === "fiveExtra" ? " + 5 extra images" : " + full gallery"));
  return FULL_SESSION_INCLUDES + extras.join("");
}

/** The voucher's Includes row, or undefined when the row should be left out. */
export function voucherIncludesRow(v: VoucherDetails): string | undefined {
  if (v.kind === "anyAmount") return `${formatPounds(v.amountPaid)} towards a session`;
  if (v.extras.length === 0) return undefined;
  const words = v.extras.map((e) => (e === "fiveExtra" ? "5 extra images" : "Full gallery"));
  return words.join(" and ");
}

/** The voucher's For row: "Sophie, from Mum and Dad", "Sophie" or "From Mum and Dad". */
export function voucherForRow(v: Pick<VoucherDetails, "to" | "from">): string | undefined {
  if (v.to && v.from) return `${v.to}, from ${v.from}`;
  if (v.to) return v.to;
  if (v.from) return `From ${v.from}`;
  return undefined;
}

export function voucherNumber(seq: number): string {
  return `GV-${String(seq).padStart(3, "0")}`;
}

export function voucherFileName(number: string): string {
  return `Cam-Velucci-Gift-Voucher-${number}.pdf`;
}

/** "2027-12-16" → "December 2027", as Cam's vouchers show it. */
export function monthYear(isoDate: string): string {
  const [y, m] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

export function formatPounds(amount: number): string {
  return Number.isInteger(amount) ? `£${amount}` : `£${amount.toFixed(2)}`;
}

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? "";
}

/* ------------------------------------------------------------------ */

/**
 * The custom field keys were made by the Stripe dashboard, so match on the
 * key or the label: "To", "From", "Message for the voucher".
 */
function customField(
  session: Stripe.Checkout.Session,
  which: "to" | "from" | "message",
): string | undefined {
  const field = (session.custom_fields ?? []).find((f) => {
    const key = f.key.toLowerCase();
    const label = (f.label?.custom ?? "").trim().toLowerCase();
    if (which === "message") return key.startsWith("message") || label.startsWith("message");
    return key === which || label === which;
  });
  return clean(field?.text?.value);
}

function extrasFrom(lineItems: Pick<Stripe.LineItem, "description">[]): VoucherDetails["extras"] {
  const names = lineItems.map((li) => (li.description ?? "").toLowerCase());
  const extras: VoucherDetails["extras"] = [];
  if (names.some((n) => /extra\s*5\s*images|5\s*extra\s*images/.test(n))) extras.push("fiveExtra");
  if (names.some((n) => n.includes("full gallery"))) extras.push("fullGallery");
  return extras;
}

/**
 * Trims and tidies a value from checkout. Emoji are dropped, because the
 * voucher's fonts have no glyphs for them and they'd print as gaps. Returns
 * undefined when nothing is left.
 */
export function clean(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const tidied = value
    .normalize("NFC")
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}‍︎️⃣]/gu, "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return tidied === "" ? undefined : tidied;
}

/** Cuts at a word boundary, by whole characters, and adds an ellipsis. */
export function truncate(value: string | undefined, max: number): string | undefined {
  if (!value) return value;
  const chars = Array.from(value);
  if (chars.length <= max) return value;
  const cut = chars.slice(0, max - 1).join("");
  const atSpace = cut.lastIndexOf(" ");
  return (atSpace > max * 0.6 ? cut.slice(0, atSpace) : cut).replace(/[\s,.;:–-]+$/, "") + "…";
}

function londonDate(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function addTwelveMonths(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  // 29 February becomes 28 February the next year, not 1 March.
  const lastDay = new Date(Date.UTC(y + 1, m, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${y + 1}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
