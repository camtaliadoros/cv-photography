import { Resend } from "resend";
import { firstName, formatPounds, type VoucherDetails } from "./voucher";

const FROM = () =>
  `Cam Velucci Photography <${process.env.VOUCHER_FROM_EMAIL || "hello@camvelucci.com"}>`;
const REPLY_TO = () => process.env.VOUCHER_FROM_EMAIL || "hello@camvelucci.com";
const NOTIFY = () => process.env.VOUCHER_NOTIFY_EMAIL || "hello@camvelucci.com";

function resend() {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY is not configured");
  return new Resend(key);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface VoucherEmail {
  details: VoucherDetails;
  voucherNumber: string;
  /** "December 2027" */
  validUntil: string;
  pdf: Buffer;
  filename: string;
}

/** The voucher to the buyer, with a blind copy to Cam. Throws if Resend refuses it. */
export async function sendVoucherEmail(e: VoucherEmail): Promise<void> {
  const name = firstName(e.details.buyerName);
  const { error } = await resend().emails.send({
    from: FROM(),
    to: e.details.buyerEmail,
    bcc: NOTIFY(),
    replyTo: REPLY_TO(),
    subject: "Your gift voucher from Cam Velucci Photography",
    html: voucherHtml(name, e.voucherNumber, e.validUntil),
    text: [
      name ? `Hi ${name},` : "Hi,",
      "",
      "Thank you so much for choosing a photo session as a gift. Your voucher is attached, ready to print or forward on.",
      "",
      `Voucher number: ${e.voucherNumber}`,
      `Valid until: ${e.validUntil}`,
      "",
      "When they're ready to book, they can just email me at hello@camvelucci.com with the voucher number and we'll find a date that suits.",
      "",
      "Warmly,",
      "Cam",
    ].join("\n"),
    attachments: [{ filename: e.filename, content: e.pdf, contentType: "application/pdf" }],
  });
  if (error) throw new Error(`Resend: ${JSON.stringify(error)}`);
}

/** Tells Cam a voucher was paid for but didn't go out, with what she needs to send it by hand. */
export async function sendFailureAlert(
  details: VoucherDetails,
  voucherNumber: string,
  problem: string,
) {
  const lines = [
    `Voucher ${voucherNumber} was paid for, but it couldn't be sent automatically.`,
    "",
    `Problem: ${problem}`,
    "",
    `Buyer: ${details.buyerName} <${details.buyerEmail}>`,
    `Paid: ${formatPounds(details.amountPaid)}`,
    details.to ? `To: ${details.to}` : null,
    details.from ? `From: ${details.from}` : null,
    details.message ? `Message: ${details.message}` : null,
    `Stripe session: ${details.sessionId}`,
    "",
    "The Airtable record has the details. Voucher sent is left unticked.",
  ].filter((line): line is string => line !== null);

  const { error } = await resend().emails.send({
    from: FROM(),
    to: NOTIFY(),
    subject: `Voucher ${voucherNumber} needs sending by hand`,
    text: lines.join("\n"),
  });
  if (error) throw new Error(`Resend: ${JSON.stringify(error)}`);
}

/**
 * Tells Cam a buyer paid for both Extra 5 images and Full gallery. The
 * voucher went out as normal, showing the full gallery; the extra 5 images
 * are probably due back as a refund.
 */
export async function sendBothExtrasAlert(details: VoucherDetails, voucherNumber: string) {
  const lines = [
    `Voucher ${voucherNumber} was bought with both Extra 5 images and Full gallery.`,
    "",
    "The voucher was sent as normal and shows the full gallery, which already includes every image. Check whether a refund for the extra 5 images is due.",
    "",
    `Buyer: ${details.buyerName} <${details.buyerEmail}>`,
    `Paid: ${formatPounds(details.amountPaid)}`,
    `Stripe session: ${details.sessionId}`,
  ];
  const { error } = await resend().emails.send({
    from: FROM(),
    to: NOTIFY(),
    subject: `Voucher ${voucherNumber}: both Extra 5 images and Full gallery bought`,
    text: lines.join("\n"),
  });
  if (error) throw new Error(`Resend: ${JSON.stringify(error)}`);
}

function voucherHtml(name: string, voucherNumber: string, validUntil: string): string {
  const body =
    "font-family:'Lato',Helvetica,Arial,sans-serif; font-size:16px; line-height:1.7; color:#2a3527;";
  const label =
    "font-family:'Lato',Helvetica,Arial,sans-serif; font-size:11px; font-weight:900; letter-spacing:0.18em; text-transform:uppercase; color:#865b16;";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Your gift voucher</title>
  <link href="https://fonts.googleapis.com/css2?family=Lato:wght@400;900&family=Lora&display=swap" rel="stylesheet">
</head>
<body style="margin:0; padding:0; background-color:#f0eae0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f0eae0;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
          <tr>
            <td style="padding:0 8px 28px;">
              <img src="https://camvelucci.com/logo/logo-full-forest.png" alt="Cam Velucci Photography" width="200" style="display:block; width:200px; height:auto;">
            </td>
          </tr>
          <tr>
            <td style="background-color:#f6f2ea; border:1px solid #e2d9c8; border-radius:16px; padding:36px 32px;">
              <p style="${label} margin:0 0 10px;">Gift voucher</p>
              <h1 style="margin:0 0 24px; font-family:'Lora',Georgia,serif; font-weight:400; font-size:28px; line-height:1.2; letter-spacing:-0.02em; color:#2a3527;">Your voucher is ready</h1>
              <p style="${body} margin:0 0 20px;">${name ? `Hi ${escapeHtml(name)},` : "Hi,"}</p>
              <p style="${body} margin:0 0 24px;">Thank you so much for choosing a photo session as a gift. Your voucher is attached, ready to print or forward on.</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px; border-top:1px solid #c9b98a;">
                <tr>
                  <td style="${label} padding:10px 0; border-bottom:1px solid #c9b98a; width:45%;">Voucher number</td>
                  <td style="${body} padding:10px 0; border-bottom:1px solid #c9b98a;">${escapeHtml(voucherNumber)}</td>
                </tr>
                <tr>
                  <td style="${label} padding:10px 0; border-bottom:1px solid #c9b98a;">Valid until</td>
                  <td style="${body} padding:10px 0; border-bottom:1px solid #c9b98a;">${escapeHtml(validUntil)}</td>
                </tr>
              </table>
              <p style="${body} margin:0 0 24px;">When they&rsquo;re ready to book, they can just email me at <a href="mailto:hello@camvelucci.com" style="color:#2a3527; text-decoration:underline; text-decoration-color:#c9b98a;">hello@camvelucci.com</a> with the voucher number and we&rsquo;ll find a date that suits.</p>
              <p style="${body} margin:0;">Warmly,<br>Cam</p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 8px; text-align:center; font-family:'Lato',Helvetica,Arial,sans-serif; font-size:12px; color:#4a5546;">
              Cam Velucci Photography &nbsp;&middot;&nbsp; Hertfordshire &nbsp;&middot;&nbsp; <a href="https://camvelucci.com" style="color:#4a5546;">camvelucci.com</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
