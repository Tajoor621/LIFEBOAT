export const CLASS_LIST = [
  { id: "contacts", label: "Contacts", detail: "vCard address book" },
  { id: "photos", label: "Photos", detail: "Images you can still open" },
  { id: "videos", label: "Videos", detail: "Camera clips, not thumbnails" },
  { id: "documents", label: "Documents", detail: "PDF, text, and scans" },
  { id: "messages", label: "Messages", detail: "Official chat exports" },
  { id: "downloads", label: "Downloads", detail: "Archives and loose files" },
  { id: "accounts", label: "Accounts & 2FA", detail: "Backup codes, never passwords" },
  { id: "calendar", label: "Calendar", detail: "iCalendar exports" },
  { id: "notes", label: "Notes", detail: "Notes you exported" },
  { id: "financial", label: "Financial", detail: "Statements and receipts" },
] as const;

export type ClassId = (typeof CLASS_LIST)[number]["id"];

export const CLASS_IDS: ClassId[] = CLASS_LIST.map((item) => item.id);

export function classLabel(id: string) {
  return CLASS_LIST.find((item) => item.id === id)?.label ?? id;
}

export function classifyName(name: string): ClassId {
  const base = name.split(/[/\\]/).pop() ?? name;
  const ext = base.includes(".") ? (base.split(".").pop()?.toLowerCase() ?? "") : "";
  if (ext === "vcf" || ext === "vcard") return "contacts";
  if (["jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "dng"].includes(ext)) return "photos";
  if (["mp4", "mov", "webm", "mkv", "3gp"].includes(ext)) return "videos";
  if (ext === "ics") return "calendar";
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext)) return "downloads";
  if (["csv", "ofx", "qfx"].includes(ext)) return "financial";
  if (["txt", "md", "pdf", "doc", "docx", "rtf"].includes(ext)) {
    if (/whatsapp|sms|imessage|messages/i.test(base)) return "messages";
    if (/note/i.test(base)) return "notes";
    if (/2fa|backup-code|recovery-code|account/i.test(base)) return "accounts";
    if (/statement|invoice|receipt|tax/i.test(base)) return "financial";
    return "documents";
  }
  return "downloads";
}

export type CoverageLevel = "partial" | "complete";

export type StagedFile = {
  id: string;
  name: string;
  mime: string;
  bytes: Uint8Array;
  classId: ClassId;
  sample: boolean;
};

export const LIMITS = {
  files: 120,
  fileBytes: 20 * 1024 * 1024,
  totalBytes: 100 * 1024 * 1024,
};

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
