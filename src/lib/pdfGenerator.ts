import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  DEFAULT_EMBLEM_FALLBACK_URL,
  formatIndonesianDate,
  getDrivePdfFileName,
  type BerakhlakMeta,
} from './constants';
import { urlToDataUrl } from './imageUtils';
import type {
  ActivityItem,
  InstitutionConfig,
  PhotoEvidence,
  UserAccount,
} from './types';

export interface GeneratePdfParams {
  institution: InstitutionConfig;
  user: UserAccount;
  signatureDataUrl?: string;
  valueMeta: BerakhlakMeta;
  introParagraph: string;
  activities: ActivityItem[];
  photos: PhotoEvidence[];
  reportDate: string; // YYYY-MM-DD
}

export interface GeneratedPdfResult {
  blob: Blob;
  objectUrl: string;
  fileName: string;
}

function drawKopSurat(
  doc: jsPDF,
  institution: InstitutionConfig,
  logoDataUrl: string | null
): number {
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const marginX = 20;
  const contentWidth = pageWidth - marginX * 2; // 170mm

  // Official East Java logo on the left (aspect-ratio preserved)
  if (logoDataUrl) {
    try {
      const format = logoDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      const props = doc.getImageProperties(logoDataUrl);
      const maxW = 22;
      const maxH = 24;
      let w = maxW;
      let h = (props.height / props.width) * w;
      if (h > maxH) {
        h = maxH;
        w = (props.width / props.height) * h;
      }
      const x = marginX + (maxW - w) / 2;
      const y = 11 + (maxH - h) / 2;
      doc.addImage(logoDataUrl, format, x, y, w, h, undefined, 'FAST');
    } catch {
      // Skip logo if unreadable
    }
  }

  // Centered letterhead shifted slightly right to visually balance logo
  const textCenterX = pageWidth / 2 + 6;
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text(institution.provinceName, textCenterX, 16, { align: 'center' });

  doc.setFontSize(12);
  doc.text(institution.departmentName, textCenterX, 21.3, { align: 'center' });

  doc.setFontSize(13);
  doc.text(institution.schoolName, textCenterX, 26.8, {
    align: 'center',
    maxWidth: contentWidth - 24,
  });

  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.text(institution.address, textCenterX, 31.6, {
    align: 'center',
    maxWidth: contentWidth - 22,
  });
  doc.text(institution.phone, textCenterX, 35.8, { align: 'center' });

  // Double thick line (matching sample PDFs)
  const lineY = 39.5;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(1.1);
  doc.line(marginX, lineY, pageWidth - marginX, lineY);
  doc.setLineWidth(0.35);
  doc.line(marginX, lineY + 1.2, pageWidth - marginX, lineY + 1.2);

  return lineY + 10;
}

function drawSignatureBlock(
  doc: jsPDF,
  startY: number,
  user: UserAccount,
  reportDate: string,
  signatureDataUrl?: string
): void {
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 20;
  // Center signature lines within right-hand column box (matching attached PDF layout!)
  const blockWidth = 76;
  const blockCenterX = pageWidth - marginX - blockWidth / 2;

  let y = startY;
  if (y + 52 > pageHeight - 14) {
    doc.addPage();
    y = 26;
  }

  const formattedDate = formatIndonesianDate(reportDate);
  doc.setFont('times', 'normal');
  doc.setFontSize(11);
  doc.text(`Bojonegoro, ${formattedDate}`, blockCenterX, y, { align: 'center' });
  y += 6.2;

  doc.text(user.position || 'Pegawai', blockCenterX, y, {
    align: 'center',
    maxWidth: blockWidth,
  });
  y += 5;

  if (user.positionNote && user.positionNote.trim().length > 0) {
    const rawNote = user.positionNote.trim();
    const noteText =
      rawNote.startsWith('(') && rawNote.endsWith(')') ? rawNote : `(${rawNote})`;
    doc.text(noteText, blockCenterX, y, {
      align: 'center',
      maxWidth: blockWidth,
    });
    y += 3.5;
  } else {
    y += 2;
  }

  // Signature PNG centered inside block
  if (signatureDataUrl) {
    try {
      const format = signatureDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(
        signatureDataUrl,
        format,
        blockCenterX - 20,
        y + 1,
        40,
        18,
        undefined,
        'FAST'
      );
    } catch {
      // Leave blank if invalid image
    }
  }
  y += 22.5;

  // Underlined bold name centered (exact layout of sample PDFs)
  const nameText = user.name.trim().toUpperCase();
  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  doc.text(nameText, blockCenterX, y, { align: 'center' });
  const nameWidth = doc.getTextWidth(nameText);
  doc.setLineWidth(0.35);
  doc.line(
    blockCenterX - nameWidth / 2,
    y + 0.9,
    blockCenterX + nameWidth / 2,
    y + 0.9
  );
  y += 5.3;

  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  if (user.nip && user.nip.trim().length > 0) {
    doc.text(`NIP. ${user.nip.trim()}`, blockCenterX, y, { align: 'center' });
  }
}

