import fontkit from '@pdf-lib/fontkit';
import { readFile } from 'node:fs/promises';
import {
  PDFDocument,
  PDFFont,
  PDFImage,
  PDFPage,
  rgb,
  StandardFonts,
} from 'pdf-lib';
import { Student } from '../students/entities/student.entity.js';

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 64;
const CONTENT_TOP = PAGE_HEIGHT - 152;
const SIGNATURE_AREA = {
  x: MARGIN,
  y: 48,
  width: PAGE_WIDTH - 2 * MARGIN,
  height: 150,
};
const CONTENT_BOTTOM = SIGNATURE_AREA.y + SIGNATURE_AREA.height + 30;
const SIGNATURE_IMAGE_AREA = {
  x: SIGNATURE_AREA.x + 14,
  y: SIGNATURE_AREA.y + 20,
  width: SIGNATURE_AREA.width - 28,
  height: 82,
};

interface ImageArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function fitSignature(
  imageWidth: number,
  imageHeight: number,
  area: ImageArea,
): ImageArea {
  if (
    imageWidth <= 0 ||
    imageHeight <= 0 ||
    area.width <= 0 ||
    area.height <= 0
  ) {
    throw new Error(
      'Signature image and available area must have positive dimensions',
    );
  }

  const scale = Math.min(area.width / imageWidth, area.height / imageHeight, 1);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return {
    x: area.x + (area.width - width) / 2,
    y: area.y + (area.height - height) / 2,
    width,
    height,
  };
}

function splitLongWord(
  word: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const chunks: string[] = [];
  let chunk = '';
  for (const character of Array.from(word)) {
    const candidate = chunk + character;
    if (chunk && font.widthOfTextAtSize(candidate, size) > maxWidth) {
      chunks.push(chunk);
      chunk = character;
    } else {
      chunk = candidate;
    }
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = [];
  let line = '';

  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
      continue;
    }

    if (line) {
      lines.push(line);
      line = '';
    }

    const chunks = splitLongWord(word, font, size, maxWidth);
    lines.push(...chunks.slice(0, -1));
    line = chunks[chunks.length - 1] ?? '';
  }

  if (line) lines.push(line);
  return lines;
}

function drawHeader(page: PDFPage, regular: PDFFont, bold: PDFFont): void {
  page.drawText('STUDENT DOCUMENT', {
    x: MARGIN,
    y: PAGE_HEIGHT - 74,
    size: 23,
    font: bold,
    color: rgb(0.1, 0.2, 0.34),
  });
  page.drawText('Student information and declaration', {
    x: MARGIN,
    y: PAGE_HEIGHT - 98,
    size: 10,
    font: regular,
    color: rgb(0.38, 0.43, 0.5),
  });
  page.drawLine({
    start: { x: MARGIN, y: PAGE_HEIGHT - 116 },
    end: { x: PAGE_WIDTH - MARGIN, y: PAGE_HEIGHT - 116 },
    thickness: 1,
    color: rgb(0.82, 0.85, 0.89),
  });
}

function drawSignatureArea(
  page: PDFPage,
  bold: PDFFont,
  signature?: PDFImage,
): void {
  page.drawRectangle({
    ...SIGNATURE_AREA,
    borderWidth: 1,
    borderColor: rgb(0.78, 0.81, 0.86),
  });
  page.drawText('Student signature', {
    x: SIGNATURE_AREA.x + 14,
    y: SIGNATURE_AREA.y + SIGNATURE_AREA.height - 23,
    size: 9,
    font: bold,
    color: rgb(0.38, 0.43, 0.5),
  });

  if (signature) {
    page.drawImage(signature, {
      ...fitSignature(signature.width, signature.height, SIGNATURE_IMAGE_AREA),
    });
  }
}

export async function generateStudentDocumentPdf(
  student: Student,
  generatedAt: Date,
  signature?: PDFImage,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const notoSans = await readFile(
    new URL('./assets/NotoSans-Regular.ttf', import.meta.url),
  );
  // Subsetting misrenders glyphs when this font is drawn across multiple text calls.
  const regular = await pdf.embedFont(notoSans, { subset: false });
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  let page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  drawHeader(page, regular, bold);
  let y = CONTENT_TOP;

  const addPage = () => {
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    drawHeader(page, regular, bold);
    y = CONTENT_TOP;
  };

  const drawSection = (
    label: string,
    text: string,
    size = 12,
    lineHeight = 16,
  ) => {
    const lines = wrapText(text, regular, size, PAGE_WIDTH - 2 * MARGIN);
    if (y - 18 - lineHeight < CONTENT_BOTTOM) addPage();

    page.drawText(label, {
      x: MARGIN,
      y,
      size: 9,
      font: bold,
      color: rgb(0.38, 0.43, 0.5),
    });
    y -= 18;

    for (const line of lines) {
      if (y - lineHeight < CONTENT_BOTTOM) {
        addPage();
        page.drawText(`${label} (continued)`, {
          x: MARGIN,
          y,
          size: 9,
          font: bold,
          color: rgb(0.38, 0.43, 0.5),
        });
        y -= 18;
      }
      page.drawText(line, {
        x: MARGIN,
        y,
        size,
        font: regular,
        color: rgb(0.16, 0.2, 0.27),
      });
      y -= lineHeight;
    }
    y -= 13;
  };

  drawSection('Full name', student.fullName);
  drawSection('Email', student.email);
  drawSection('Course', student.course);
  if (student.observations) {
    drawSection('Observations', student.observations, 11, 15);
  }

  drawSection(
    `Generated ${generatedAt.toLocaleDateString('en-US')}`,
    '',
    10,
    14,
  );
  drawSection(
    'Document',
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer at neque vel justo consequat tempor. Curabitur vitae velit non erat tincidunt posuere. This document confirms the student information listed above.',
    10,
    15,
  );

  drawSignatureArea(page, bold, signature);
  return pdf.save({ useObjectStreams: false });
}

export async function embedSignature(
  pdfBytes: Uint8Array,
  signatureBytes: Uint8Array,
  imageType: 'png' | 'jpg',
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(pdfBytes);
  const signature =
    imageType === 'png'
      ? await pdf.embedPng(signatureBytes)
      : await pdf.embedJpg(signatureBytes);

  const page = pdf.getPages()[pdf.getPageCount() - 1];
  page.drawImage(signature, {
    ...fitSignature(signature.width, signature.height, SIGNATURE_IMAGE_AREA),
  });
  return pdf.save({ useObjectStreams: false });
}
