import type { ClassId, CoverageLevel } from "./classes";

const DB_NAME = "ashore-vault";
const STORE = "kits";

export type KitMeta = {
  id: string;
  label: string;
  created: number;
  bytes: number;
  fileCount: number;
  verifiedFiles: number;
  origin: "files" | "sample";
  rehearsed: boolean;
  rehearsalNote: string;
  codeConfirmed: boolean;
  classes: Partial<Record<ClassId, CoverageLevel>>;
};

export type KitRecord = KitMeta & { payload: ArrayBuffer };

function request<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Local vault failed."));
  });
}

function openDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("This browser blocked local storage."));
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => Promise<T>) {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, mode);
    const result = await run(tx.objectStore(STORE));
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Local vault failed."));
      tx.onabort = () => reject(tx.error ?? new Error("Local vault aborted."));
    });
    return result;
  } finally {
    db.close();
  }
}

export async function saveKit(record: KitRecord) {
  await withStore("readwrite", async (store) => {
    await request(store.put(record));
  });
}

export async function listKits(): Promise<KitMeta[]> {
  const rows = await withStore("readonly", async (store) => request(store.getAll() as IDBRequest<KitRecord[]>));
  return rows
    .map(({ payload: _payload, ...meta }) => meta)
    .sort((a, b) => b.created - a.created);
}

export async function readKit(id: string) {
  return withStore("readonly", async (store) => request(store.get(id) as IDBRequest<KitRecord | undefined>));
}

export async function patchKit(id: string, patch: Partial<KitMeta>) {
  await withStore("readwrite", async (store) => {
    const current = await request(store.get(id) as IDBRequest<KitRecord | undefined>);
    if (!current) return;
    await request(store.put({ ...current, ...patch, id }));
  });
}

export async function deleteKit(id: string) {
  await withStore("readwrite", async (store) => {
    await request(store.delete(id));
  });
}

export function classesFromFiles(
  files: Array<{ classId: ClassId; coverage: CoverageLevel }>,
  rehearsed: boolean,
): { classes: Partial<Record<ClassId, CoverageLevel>>; facts: Partial<Record<ClassId, "partial" | "complete" | "unrehearsed">> } {
  const classes: Partial<Record<ClassId, CoverageLevel>> = {};
  for (const file of files) {
    if (classes[file.classId] !== "complete") classes[file.classId] = file.coverage;
  }
  const facts: Partial<Record<ClassId, "partial" | "complete" | "unrehearsed">> = {};
  for (const [id, level] of Object.entries(classes) as Array<[ClassId, CoverageLevel]>) {
    facts[id] = rehearsed ? level : "unrehearsed";
  }
  return { classes, facts };
}
