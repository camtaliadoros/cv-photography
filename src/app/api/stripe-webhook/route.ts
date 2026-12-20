import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import {
  F,
  appendNote,
  attachPdf,
  createVoucherRecord,
  findBySession,
  updateVoucherRecord,
} from "@/lib/vouchers/airtable";
import { sendBothExtrasAlert, sendFailureAlert, sendVoucherEmail } from "@/lib/vouchers/email";
import { renderVoucherPdf } from "@/lib/vouchers/pdf";
import {
  buildVoucherDetails,
  formatPounds,
  hasBothExtras,
  monthYear,
  voucherFileName,
  voucherImagesLine,
  voucherKind,
  voucherNumber,
} from "@/lib/vouchers/voucher";

/**
 * Turns a paid gift voucher checkout into a voucher: an Airtable record with
 * the next GV- number, a PDF, an email to the buyer (BCC Cam), and the PDF
 * attached back to the record.
 *
 * Until the record exists, any failure returns 500 so Stripe retries. Once it
 * exists, failures return 200 (a retry would only find the record and stop)
 * and Cam gets an email to send that voucher by hand.
 */

const HANDLED = new Set(["checkout.session.completed", "checkout.session.async_payment_succeeded"]);

export async function POST(req: NextRequest) {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secretKey || !webhookSecret) {
    console.error("Stripe webhook: STRIPE_SECRET_KEY or STRIPE_WEBHOOK_SECRET not configured");
    return NextResponse.json({ error: "Not configured" }, { status: 500 });
  }
  // The fetch client suits serverless functions better than Node's http one.
  const stripe = new Stripe(secretKey, { httpClient: Stripe.createFetchHttpClient() });

  // The signature is over the exact bytes Stripe sent, so read the raw body.
  const payload = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      payload,
      req.headers.get("stripe-signature") ?? "",
      webhookSecret,
    );
  } catch (err) {
    console.warn("Stripe webhook: bad signature", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  if (!HANDLED.has(event.type)) return ok("ignored: event type");
  const session = event.data.object as Stripe.Checkout.Session;

  // Cam's other Stripe payments (friends prices, invoices) come through here too.
  const kind = voucherKind(session, {
    fullSession: process.env.STRIPE_VOUCHER_LINK_SESSION,
    anyAmount: process.env.STRIPE_VOUCHER_LINK_ANY_AMOUNT,
  });
  if (!kind) return ok("ignored: not a voucher link");

  // A delayed payment method sends async_payment_succeeded once it clears.
  if (session.payment_status !== "paid") return ok("waiting for payment");

  let record;
  let details;
  try {
    if (await findBySession(session.id)) return ok("already issued");

    const lineItems =
      kind === "fullSession"
        ? (
            await stripe.checkout.sessions.listLineItems(session.id, {
              limit: 20,
            })
          ).data
        : [];
    details = buildVoucherDetails(session, kind, lineItems);
    record = await createVoucherRecord(details);
  } catch (err) {
    console.error("Stripe webhook: couldn't record voucher, Stripe will retry:", err);
    return NextResponse.json({ error: "Couldn't record voucher" }, { status: 500 });
  }

  const seq = record.fields[F.seq];
  const number = typeof seq === "number" ? voucherNumber(seq) : `(record ${record.id})`;
  const validUntil = monthYear(details.validUntil);
  const filename = voucherFileName(number);
  let step = "numbering the voucher";

  try {
    if (typeof seq !== "number") throw new Error(`the record has no ${F.seq} number`);
    await updateVoucherRecord(record.id, { [F.number]: number });

    if (hasBothExtras(details)) {
      // Checkout shouldn't allow this; the voucher shows the full gallery.
      await appendNote(
        record,
        "Bought both Extra 5 images and Full gallery. The voucher shows the full gallery: check whether a refund is due.",
      ).catch((e) => console.error("Stripe webhook: couldn't write the both-extras note:", e));
      await sendBothExtrasAlert(details, number).catch((e) =>
        console.error("Stripe webhook: couldn't send the both-extras alert:", e),
      );
    }

    step = "making the PDF";
    const pdf = await renderVoucherPdf({
      voucherNumber: number,
      validUntil,
      to: details.to,
      from: details.from,
      message: details.message,
      gift:
        details.kind === "anyAmount"
          ? { kind: "anyAmount", amount: formatPounds(details.amountPaid) }
          : { kind: "session", imagesLine: voucherImagesLine(details) },
    });

    step = "emailing the buyer";
    await sendVoucherEmail({
      details,
      voucherNumber: number,
      validUntil,
      pdf,
      filename,
    });
    await updateVoucherRecord(record.id, { [F.voucherSent]: true });

    // The buyer has it and Cam has the BCC, so a failed upload only needs a note.
    step = "attaching the PDF to Airtable";
    await attachPdf(record.id, filename, pdf).catch(async (err) => {
      console.error("Stripe webhook: PDF attach failed:", err);
      await appendNote(record, `Voucher sent, but the PDF couldn't be attached: ${message(err)}`);
    });

    return ok(`issued ${number}`);
  } catch (err) {
    console.error(`Stripe webhook: voucher ${number} failed while ${step}:`, err);
    const problem = `Failed while ${step}: ${message(err)}`;
    await appendNote(record, problem).catch((e) =>
      console.error("Stripe webhook: couldn't write the note:", e),
    );
    await sendFailureAlert(details, number, problem).catch((e) =>
      console.error("Stripe webhook: couldn't send the alert to Cam:", e),
    );
    return ok(`recorded ${number}, needs sending by hand`);
  }
}

function ok(result: string) {
  return NextResponse.json({ received: true, result });
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
