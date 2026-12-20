import { config } from "@/lib/airtable";
import { includesText, type VoucherDetails } from "./voucher";

/**
 * The Gift Vouchers table in the Photography CRM. Field names, not IDs, as
 * the rest of the site writes to Airtable; renaming one of these in Airtable
 * means renaming it here.
 */
export const F = {
  number: "Voucher no.",
  purchasedBy: "Purchased by",
  recipient: "Recipient",
  includes: "Includes",
  amountPaid: "Amount paid",
  standardValue: "Standard value",
  priceType: "Price type",
  dateIssued: "Date issued",
  validUntil: "Valid until",
  paymentReceived: "Payment received",
  voucherSent: "Voucher sent",
  status: "Status",
  notes: "Notes",
  // Added for the automation.
  seq: "Seq",
  buyerEmail: "Buyer email",
  from: "From",
  message: "Message",
  sessionId: "Stripe session ID",
  pdf: "Voucher PDF",
  source: "Source",
} as const;

const API = "https://api.airtable.com/v0";
const CONTENT_API = "https://content.airtable.com/v0";

type Fields = Record<string, unknown>;
export interface VoucherRecord {
  id: string;
  fields: Fields;
}

function cfg() {
  const c = config("AIRTABLE_GIFT_VOUCHERS_TABLE_ID");
  if (!c) throw new Error("Airtable is not configured for gift vouchers");
  return c;
}

async function call(url: string, init: RequestInit = {}): Promise<unknown> {
  const { token } = cfg();
  const res = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  if (!res.ok) {
    throw new Error(`Airtable ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

/**
 * The record already made for this checkout, if any. Throws when Airtable
 * can't be asked, so the webhook fails and Stripe retries, rather than
 * treating "couldn't check" as "not there" and making a duplicate.
 */
export async function findBySession(sessionId: string): Promise<VoucherRecord | null> {
  const { baseId, tableId } = cfg();
  const formula = `{${F.sessionId}} = "${sessionId.replace(/["\\]/g, "")}"`;
  const data = (await call(
    `${API}/${baseId}/${tableId}?maxRecords=1&filterByFormula=${encodeURIComponent(formula)}`,
  )) as { records: VoucherRecord[] };
  return data.records[0] ?? null;
}

/** Creates the record and returns it with its auto-numbered Seq. */
export async function createVoucherRecord(v: VoucherDetails): Promise<VoucherRecord> {
  const { baseId, tableId } = cfg();
  const fields: Fields = {
    [F.purchasedBy]: v.buyerName,
    [F.buyerEmail]: v.buyerEmail,
    [F.recipient]: v.to ?? "",
    [F.from]: v.from ?? "",
    [F.message]: v.message ?? "",
    [F.includes]: includesText(v),
    [F.amountPaid]: v.amountPaid,
    [F.standardValue]: v.amountPaid,
    [F.priceType]: "Standard",
    [F.dateIssued]: v.dateIssued,
    [F.validUntil]: v.validUntil,
    [F.paymentReceived]: true,
    [F.status]: "Issued",
    [F.source]: "Website",
    [F.sessionId]: v.sessionId,
  };
  return (await call(`${API}/${baseId}/${tableId}`, {
    method: "POST",
    body: JSON.stringify({ fields }),
  })) as VoucherRecord;
}

export async function updateVoucherRecord(id: string, fields: Fields): Promise<void> {
  const { baseId, tableId } = cfg();
  await call(`${API}/${baseId}/${tableId}/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ fields }),
  });
}

/** Uploads the PDF straight into the record's Voucher PDF field. */
export async function attachPdf(id: string, filename: string, pdf: Buffer): Promise<void> {
  const { baseId } = cfg();
  await call(`${CONTENT_API}/${baseId}/${id}/${encodeURIComponent(F.pdf)}/uploadAttachment`, {
    method: "POST",
    body: JSON.stringify({
      contentType: "application/pdf",
      filename,
      file: pdf.toString("base64"),
    }),
  });
}

/** Adds a line to Notes, keeping whatever is already there. */
export async function appendNote(record: VoucherRecord, note: string): Promise<void> {
  const existing = typeof record.fields[F.notes] === "string" ? record.fields[F.notes] : "";
  const stamped = `[${new Date().toISOString()}] ${note}`;
  const notes = existing ? `${existing}\n${stamped}` : stamped;
  await updateVoucherRecord(record.id, { [F.notes]: notes });
  // Keep the copy current, so a second note doesn't overwrite the first.
  record.fields[F.notes] = notes;
}
