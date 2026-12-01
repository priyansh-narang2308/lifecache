import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { CalendarEvidence, DocumentEvidence, MessageEvidence } from "../model.js";
import { icsUtc, whatsappStamp, type Zone } from "../time.js";

/** iCalendar file (RFC 5545), importable by Google Calendar and Android. */
export function toIcs(entries: CalendarEvidence[]): string {
  const fold = (s: string) => s.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LifeSim//Synthetic//EN", "CALSCALE:GREGORIAN"];
  for (const e of entries) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${icsUtc(e.start - 3 * 24 * 3_600_000)}`,
      `DTSTART:${icsUtc(e.start)}`,
      `DTEND:${icsUtc(e.end)}`,
      `SUMMARY:${fold(e.title)}`,
      `LOCATION:${fold(e.location)}`,
      ...(e.description ? [`DESCRIPTION:${fold(e.description)}`] : []),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

/**
 * WhatsApp "Export chat" text, Android format with an Indian locale:
 *   26/11/26, 10:45 am - Arjun: Final_Presentation_v3.pdf (file attached)
 *   Final deck for the report
 */
export function toWhatsAppExport(messages: MessageEvidence[], zone: Zone): string {
  const header =
    `${whatsappStamp(messages[0]?.t ?? 0, zone)} - Messages and calls are end-to-end encrypted. ` +
    "Only people in this chat can read, listen to, or share them.";
  const lines = [header];
  for (const msg of [...messages].sort((a, b) => a.t - b.t)) {
    const prefix = `${whatsappStamp(msg.t, zone)} - ${msg.sender}: `;
    if (msg.attachment) {
      lines.push(`${prefix}${msg.attachment} (file attached)`);
      if (msg.text) lines.push(msg.text);
    } else {
      lines.push(prefix + msg.text);
    }
  }
  return lines.join("\n") + "\n";
}

/** The standard PDF fonts only cover Latin-1, so replace the rupee sign and drop other symbols. */
function pdfSafe(text: string): string {
  return text.replace(/₹/g, "Rs ").replace(/[^\x20-\x7E\u00A0-\u00FF•]/g, "");
}

/** A small slide-deck PDF with real creation/modification dates in its metadata. */
export async function toPdf(doc: DocumentEvidence): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  for (const page of doc.pages) {
    const p = pdf.addPage([960, 540]);
    p.drawRectangle({ x: 0, y: 0, width: 960, height: 540, color: rgb(0.97, 0.97, 0.99) });
    p.drawText(pdfSafe(page.heading), { x: 60, y: 440, size: 34, font: bold, color: rgb(0.11, 0.15, 0.3) });
    page.bullets.forEach((bullet, i) => {
      p.drawText(`• ${pdfSafe(bullet)}`, { x: 70, y: 360 - i * 44, size: 22, font: regular, color: rgb(0.2, 0.2, 0.25) });
    });
    p.drawText("SYNTHETIC · LifeSim", { x: 780, y: 20, size: 11, font: regular, color: rgb(0.6, 0.6, 0.65) });
  }
  pdf.setTitle(doc.title);
  pdf.setProducer("LifeSim synthetic generator");
  pdf.setCreationDate(new Date(doc.createdAt));
  pdf.setModificationDate(new Date(doc.modifiedAt));
  return pdf.save();
}
