import { unzipSync } from "fflate";
import { LIMITS, classifyName, formatBytes, type ClassId, type StagedFile } from "./classes";

const ZIP_CAP = 120 * 1024 * 1024;
const USEFUL = new Set([
  "vcf",
  "vcard",
  "csv",
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "heic",
  "heif",
  "mp4",
  "mov",
  "webm",
  "ics",
  "pdf",
  "txt",
  "md",
]);

export type ImportReport = {
  contactCards: number;
  photos: number;
  videos: number;
  kept: number;
  skipped: number;
  notes: string[];
};

export const ACCOUNT_SOURCES = [
  {
    id: "google-contacts",
    title: "Gmail contacts",
    href: "https://contacts.google.com/",
    gets: "Address book",
    steps: "Sign in with the same Gmail. Export, choose vCard, and save the file on this device.",
  },
  {
    id: "google-photos",
    title: "Google Photos",
    href: "https://photos.google.com/",
    gets: "Gallery that was synced",
    steps: "Sign in, select the photos you need, then Download. Drop those files below.",
  },
  {
    id: "takeout",
    title: "Full Google export",
    href: "https://takeout.google.com/settings/takeout",
    gets: "Contacts and photos together",
    steps: "Choose Contacts and Google Photos only. When Google’s mail arrives, download the zip here and drop it.",
  },
  {
    id: "icloud",
    title: "Apple ID / iCloud",
    href: "https://www.icloud.com/contacts",
    gets: "iCloud contacts",
    steps: "Sign in with the Apple ID. Select all contacts, export a vCard. Photos are at iCloud Photos.",
  },
  {
    id: "icloud-photos",
    title: "iCloud Photos",
    href: "https://www.icloud.com/photos",
    gets: "Gallery that was synced",
    steps: "Sign in, select pictures, and download them onto this device.",
  },
  {
    id: "outlook",
    title: "Outlook mail",
    href: "https://outlook.live.com/people/",
    gets: "Microsoft contacts",
    steps: "Sign in with the Microsoft account. Export contacts, then drop the file here.",
  },
] as const;

function basename(path: string) {
  return path.split(/[/\\]/).pop() || "file";
}

function extOf(path: string) {
  const base = basename(path);
  const dot = base.lastIndexOf(".");
  return dot >= 0 ? base.slice(dot + 1).toLowerCase() : "";
}

function classFor(path: string): ClassId {
  const ext = extOf(path);
  if (ext === "vcf" || ext === "vcard") return "contacts";
  if (ext === "csv" && /contact|people|address/i.test(path)) return "contacts";
  if (["jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "dng"].includes(ext)) return "photos";
  return classifyName(basename(path));
}

function countCards(bytes: Uint8Array, classId: ClassId, name: string) {
  if (classId !== "contacts") return 0;
  const text = new TextDecoder().decode(bytes);
  if (/BEGIN:VCARD/i.test(text)) return text.match(/BEGIN:VCARD/gi)?.length ?? 0;
  if (/\.csv$/i.test(name)) {
    const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
    return Math.max(0, lines.length - 1);
  }
  return 0;
}

function rank(classId: ClassId) {
  if (classId === "contacts") return 0;
  if (classId === "photos") return 1;
  if (classId === "videos") return 2;
  return 3;
}

export async function stageAccountExports(list: File[]) {
  const report: ImportReport = { contactCards: 0, photos: 0, videos: 0, kept: 0, skipped: 0, notes: [] };
  const candidates: Array<{ name: string; bytes: Uint8Array; classId: ClassId }> = [];

  for (const file of list) {
    const name = basename(file.name);
    if (extOf(name) === "zip") {
      if (file.size > ZIP_CAP) {
        report.skipped += 1;
        report.notes.push(`${name} is over ${formatBytes(ZIP_CAP)}. Export the vCard on its own, then download photos in a smaller batch.`);
        continue;
      }
      let entries: Record<string, Uint8Array>;
      try {
        entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
      } catch {
        report.notes.push(`${name} is not a zip this browser could open.`);
        continue;
      }
      for (const [path, bytes] of Object.entries(entries)) {
        if (!bytes.length || path.endsWith("/")) continue;
        if (path.includes("__MACOSX") || basename(path).startsWith(".")) continue;
        if (!USEFUL.has(extOf(path))) {
          report.skipped += 1;
          continue;
        }
        candidates.push({ name: basename(path), bytes, classId: classFor(path) });
      }
      continue;
    }
    if (!file.size) continue;
    if (file.size > LIMITS.fileBytes) {
      report.skipped += 1;
      report.notes.push(`${name} is over ${formatBytes(LIMITS.fileBytes)} and was left out.`);
      continue;
    }
    candidates.push({
      name,
      bytes: new Uint8Array(await file.arrayBuffer()),
      classId: classFor(name),
    });
  }

  candidates.sort((a, b) => rank(a.classId) - rank(b.classId));
  const files: StagedFile[] = [];
  let total = 0;
  for (const item of candidates) {
    if (files.length >= LIMITS.files || item.bytes.length > LIMITS.fileBytes || total + item.bytes.length > LIMITS.totalBytes) {
      report.skipped += 1;
      continue;
    }
    total += item.bytes.length;
    report.contactCards += countCards(item.bytes, item.classId, item.name);
    if (item.classId === "photos") report.photos += 1;
    if (item.classId === "videos") report.videos += 1;
    files.push({
      id: crypto.randomUUID(),
      name: item.name,
      mime: item.classId === "contacts" ? "text/vcard" : "application/octet-stream",
      bytes: item.bytes,
      classId: item.classId,
      sample: false,
    });
  }
  report.kept = files.length;
  if (report.skipped > 0 && files.length > 0) {
    report.notes.push(`${report.skipped} extra items did not fit this kit (${LIMITS.files} files or ${formatBytes(LIMITS.totalBytes)}). Seal this one, then drop the next batch.`);
  }
  if (files.length === 0) {
    report.notes.push("Nothing to keep. Drop a vCard, photos, or a Google Takeout zip — not a screenshot of the login page.");
  }
  return { files, report };
}

export function describeImport(report: ImportReport) {
  const parts = [
    report.contactCards ? `${report.contactCards} contacts` : "",
    report.photos ? `${report.photos} photos` : "",
    report.videos ? `${report.videos} videos` : "",
    `${report.kept} files ready to seal`,
  ].filter(Boolean);
  return parts.join(" · ");
}
