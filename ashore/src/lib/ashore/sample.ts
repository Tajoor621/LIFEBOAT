import { classifyName, type ClassId, type StagedFile } from "./classes";

const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="),
  (char) => char.charCodeAt(0),
);

const EMPTY_ZIP = Uint8Array.from([
  0x50, 0x4b, 0x05, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00,
]);

function textFile(name: string, mime: string, body: string, classId?: ClassId): StagedFile {
  return {
    id: crypto.randomUUID(),
    name,
    mime,
    bytes: new TextEncoder().encode(body),
    classId: classId ?? classifyName(name),
    sample: true,
  };
}

/** Nine real tiny files. Videos are intentionally absent so a full drill lands at 90%, not a fake 100%. */
export function buildSamplePack(): StagedFile[] {
  return [
    textFile(
      "sample-contacts.vcf",
      "text/vcard",
      "BEGIN:VCARD\nVERSION:4.0\nFN:Sample Contact\nTEL:+1-555-0100\nNOTE:Practice record. Not from a phone.\nEND:VCARD\n",
      "contacts",
    ),
    {
      id: crypto.randomUUID(),
      name: "sample-photo.png",
      mime: "image/png",
      bytes: PNG,
      classId: "photos",
      sample: true,
    },
    textFile(
      "sample-notes.md",
      "text/markdown",
      "# Practice note\n\nThis is not a note from a lost phone.\n",
      "notes",
    ),
    textFile(
      "sample-whatsapp-messages.txt",
      "text/plain",
      "Practice chat export.\nNo real messages are included.\n",
      "messages",
    ),
    textFile(
      "sample-2fa-backup-codes.txt",
      "text/plain",
      "PRACTICE ONLY\ncode-one: not-a-real-code\ncode-two: not-a-real-code\n",
      "accounts",
    ),
    textFile(
      "sample-calendar.ics",
      "text/calendar",
      "BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nSUMMARY:Practice event\nDTSTART:20300101T150000Z\nDTEND:20300101T160000Z\nEND:VEVENT\nEND:VCALENDAR\n",
      "calendar",
    ),
    textFile(
      "sample-statement.csv",
      "text/csv",
      "date,description,amount\n2030-01-01,Practice receipt,0.00\n",
      "financial",
    ),
    textFile(
      "sample-scan.pdf.txt",
      "text/plain",
      "Practice document stand-in. A real scan would be the PDF you can still open.\n",
      "documents",
    ),
    {
      id: crypto.randomUUID(),
      name: "sample-downloads.zip",
      mime: "application/zip",
      bytes: EMPTY_ZIP,
      classId: "downloads",
      sample: true,
    },
  ];
}
