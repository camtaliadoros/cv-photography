import path from "node:path";
import { readFileSync } from "node:fs";
import { create as createFont, type Font as FontkitFont } from "fontkit";
import {
  Circle,
  Document,
  Font,
  Image,
  Page,
  Path,
  StyleSheet,
  Svg,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";

/**
 * Cam's A6 gift voucher, rebuilt from voucher-design-v2: one template for a
 * full session and one for any amount, which differ only in the photo and the
 * "Your gift" section. The templates are drawn at 559 × 397 CSS px; A6
 * landscape is 148 × 105 mm, which is the same size at 0.75pt per px, so every
 * measurement below is the template's px value through `px()`.
 */

export interface VoucherPdfData {
  voucherNumber: string;
  /** "December 2027" */
  validUntil: string;
  /**
   * Who it's for. Empty reads "A gift for you", unless From and Message are
   * empty too: then the whole personal section is left out.
   */
  to?: string;
  /** Leaves the "With love from" line out when empty. */
  from?: string;
  /** Leaves the message out when empty. */
  message?: string;
  gift:
    | { kind: "session"; /** The second bullet. */ imagesLine: string }
    | { kind: "anyAmount"; /** "£100" */ amount: string };
}

const ASSETS = path.join(process.cwd(), "src/lib/vouchers/assets");
const asset = (file: string) => path.join(ASSETS, file);

const PHOTO = {
  session: asset("photo-dad-and-daughter.jpg"),
  anyAmount: asset("photo-woodland-walk.jpg"),
};

let fontsRegistered = false;
function registerFonts() {
  if (fontsRegistered) return;
  Font.register({
    family: "Lora",
    fonts: [
      { src: asset("Lora_400Regular.ttf"), fontWeight: 400 },
      { src: asset("Lora_400Regular_Italic.ttf"), fontWeight: 400, fontStyle: "italic" },
    ],
  });
  Font.register({
    family: "Lato",
    fonts: [
      { src: asset("Lato_400Regular.ttf"), fontWeight: 400 },
      { src: asset("Lato_900Black.ttf"), fontWeight: 900 },
    ],
  });
  // Names should never be split with a hyphen.
  Font.registerHyphenationCallback((word) => [word]);
  fontsRegistered = true;
}

const px = (n: number) => n * 0.75;

/* ---------- Fitting the personal text ---------- */

/*
 * The card has a fixed height, so the personal text is measured with the same
 * fonts before rendering and wrapped here rather than by the renderer. Widths
 * are template px: the card's text column is 230px (268px card, less its
 * border and padding). A couple of px are kept back so the renderer never
 * wraps a line we measured as fitting.
 */
const TEXT_WIDTH = 230 - 2;

/** Room the personal section has between "A gift for" and the rule, in template px. */
const PERSONAL_BUDGET = 150;

const HEADING = { size: 19, small: 16, lineHeight: 1.2, tracking: -0.02 };
const MESSAGE = { size: 9.5, lineHeight: 1.5, compactSize: 8.5, compactLineHeight: 1.4 };
const FROM = { size: 9, lineHeight: 1.3 };

type Measurer = (text: string) => number;

let measureFonts: { lato: FontkitFont; lora: FontkitFont; loraItalic: FontkitFont } | null = null;
function fonts() {
  measureFonts ??= {
    lato: createFont(readFileSync(asset("Lato_400Regular.ttf"))) as FontkitFont,
    lora: createFont(readFileSync(asset("Lora_400Regular.ttf"))) as FontkitFont,
    loraItalic: createFont(readFileSync(asset("Lora_400Regular_Italic.ttf"))) as FontkitFont,
  };
  return measureFonts;
}

function measurer(font: FontkitFont, size: number, tracking = 0): Measurer {
  return (text) =>
    (font.layout(text).advanceWidth / font.unitsPerEm) * size +
    Array.from(text).length * tracking * size;
}

/** Greedy word wrap, the way the renderer does it. A word too long for a line is split. */
export function wrapText(text: string, width: number, measure: Measurer): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const candidate = line ? `${line} ${word}` : word;
    if (measure(candidate) <= width) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = word;
    while (measure(line) > width) {
      const chars = Array.from(line);
      let n = chars.length - 1;
      while (n > 1 && measure(chars.slice(0, n).join("")) > width) n--;
      lines.push(chars.slice(0, n).join(""));
      line = chars.slice(n).join("");
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Keeps at most `max` lines, ending the last with an ellipsis that fits. */
function clampLines(lines: string[], max: number, width: number, measure: Measurer): string[] {
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  let last = kept[max - 1];
  while (last && measure(`${last}…`) > width) last = last.replace(/\s*\S+$/, "");
  kept[max - 1] = `${last.replace(/[\s,.;:–-]+$/, "")}…`;
  return kept;
}

/** A bullet's text column: the text width less the ✱ (7.5px) and its 7px gap. */
const POINT_WIDTH = TEXT_WIDTH - 7.5 - 7;

/** Wraps a bullet, so a line that only just fits isn't squeezed by the renderer. */
export function fitPoint(text: string): string {
  return wrapText(text, POINT_WIDTH, measurer(fonts().lato, 9)).join("\n");
}

export interface Fitted {
  heading: { lines: string[]; size: number };
  message?: { lines: string[]; compact: boolean };
  fromLines?: string[];
}

/**
 * The template's sizes hold a two-line name, a three or four-line message and
 * a one-line sign-off, which covers nearly every voucher. Past that the name
 * steps down a size and the message sets smaller and closer, and only then is
 * anything cut short.
 */
export function fitText(data: Pick<VoucherPdfData, "to" | "from" | "message">): Fitted {
  const { lato, lora, loraItalic } = fonts();

  const name = data.to || "you";
  let headingSize = HEADING.size;
  let headingMeasure = measurer(lora, headingSize, HEADING.tracking);
  let headingLines = wrapText(name, TEXT_WIDTH, headingMeasure);
  if (headingLines.length > 2) {
    headingSize = HEADING.small;
    headingMeasure = measurer(lora, headingSize, HEADING.tracking);
    headingLines = clampLines(
      wrapText(name, TEXT_WIDTH, headingMeasure),
      2,
      TEXT_WIDTH,
      headingMeasure,
    );
  }

  const fromMeasure = measurer(lato, FROM.size);
  const fromLines = data.from
    ? clampLines(
        wrapText(`With love from ${data.from}`, TEXT_WIDTH, fromMeasure),
        2,
        TEXT_WIDTH,
        fromMeasure,
      )
    : undefined;

  const heading = { lines: headingLines, size: headingSize };
  if (!data.message) return { heading, fromLines };

  // What's left for the message once the name and sign-off are placed.
  const used =
    5 +
    headingLines.length * headingSize * HEADING.lineHeight +
    (fromLines ? 6 + fromLines.length * FROM.size * FROM.lineHeight : 0);
  const room = PERSONAL_BUDGET - used - 9;

  const quoted = `“${data.message}”`;
  const normal = wrapText(quoted, TEXT_WIDTH, measurer(loraItalic, MESSAGE.size));
  if (normal.length * MESSAGE.size * MESSAGE.lineHeight <= room) {
    return { heading, fromLines, message: { lines: normal, compact: false } };
  }

  const small = measurer(loraItalic, MESSAGE.compactSize);
  const max = Math.max(1, Math.floor(room / (MESSAGE.compactSize * MESSAGE.compactLineHeight)));
  const lines = clampLines(wrapText(quoted, TEXT_WIDTH, small), max, TEXT_WIDTH, small);
  if (lines[lines.length - 1].endsWith("…")) {
    // The closing quote was cut with the rest; put it back after the ellipsis.
    lines[lines.length - 1] += "”";
  }
  return { heading, fromLines, message: { lines, compact: true } };
}

/* ---------- The design ---------- */

const FOREST = "#2A3527";
const LINEN = "#F0EAE0";
const STRAW = "#C9B98A";
const HONEY = "#C48A2A";
const HONEY_INK = "#865B16";
const MUTED = "#4A5546";

/** Lato has no Turkish or Romanian letters, so those fall back to Lora. */
const SANS = ["Lato", "Lora"];

const eyebrow = {
  fontWeight: 900,
  fontSize: px(7),
  lineHeight: 1.2,
  letterSpacing: px(7 * 0.2),
  textTransform: "uppercase",
  color: HONEY_INK,
} as const;

const s = StyleSheet.create({
  page: { backgroundColor: FOREST },
  frame: {
    width: "100%",
    height: "100%",
    padding: px(16),
    flexDirection: "row",
    gap: px(16),
  },
  photo: { width: px(243), height: px(365), objectFit: "fill", flexShrink: 0 },
  card: {
    flexGrow: 1,
    flexBasis: 0,
    backgroundColor: LINEN,
    borderWidth: px(1),
    borderColor: STRAW,
    paddingTop: px(18),
    paddingHorizontal: px(18),
    paddingBottom: px(12),
    flexDirection: "column",
    fontFamily: SANS,
    color: FOREST,
    overflow: "hidden",
  },
  // Every block keeps its size: fitText keeps the personal text inside its
  // budget, and the spacer above the footer takes up the slack.
  eyebrow: { ...eyebrow, flexShrink: 0 },
  heading: {
    flexShrink: 0,
    marginTop: px(5),
    fontFamily: "Lora",
    lineHeight: HEADING.lineHeight,
  },
  message: {
    flexShrink: 0,
    marginTop: px(9),
    fontFamily: "Lora",
    fontStyle: "italic",
    fontSize: px(MESSAGE.size),
    lineHeight: MESSAGE.lineHeight,
  },
  messageCompact: {
    fontSize: px(MESSAGE.compactSize),
    lineHeight: MESSAGE.compactLineHeight,
  },
  from: {
    flexShrink: 0,
    marginTop: px(6),
    fontSize: px(FROM.size),
    lineHeight: FROM.lineHeight,
    color: HONEY_INK,
  },
  divider: {
    flexShrink: 0,
    height: px(1),
    backgroundColor: STRAW,
    marginTop: px(12),
    marginBottom: px(10),
  },
  giftHeading: {
    flexShrink: 0,
    marginTop: px(4),
    fontFamily: "Lora",
    fontSize: px(13.5),
    lineHeight: 1.25,
  },
  points: {
    flexShrink: 0,
    flexDirection: "column",
    gap: px(3),
    marginTop: px(6),
    fontSize: px(9),
    lineHeight: 1.45,
  },
  point: { flexDirection: "row", gap: px(7) },
  bullet: { marginTop: px(3) },
  pointText: { flexGrow: 1, flexBasis: 0 },
  amount: {
    flexShrink: 0,
    marginTop: px(4),
    fontFamily: "Lora",
    fontSize: px(26),
    lineHeight: 1.1,
    letterSpacing: px(26 * -0.02),
  },
  amountText: {
    flexShrink: 0,
    marginTop: px(5),
    fontSize: px(9),
    lineHeight: 1.5,
  },
  spacer: { flexGrow: 1 },
  facts: {
    flexShrink: 0,
    flexDirection: "row",
    gap: px(12),
    borderTopWidth: px(1),
    borderTopColor: STRAW,
    paddingTop: px(7),
    fontSize: px(8.5),
    lineHeight: 1.35,
  },
  fact: { flexGrow: 0, flexShrink: 0 },
  factWide: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  factLabel: { ...eyebrow, fontSize: px(6.5), letterSpacing: px(6.5 * 0.2) },
  factValue: { marginTop: px(2) },
  bottom: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: px(10),
    marginTop: px(7),
  },
  small: { width: px(150), fontSize: px(7), lineHeight: 1.4, color: MUTED },
  logo: { width: px(78) },
});

/**
 * The ✱ marker, drawn because neither font has the glyph: eight spokes that
 * widen towards their tips, on a 10-unit grid scaled to the text.
 */
const BULLET_PATH = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4 - Math.PI / 2;
  const point = (r: number, w: number) => {
    const x = 5 + r * Math.cos(a) - w * Math.sin(a);
    const y = 5 + r * Math.sin(a) + w * Math.cos(a);
    return `${x.toFixed(3)} ${y.toFixed(3)}`;
  };
  return `M${point(0.5, -0.5)} L${point(5, -1.4)} L${point(5, 1.4)} L${point(0.5, 0.5)} Z`;
}).join(" ");

