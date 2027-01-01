import { zipSync } from "fflate";
import { decryptFile, safeDownloadName, type OpenedKit } from "./kit";

export async function buildRestoreZip(opened: OpenedKit, onProgress?: (message: string) => void) {
  const entries: Record<string, Uint8Array> = {};
  const used = new Set<string>();
  const files = opened.manifest.files;
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    onProgress?.(`Checking ${index + 1} of ${files.length}…`);
    const plain = await decryptFile(opened, file);
    let name = safeDownloadName(file.name);
    const folder = file.classId;
    let path = `${folder}/${name}`;
    if (used.has(path)) {
      const dot = name.lastIndexOf(".");
      const stem = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot) : "";
      let n = 2;
      while (used.has(`${folder}/${stem}-${n}${ext}`)) n += 1;
      path = `${folder}/${stem}-${n}${ext}`;
    }
    used.add(path);
    entries[path] = plain;
  }
  onProgress?.("Packing every file into one download…");
  return { zipped: zipSync(entries, { level: 0 }), matched: files.length };
}
