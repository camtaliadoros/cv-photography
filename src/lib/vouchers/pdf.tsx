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
 * Cam's A6 gift voucher, rebuilt from voucher-a6-template.html. The template
 * is drawn at 559 × 397 CSS px; A6 landscape is 148 × 105 mm, which is the
 * same size at 0.75pt per px, so every measurement below is the template's
 * px value through `px()`.
 */

export interface VoucherPdfData {
  voucherNumber: string;
  /** "December 2027" */
  validUntil: string;
  /** "Sophie, from Mum and Dad", or undefined to leave the row out. */
  forRow?: string;
  /** "Full gallery", "£75 towards a session", or undefined to leave the row out. */
  includesRow?: string;
  message?: string;
}

const ASSETS = path.join(process.cwd(), "src/lib/vouchers/assets");
const asset = (file: string) => path.join(ASSETS, file);

let fontsRegistered = false;
function registerFonts() {
  if (fontsRegistered) return;
  Font.register({
    family: "Lora",
    fonts: [
      { src: asset("Lora_400Regular.ttf"), fontWeight: 400 },
      {
        src: asset("Lora_400Regular_Italic.ttf"),
        fontWeight: 400,
        fontStyle: "italic",
      },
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

/* ---------- Fitting the variable text ---------- */

/*
 * The card has a fixed height, so the optional text is measured before
 * rendering, with the same fonts, and wrapped here rather than by the
 * renderer. Widths are template px: the card's text column is 232px, and a
 * row's value 154px after its 70px label and 8px gap. A couple of px are kept
 * back so the renderer never wraps a line we measured as fitting.
 */
const TEXT_WIDTH = 232 - 2;
const MESSAGE_COMPACT_SIZE = 8.5;
const ROW_VALUE_WIDTH = 154 - 2;

type Measurer = (text: string) => number;

let measureFonts: { lato: FontkitFont; loraItalic: FontkitFont } | null = null;
function fonts() {
  measureFonts ??= {
    lato: createFont(readFileSync(asset("Lato_400Regular.ttf"))) as FontkitFont,
    loraItalic: createFont(readFileSync(asset("Lora_400Regular_Italic.ttf"))) as FontkitFont,
  };
  return measureFonts;
}

function measurer(font: FontkitFont, size: number): Measurer {
  return (text) => (font.layout(text).advanceWidth / font.unitsPerEm) * size;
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

interface Fitted {
  forLines?: string[];
  messageLines?: string[];
  compact: boolean;
}

/**
 * The design holds a one-line For row with a three-line message. Anything
 * longer sets the message a size smaller and closer, which buys back the
 * space, and caps it at the lines that still fit.
 */
export function fitText(data: VoucherPdfData): Fitted {
  const { lato, loraItalic } = fonts();
  const forMeasure = measurer(lato, 9.5);
  const forLines = data.forRow
    ? clampLines(wrapText(data.forRow, ROW_VALUE_WIDTH, forMeasure), 2, ROW_VALUE_WIDTH, forMeasure)
    : undefined;
  if (!data.message) return { forLines, compact: false };

  const quoted = `\u201C${data.message}\u201D`;
  const normal = wrapText(quoted, TEXT_WIDTH, measurer(loraItalic, 9.5));
  const forCount = forLines?.length ?? 0;
  if (forCount <= 1 && normal.length <= 3)
    return { forLines, messageLines: normal, compact: false };

  const small = measurer(loraItalic, MESSAGE_COMPACT_SIZE);
  const max = forCount === 2 ? 3 : 4;
  const messageLines = clampLines(wrapText(quoted, TEXT_WIDTH, small), max, TEXT_WIDTH, small);
  if (messageLines[messageLines.length - 1].endsWith("…")) {
    // The closing quote was cut with the rest; put it back after the ellipsis.
    messageLines[messageLines.length - 1] += "\u201D";
  }
  return { forLines, messageLines, compact: true };
}

const FOREST = "#2A3527";
const LINEN = "#F0EAE0";
const STRAW = "#C9B98A";
const HONEY = "#C48A2A";
const HONEY_INK = "#865B16";
const MUTED = "#4A5546";

/** Lato has no Turkish or Romanian letters, so those fall back to Lora. */
const SANS = ["Lato", "Lora"];

const s = StyleSheet.create({
  page: { backgroundColor: FOREST },
  frame: {
    width: "100%",
    height: "100%",
    padding: px(16),
    flexDirection: "row",
    gap: px(16),
  },
  photos: { width: px(243), flexDirection: "column", gap: px(6) },
  topRow: { flexDirection: "row", gap: px(6), height: px(182) },
  photo: { objectFit: "cover" },
  card: {
    flexGrow: 1,
    flexBasis: 0,
    backgroundColor: LINEN,
    borderWidth: px(1),
    borderColor: STRAW,
    paddingTop: px(16),
    paddingHorizontal: px(17),
    paddingBottom: px(13),
    flexDirection: "column",
    fontFamily: SANS,
    color: FOREST,
    // Never squash the card's contents to fit: the field limits keep the
    // worst case inside it, and the spacer above "To book" takes up the slack.
    overflow: "hidden",
  },
  eyebrow: {
    flexShrink: 0,
    fontWeight: 900,
    fontSize: px(7.5),
    letterSpacing: px(7.5 * 0.22),
    textTransform: "uppercase",
    color: HONEY_INK,
  },
  heading: {
    flexShrink: 0,
    marginTop: px(6),
    fontFamily: "Lora",
    fontSize: px(20),
    lineHeight: 1.15,
    letterSpacing: px(20 * -0.02),
  },
  rule: {
    flexShrink: 0,
    width: px(28),
    height: px(1),
    backgroundColor: HONEY,
    marginVertical: px(8),
  },
  points: {
    flexShrink: 0,
    flexDirection: "column",
    gap: px(2),
    fontSize: px(9.5),
    lineHeight: 1.4,
  },
  point: { flexDirection: "row", gap: px(6) },
  bullet: { marginTop: px(2.6) },
  pointText: { flexGrow: 1, flexBasis: 0 },
  rows: {
    flexShrink: 0,
    flexDirection: "column",
    gap: px(4),
    marginTop: px(8),
    fontSize: px(9.5),
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: px(8),
    borderBottomWidth: px(1),
    borderBottomColor: STRAW,
    paddingBottom: px(3),
  },
  rowLabel: {
    width: px(70),
    fontWeight: 900,
    fontSize: px(7.5),
    letterSpacing: px(7.5 * 0.18),
    textTransform: "uppercase",
    // Nudged down so the smaller caps share a baseline with the value.
    paddingTop: px(1.6),
    flexShrink: 0,
  },
  rowValue: { flexGrow: 1, flexBasis: 0 },
  message: {
    flexShrink: 0,
    marginTop: px(7),
    fontFamily: "Lora",
    fontStyle: "italic",
    fontSize: px(9.5),
    lineHeight: 1.45,
  },
  messageCompact: {
    marginTop: px(4),
    fontSize: px(MESSAGE_COMPACT_SIZE),
    lineHeight: 1.35,
  },
  spacer: { flexGrow: 1 },
  bookLabel: {
    flexShrink: 0,
    marginTop: px(6),
    fontWeight: 900,
    fontSize: px(7),
    letterSpacing: px(7 * 0.2),
    textTransform: "uppercase",
    color: HONEY_INK,
  },
  contact: {
    flexShrink: 0,
    marginTop: px(3),
    fontSize: px(9.5),
    lineHeight: 1.5,
  },
  small: {
    flexShrink: 0,
    marginTop: px(4),
    fontSize: px(8),
    lineHeight: 1.4,
    color: MUTED,
  },
  logo: { flexShrink: 0, width: px(90), marginTop: px(4) },
});

const POINTS = [
  "At home or somewhere you love",
  "A private online gallery to choose from",
  // The no-break space keeps "option to" together, wrapping as the template does.
  "Five of your favourites hand-edited, with the option\u00A0to add more if you fall in love with others",
];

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
  return `M${point(0.6, -0.35)} L${point(5, -1.05)} L${point(5, 1.05)} L${point(0.6, 0.35)} Z`;
}).join(" ");

function Bullet() {
  const size = px(7);
  return (
    <Svg width={size} height={size} viewBox="0 0 10 10" style={s.bullet}>
      <Circle cx={5} cy={5} r={1.1} fill={HONEY} />
      <Path d={BULLET_PATH} fill={HONEY} />
    </Svg>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.row} wrap={false}>
      <Text style={s.rowLabel}>{label}</Text>
      <Text style={s.rowValue}>{value}</Text>
    </View>
  );
}

export function VoucherDocument({ data }: { data: VoucherPdfData }) {
  const fitted = fitText(data);
  return (
    <Document
      title={`Gift voucher ${data.voucherNumber}`}
      author="Cam Velucci Photography"
      creator="camvelucci.com"
    >
      <Page size="A6" orientation="landscape" style={s.page} wrap={false}>
        <View style={s.frame}>
          <View style={s.photos}>
            <View style={s.topRow}>
              {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf images take no alt */}
              <Image
                src={asset("photo-dad-and-daughter.jpg")}
                style={[s.photo, { width: px(118) }]}
              />
              {/* eslint-disable-next-line jsx-a11y/alt-text */}
              <Image src={asset("photo-woodland-walk.jpg")} style={[s.photo, { width: px(119) }]} />
            </View>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <Image src={asset("photo-baby-and-sister.jpg")} style={[s.photo, { flexGrow: 1 }]} />
          </View>

          <View style={s.card}>
            <Text style={s.eyebrow}>Gift voucher</Text>
            <Text style={s.heading}>A family photo session</Text>
            <View style={s.rule} />
            <View style={s.points}>
              {POINTS.map((point) => (
                <View key={point} style={s.point}>
                  <Bullet />
                  <Text style={s.pointText}>{point}</Text>
                </View>
              ))}
            </View>

            <View style={s.rows}>
              {fitted.forLines && <Row label="For" value={fitted.forLines.join("\n")} />}
              <Row label="Voucher no." value={data.voucherNumber} />
              {data.includesRow && <Row label="Includes" value={data.includesRow} />}
              <Row label="Valid until" value={data.validUntil} />
            </View>

            {fitted.messageLines && (
              <Text style={fitted.compact ? [s.message, s.messageCompact] : s.message}>
                {fitted.messageLines.join("\n")}
              </Text>
            )}

            <View style={s.spacer} />
            <Text style={s.bookLabel}>To book</Text>
            <Text style={s.contact}>
              {"hello@camvelucci.com\ncamvelucci.com · @camvelucciphotography"}
            </Text>
            <Text style={s.small}>
              Free travel within Hertfordshire and London. Please quote the voucher number when
              booking. Not exchangeable for cash.
            </Text>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <Image src={asset("logo.png")} style={s.logo} />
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