function Bullet() {
  const size = px(7.5);
  return (
    <Svg width={size} height={size} viewBox="0 0 10 10" style={s.bullet}>
      <Circle cx={5} cy={5} r={1.5} fill={HONEY} />
      <Path d={BULLET_PATH} fill={HONEY} />
    </Svg>
  );
}

function Fact({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <View style={wide ? s.factWide : s.fact}>
      <Text style={s.factLabel}>{label}</Text>
      <Text style={s.factValue}>{value}</Text>
    </View>
  );
}

const SESSION_FIRST_POINT = "Up to two hours, at home or somewhere you love";
const ANY_AMOUNT_TEXT =
  "To put towards a family photo session, extra images or prints with Cam Velucci Photography.";
// One sentence a line, as the template sets it.
const SMALL_PRINT = [
  "Quote your voucher number when booking.",
  "Free travel within Hertfordshire and London.",
  "Not exchangeable for cash.",
].join("\n");

export function VoucherDocument({ data }: { data: VoucherPdfData }) {
  const fitted = fitText(data);
  const { gift } = data;
  const personal = [data.to, data.from, data.message].some((v) => v?.trim());
  return (
    <Document
      title={`Gift voucher ${data.voucherNumber}`}
      author="Cam Velucci Photography"
      creator="camvelucci.com"
    >
      <Page size="A6" orientation="landscape" style={s.page} wrap={false}>
        <View style={s.frame}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf images take no alt */}
          <Image src={PHOTO[gift.kind]} style={s.photo} />

          <View style={s.card}>
            {personal && (
              <>
                <Text style={s.eyebrow}>A gift for</Text>
                <Text
                  style={[
                    s.heading,
                    {
                      fontSize: px(fitted.heading.size),
                      letterSpacing: px(fitted.heading.size * HEADING.tracking),
                    },
                  ]}
                >
                  {fitted.heading.lines.join("\n")}
                </Text>
                {fitted.message && (
                  <Text style={fitted.message.compact ? [s.message, s.messageCompact] : s.message}>
                    {fitted.message.lines.join("\n")}
                  </Text>
                )}
                {fitted.fromLines && <Text style={s.from}>{fitted.fromLines.join("\n")}</Text>}

                <View style={s.divider} />
              </>
            )}
            <Text style={s.eyebrow}>Your gift</Text>
            {gift.kind === "session" ? (
              <>
                <Text style={s.giftHeading}>A family photo session</Text>
                <View style={s.points}>
                  {[SESSION_FIRST_POINT, gift.imagesLine].map((point) => (
                    <View key={point} style={s.point} wrap={false}>
                      <Bullet />
                      <Text style={s.pointText}>{fitPoint(point)}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : (
              <>
                <Text style={s.amount}>{gift.amount}</Text>
                <Text style={s.amountText}>{ANY_AMOUNT_TEXT}</Text>
              </>
            )}

            <View style={s.spacer} />
            <View style={s.facts}>
              <Fact label="Voucher no." value={data.voucherNumber} />
              <Fact label="Valid until" value={data.validUntil} />
              <Fact label="To book" value="hello@camvelucci.com" wide />
            </View>
            <View style={s.bottom}>
              <Text style={s.small}>{SMALL_PRINT}</Text>
              {/* eslint-disable-next-line jsx-a11y/alt-text */}
              <Image src={asset("logo.png")} style={s.logo} />
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
}

export async function renderVoucherPdf(data: VoucherPdfData): Promise<Buffer> {
  registerFonts();
  return renderToBuffer(<VoucherDocument data={data} />);
}
