import "server-only";
import "regenerator-runtime/runtime.js";

import fs from "node:fs";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import {
  PDFDocument,
  PDFFont,
  PDFPage,
  clip,
  degrees,
  endPath,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
} from "pdf-lib";
import QRCode from "qrcode";
import type { CertSnapshot } from "@/lib/types/database";
import { getPublicSiteUrl } from "@/lib/certificates/constants";

const A4_LANDSCAPE_WIDTH = 841.89;
const A4_LANDSCAPE_HEIGHT = 595.28;

const ASSETS_DIR = path.join(process.cwd(), "assets");
const FONTS_DIR = path.join(ASSETS_DIR, "fonts");
const TEMPLATE_PATH = path.join(ASSETS_DIR, "templates", "pahal-cert-template.pdf");

const DEVANAGARI_REGEX = /[\u0900-\u097F]/;

type EmbeddedFontBundle = {
  sansRegular: PDFFont;
  sansBold: PDFFont;
  serifBold: PDFFont;
  devanagariRegular: PDFFont | null;
  devanagariBold: PDFFont | null;
};

let cachedFontBytes: {
  sansRegular: Uint8Array;
  sansBold: Uint8Array;
  serifBold: Uint8Array;
  devanagariRegular: Uint8Array;
  devanagariBold: Uint8Array;
} | null = null;

function loadBundledFonts() {
  if (cachedFontBytes) return cachedFontBytes;
  cachedFontBytes = {
    sansRegular: fs.readFileSync(path.join(FONTS_DIR, "NotoSans-Regular.ttf")),
    sansBold: fs.readFileSync(path.join(FONTS_DIR, "NotoSans-Bold.ttf")),
    serifBold: fs.readFileSync(path.join(FONTS_DIR, "NotoSerif-Bold.ttf")),
    devanagariRegular: fs.readFileSync(
      path.join(FONTS_DIR, "NotoSansDevanagari-Regular.ttf")
    ),
    devanagariBold: fs.readFileSync(
      path.join(FONTS_DIR, "NotoSansDevanagari-Bold.ttf")
    ),
  };
  return cachedFontBytes;
}

/**
 * Splits mixed Unicode strings into Latin/punctuation runs and Devanagari runs
 * so both scripts embed cleanly using bundled Unicode TTFs.
 */
function splitScriptRuns(
  text: string
): Array<{ text: string; isDevanagari: boolean }> {
  const runs: Array<{ text: string; isDevanagari: boolean }> = [];
  let current = "";
  let currentDev: boolean | null = null;

  for (const ch of text) {
    const isDev = DEVANAGARI_REGEX.test(ch);
    const effectiveDev: boolean =
      ch === " " && currentDev !== null ? currentDev : isDev;
    if (currentDev === null || effectiveDev === currentDev) {
      current += ch;
      currentDev = effectiveDev;
    } else {
      runs.push({ text: current, isDevanagari: currentDev });
      current = ch;
      currentDev = isDev;
    }
  }
  if (current) {
    runs.push({ text: current, isDevanagari: Boolean(currentDev) });
  }
  return runs;
}

function measureMixedWidth(
  text: string,
  size: number,
  latinFont: PDFFont,
  devFont: PDFFont | null
): number {
  return splitScriptRuns(text).reduce((sum, run) => {
    const font = run.isDevanagari && devFont ? devFont : latinFont;
    return sum + font.widthOfTextAtSize(run.text, size);
  }, 0);
}