export async function generateSkpPdf(
  params: GeneratePdfParams
): Promise<GeneratedPdfResult> {
  const {
    institution,
    user,
    signatureDataUrl,
    valueMeta,
    introParagraph,
    activities,
    photos,
    reportDate,
  } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const marginX = 20;
  const contentWidth = pageWidth - marginX * 2; // 170mm

  const logoDataUrl =
    institution.logoDataUrl && institution.logoDataUrl.startsWith('data:image/')
      ? institution.logoDataUrl
      : await urlToDataUrl(DEFAULT_EMBLEM_FALLBACK_URL);

  // Page 1: Kop + Centered Value Title + Intro + 1. KEGIATAN + Signature
  let y = drawKopSurat(doc, institution, logoDataUrl);

  doc.setFont('times', 'bold');
  doc.setFontSize(13);
  doc.text(valueMeta.title.toUpperCase(), pageWidth / 2, y, { align: 'center' });
  y += 9;

  doc.setFont('times', 'normal');
  doc.setFontSize(11);
  const introLines = doc.splitTextToSize(introParagraph.trim(), contentWidth);
  doc.text(introLines, marginX, y, {
    maxWidth: contentWidth,
    align: 'justify',
  });
  y += introLines.length * 5.6 + 6;

  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  doc.text('1.  KEGIATAN', marginX, y);
  y += 3.2;

  const activityRows = activities.map((act, idx) => [
    String(idx + 1),
    act.text.trim(),
    (act.output || '-').trim(),
    (act.purpose || '-').trim(),
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['No.', 'Kegiatan', 'Output yang dihasilkan', 'Tujuan']],
    body: activityRows,
    theme: 'grid',
    styles: {
      font: 'times',
      fontSize: 10.5,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      cellPadding: 3,
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      font: 'times',
      fontStyle: 'bold',
      fontSize: 10.5,
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      halign: 'center',
      valign: 'middle',
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center' },
      1: { cellWidth: 66, halign: 'left' },
      2: { cellWidth: 43, halign: 'left' },
      3: { cellWidth: 50, halign: 'left' },
    },
  });

  const lastTableY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? y + 30;
  drawSignatureBlock(doc, lastTableY + 12, user, reportDate, signatureDataUrl);

  // Page 2+: 2. DOKUMENTASI KEGIATAN
  doc.addPage();
  let docY = 20;
  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  doc.text('2.  DOKUMENTASI KEGIATAN', marginX, docY);
  docY += 4;

  const docEntries: {
    no: string;
    activityText: string;
    photo: PhotoEvidence;
    renderW: number;
    renderH: number;
  }[] = [];

  const maxImgW = 90; // mm inside 96mm column so photos are crisp and large
  const maxImgH = 64; // mm

  let rowCounter = 1;
  for (const act of activities) {
    const matchedPhotos = photos.filter((p) => p.activityId === act.id);
    for (const ph of matchedPhotos) {
      const ratio = ph.width > 0 && ph.height > 0 ? ph.width / ph.height : 4 / 3;
      let renderW = maxImgW;
      let renderH = renderW / ratio;
      if (renderH > maxImgH) {
        renderH = maxImgH;
        renderW = renderH * ratio;
      }
      docEntries.push({
        no: String(rowCounter++),
        activityText: act.text.trim(),
        photo: ph,
        renderW,
        renderH,
      });
    }
  }

  autoTable(doc, {
    startY: docY,
    margin: { left: marginX, right: marginX },
    head: [['No.', 'Kegiatan', 'Dokumentasi']],
    body: docEntries.map((entry) => [entry.no, entry.activityText, '']),
    theme: 'grid',
    styles: {
      font: 'times',
      fontSize: 10.5,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      cellPadding: 3,
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      font: 'times',
      fontStyle: 'bold',
      fontSize: 10.5,
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      halign: 'center',
      valign: 'middle',
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center' },
      1: { cellWidth: 63, halign: 'left' },
      2: { cellWidth: 96, halign: 'center' },
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const entry = docEntries[data.row.index];
        if (entry) {
          const desiredHeight = entry.renderH + 6;
          data.cell.styles.minCellHeight = Math.max(
            data.cell.styles.minCellHeight || 0,
            desiredHeight
          );
        }
      }
    },
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 2) {
        const entry = docEntries[data.row.index];
        if (!entry) return;
        const format = entry.photo.dataUrl.startsWith('data:image/png')
          ? 'PNG'
          : 'JPEG';
        const imgX = data.cell.x + (data.cell.width - entry.renderW) / 2;
        const imgY = data.cell.y + (data.cell.height - entry.renderH) / 2;
        try {
          doc.addImage(
            entry.photo.dataUrl,
            format,
            imgX,
            imgY,
            entry.renderW,
            entry.renderH,
            undefined,
            'FAST'
          );
        } catch {
          // Ignore corrupt photo draw
        }
      }
    },
  });

  const lastDocTableY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? docY + 30;
  drawSignatureBlock(doc, lastDocTableY + 12, user, reportDate, signatureDataUrl);

  const blob = doc.output('blob');
  const objectUrl = URL.createObjectURL(blob);
  const fileName = getDrivePdfFileName(valueMeta.index, valueMeta.title, user.name);

  return { blob, objectUrl, fileName };
}