function drawMixedCenteredText(
  page: PDFPage,
  text: string,
  options: {
    centerX: number;
    y: number;
    maxWidth: number;
    initialSize: number;
    minSize?: number;
    color: ReturnType<typeof rgb>;
    latinFont: PDFFont;
    devFont: PDFFont | null;
  }
) {
  let fontSize = options.initialSize;
  const minSize = options.minSize ?? 10;
  let totalWidth = measureMixedWidth(
    text,
    fontSize,
    options.latinFont,
    options.devFont
  );

  while (totalWidth > options.maxWidth && fontSize > minSize) {
    fontSize -= 0.75;
    totalWidth = measureMixedWidth(
      text,
      fontSize,
      options.latinFont,
      options.devFont
    );
  }

  if (totalWidth > options.maxWidth && text.includes(" ")) {
    const words = text.split(/\s+/);
    const mid = Math.ceil(words.length / 2);
    const lines = [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
    lines.forEach((line, idx) => {
      const w = measureMixedWidth(
        line,
        fontSize,
        options.latinFont,
        options.devFont
      );
      let cursorX = options.centerX - w / 2;
      const lineY = options.y + (idx === 0 ? fontSize * 0.55 : -fontSize * 0.65);
      for (const run of splitScriptRuns(line)) {
        const font =
          run.isDevanagari && options.devFont ? options.devFont : options.latinFont;
        page.drawText(run.text, {
          x: cursorX,
          y: lineY,
          size: fontSize,
          font,
          color: options.color,
        });
        cursorX += font.widthOfTextAtSize(run.text, fontSize);
      }
    });
    return;
  }

  let cursorX = options.centerX - totalWidth / 2;
  for (const run of splitScriptRuns(text)) {
    const font =
      run.isDevanagari && options.devFont ? options.devFont : options.latinFont;
    page.drawText(run.text, {
      x: cursorX,
      y: options.y,
      size: fontSize,
      font,
      color: options.color,
    });
    cursorX += font.widthOfTextAtSize(run.text, fontSize);
  }
}

function drawBuiltInBackground(page: PDFPage, fonts: EmbeddedFontBundle) {
  const maroon = rgb(0.533, 0.055, 0.31);
  const rose = rgb(1.0, 0.553, 0.631);
  const blush = rgb(1.0, 0.941, 0.961);
  const charcoal = rgb(0.2, 0.16, 0.19);
  const muted = rgb(0.45, 0.33, 0.39);

  page.drawRectangle({
    x: 0,
    y: 0,
    width: A4_LANDSCAPE_WIDTH,
    height: A4_LANDSCAPE_HEIGHT,
    color: blush,
  });

  page.drawRectangle({
    x: 24,
    y: 24,
    width: A4_LANDSCAPE_WIDTH - 48,
    height: A4_LANDSCAPE_HEIGHT - 48,
    color: rgb(1, 1, 1),
    borderColor: maroon,
    borderWidth: 2.5,
  });

  page.drawRectangle({
    x: 34,
    y: 34,
    width: A4_LANDSCAPE_WIDTH - 68,
    height: A4_LANDSCAPE_HEIGHT - 68,
    borderColor: rose,
    borderWidth: 1.2,
  });

  page.drawRectangle({
    x: 34,
    y: A4_LANDSCAPE_HEIGHT - 44,
    width: A4_LANDSCAPE_WIDTH - 68,
    height: 10,
    color: maroon,
  });

  const centerX = A4_LANDSCAPE_WIDTH / 2;

  drawMixedCenteredText(page, "PAHAL — EK NANHA KADAM", {
    centerX,
    y: 504,
    maxWidth: 680,
    initialSize: 15,
    color: maroon,
    latinFont: fonts.sansBold,
    devFont: fonts.devanagariBold,
  });

  drawMixedCenteredText(
    page,
    "QUANTUM UNIVERSITY • STUDENT SOCIAL RESPONSIBILITY CLUB",
    {
      centerX,
      y: 485,
      maxWidth: 680,
      initialSize: 9.5,
      color: muted,
      latinFont: fonts.sansRegular,
      devFont: fonts.devanagariRegular,
    }
  );

  drawMixedCenteredText(page, "Certificate of Appreciation", {
    centerX,
    y: 432,
    maxWidth: 680,
    initialSize: 34,
    color: maroon,
    latinFont: fonts.serifBold,
    devFont: fonts.devanagariBold,
  });

  page.drawLine({
    start: { x: centerX - 110, y: 416 },
    end: { x: centerX + 110, y: 416 },
    thickness: 1.5,
    color: rose,
  });

  drawMixedCenteredText(page, "THIS CERTIFICATE IS PROUDLY PRESENTED TO", {
    centerX,
    y: 386,
    maxWidth: 680,
    initialSize: 10.5,
    color: charcoal,
    latinFont: fonts.sansRegular,
    devFont: fonts.devanagariRegular,
  });
}

function drawStudentWatermark(
  page: PDFPage,
  fonts: EmbeddedFontBundle,
  snapshot: CertSnapshot,
  pageWidth: number,
  pageHeight: number
) {
  const cleanName = snapshot.full_name.trim().toUpperCase();
  if (!cleanName) return;

  const watermarkText = snapshot.qid
    ? `${cleanName}  •  ${snapshot.qid.trim()}`
    : cleanName;

  const runs = splitScriptRuns(watermarkText);
  let fontSize = 13.5;
  let textWidth = measureMixedWidth(
    watermarkText,
    fontSize,
    fonts.sansBold,
    fonts.devanagariBold
  );
  if (textWidth > 260) {
    fontSize = 11.5;
    textWidth = measureMixedWidth(
      watermarkText,
      fontSize,
      fonts.sansBold,
      fonts.devanagariBold
    );
  }

  const angleDeg = 28;
  const angleRad = (angleDeg * Math.PI) / 180;
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const watermarkColor = rgb(0.533, 0.055, 0.31);

  const stepU = Math.max(textWidth + 68, 220);
  const stepV = 74;
  const centerX = pageWidth / 2;
  const centerY = pageHeight / 2;
  const halfSpan = Math.hypot(pageWidth, pageHeight) / 2 + stepU;

  // Clip tiled watermark strictly inside the inner rose border frame
  page.pushOperators(
    pushGraphicsState(),
    rectangle(36, 36, pageWidth - 72, pageHeight - 82),
    clip(),
    endPath()
  );

  let rowIdx = 0;
  for (let v = -halfSpan; v <= halfSpan; v += stepV) {
    const staggerU = rowIdx % 2 === 0 ? 0 : stepU * 0.5;
    for (let u = -halfSpan + staggerU; u <= halfSpan; u += stepU) {
      let cursorX = centerX + u * cosA - v * sinA;
      let cursorY = centerY + u * sinA + v * cosA;
      for (const run of runs) {
        const font =
          run.isDevanagari && fonts.devanagariBold
            ? fonts.devanagariBold
            : fonts.sansBold;
        page.drawText(run.text, {
          x: cursorX,
          y: cursorY,
          size: fontSize,
          font,
          color: watermarkColor,
          opacity: 0.06,
          rotate: degrees(angleDeg),
        });
        const w = font.widthOfTextAtSize(run.text, fontSize);
        cursorX += w * cosA;
        cursorY += w * sinA;
      }
    }
    rowIdx += 1;
  }

  page.pushOperators(popGraphicsState());
}

function getVersionedTemplatePath(version: string): string {
  if (version && version !== "v1") {
    const versioned = path.join(
      ASSETS_DIR,
      "templates",
      `pahal-cert-template-${version}.pdf`
    );
    if (fs.existsSync(versioned)) return versioned;
  }
  return TEMPLATE_PATH;
}

/**
 * Renders a certificate PDF strictly from `cert_snapshot` and `code`.
 * Ensures regeneration after Drive loss matches the original immutable data.
 */
export async function generateCertificatePdf(options: {
  code: string;
  snapshot: CertSnapshot;
  siteUrl?: string;
}): Promise<Buffer> {
  const { code, snapshot } = options;
  const baseUrl = getPublicSiteUrl(options.siteUrl);
  const verifyUrl = `${baseUrl}/verify/${encodeURIComponent(code)}`;

  const templateFile = getVersionedTemplatePath(snapshot.template_version);
  let pdfDoc: PDFDocument;
  let hasExternalTemplate = false;

  if (fs.existsSync(templateFile)) {
    const templateBytes = fs.readFileSync(templateFile);
    pdfDoc = await PDFDocument.load(templateBytes);
    hasExternalTemplate = true;
  } else {
    pdfDoc = await PDFDocument.create();
    pdfDoc.addPage([A4_LANDSCAPE_WIDTH, A4_LANDSCAPE_HEIGHT]);
  }

  pdfDoc.registerFontkit(fontkit);
  const rawFonts = loadBundledFonts();
  const combinedText = `${snapshot.full_name} ${snapshot.event_title} ${snapshot.course} ${snapshot.batch}`;
  const needsDevanagari = DEVANAGARI_REGEX.test(combinedText);

  const fonts: EmbeddedFontBundle = {
    sansRegular: await pdfDoc.embedFont(rawFonts.sansRegular, { subset: true }),
    sansBold: await pdfDoc.embedFont(rawFonts.sansBold, { subset: true }),
    serifBold: await pdfDoc.embedFont(rawFonts.serifBold, { subset: true }),
    devanagariRegular: needsDevanagari
      ? await pdfDoc.embedFont(rawFonts.devanagariRegular, { subset: true })
      : null,
    devanagariBold: needsDevanagari
      ? await pdfDoc.embedFont(rawFonts.devanagariBold, { subset: true })
      : null,
  };

  const page = pdfDoc.getPages()[0];
  const { width, height } = page.getSize();
  const centerX = width / 2;

  const maroon = rgb(0.533, 0.055, 0.31);
  const charcoal = rgb(0.18, 0.15, 0.17);
  const muted = rgb(0.42, 0.32, 0.38);
  const rose = rgb(1.0, 0.553, 0.631);

  if (!hasExternalTemplate) {
    drawBuiltInBackground(page, fonts);
  }

  drawStudentWatermark(page, fonts, snapshot, width, height);

  drawMixedCenteredText(page, snapshot.full_name, {
    centerX,
    y: height * 0.55,
    maxWidth: width - 160,
    initialSize: 30,
    minSize: 16,
    color: maroon,
    latinFont: fonts.serifBold,
    devFont: fonts.devanagariBold,
  });

  page.drawLine({
    start: { x: centerX - 180, y: height * 0.515 },
    end: { x: centerX + 180, y: height * 0.515 },
    thickness: 1,
    color: rose,
  });

  drawMixedCenteredText(
    page,
    `QID: ${snapshot.qid}   |   ${snapshot.course}   |   Batch ${snapshot.batch}`,
    {
      centerX,
      y: height * 0.465,
      maxWidth: width - 160,
      initialSize: 12,
      minSize: 9,
      color: muted,
      latinFont: fonts.sansBold,
      devFont: fonts.devanagariBold,
    }
  );

  drawMixedCenteredText(
    page,
    "for dedicated volunteering and active participation in the PAHAL initiative:",
    {
      centerX,
      y: height * 0.405,
      maxWidth: width - 180,
      initialSize: 12.5,
      minSize: 10,
      color: charcoal,
      latinFont: fonts.sansRegular,
      devFont: fonts.devanagariRegular,
    }
  );

  drawMixedCenteredText(page, snapshot.event_title, {
    centerX,
    y: height * 0.34,
    maxWidth: width - 160,
    initialSize: 20,
    minSize: 12,
    color: maroon,
    latinFont: fonts.sansBold,
    devFont: fonts.devanagariBold,
  });

  drawMixedCenteredText(page, `Held on ${snapshot.event_date}`, {
    centerX,
    y: height * 0.285,
    maxWidth: width - 200,
    initialSize: 11.5,
    minSize: 9.5,
    color: muted,
    latinFont: fonts.sansRegular,
    devFont: fonts.devanagariRegular,
  });

  page.drawText(`Issued: ${snapshot.issue_date}`, {
    x: 64,
    y: 96,
    size: 10,
    font: fonts.sansRegular,
    color: charcoal,
  });
  page.drawText(`Certificate ID: ${code}`, {
    x: 64,
    y: 78,
    size: 10,
    font: fonts.sansBold,
    color: maroon,
  });
  page.drawText("Faculty Coordinator / President, PAHAL", {
    x: 64,
    y: 58,
    size: 9,
    font: fonts.sansRegular,
    color: muted,
  });

  const qrBuffer = await QRCode.toBuffer(verifyUrl, {
    type: "png",
    margin: 1,
    width: 180,
    color: {
      dark: "#880E4F",
      light: "#FFFFFF",
    },
  });
  const qrImage = await pdfDoc.embedPng(qrBuffer);
  const qrSize = 76;
  const qrX = width - 64 - qrSize;
  const qrY = 64;
  page.drawImage(qrImage, {
    x: qrX,
    y: qrY,
    width: qrSize,
    height: qrSize,
  });
  page.drawText("Scan to verify", {
    x: qrX + 8,
    y: 52,
    size: 8.5,
    font: fonts.sansRegular,
    color: muted,
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
