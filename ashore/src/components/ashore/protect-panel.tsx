import { useEffect, useMemo, useState } from "react";
import { CLASS_LIST, LIMITS, classifyName, formatBytes, type ClassId, type StagedFile } from "@/lib/ashore/classes";
import { KitError, createKit, safeDownloadName } from "@/lib/ashore/kit";
import { buildSamplePack } from "@/lib/ashore/sample";
import { classesFromFiles, saveKit, patchKit } from "@/lib/ashore/vault";
import { Button, Field, Panel, fieldClass } from "./ui";

function downloadPayload(name: string, payload: Uint8Array) {
  const copy = new Uint8Array(payload);
  const url = URL.createObjectURL(new Blob([copy], { type: "application/octet-stream" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export type Intake = { id: number; files: StagedFile[] };

export function ProtectPanel({
  onSaved,
  intake,
  onIntakeConsumed,
}: {
  onSaved: () => Promise<void>;
  intake: Intake | null;
  onIntakeConsumed: () => void;
}) {
  const [files, setFiles] = useState<StagedFile[]>([]);
  const [label, setLabel] = useState("Phone copy");
  const [secret, setSecret] = useState("");
  const [repeat, setRepeat] = useState("");
  const [full, setFull] = useState<Partial<Record<ClassId, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [sealed, setSealed] = useState<{
    id: string;
    code: string;
    note: string;
    payload: Uint8Array;
    fileName: string;
    origin: "files" | "sample";
    confirmed: boolean;
  } | null>(null);

  const total = files.reduce((sum, file) => sum + file.bytes.length, 0);
  const present = useMemo(() => [...new Set(files.map((file) => file.classId))], [files]);

  useEffect(() => {
    if (!intake) return;
    setFiles(intake.files);
    setLabel("Recovered from your accounts");
    setFull({});
    setSealed(null);
    setError("");
    setSecret("");
    setRepeat("");
    setStatus("Account export is loaded. Set a passphrase, seal the kit, then download it onto this device.");
    onIntakeConsumed();
  }, [intake, onIntakeConsumed]);

  async function addList(list: FileList | null) {
    if (!list || busy) return;
    setError("");
    setSealed(null);
    const next = files.filter((file) => !file.sample);
    const notes: string[] = [];
    if (files.some((file) => file.sample)) notes.push("Practice files were cleared so this kit stays real.");
    for (const file of list) {
      if (next.length >= LIMITS.files) {
        notes.push(`Stopped at ${LIMITS.files} files.`);
        break;
      }
      if (file.size === 0) {
        notes.push(`${file.name} is empty.`);
        continue;
      }
      if (file.size > LIMITS.fileBytes) {
        notes.push(`${file.name} is over ${formatBytes(LIMITS.fileBytes)}.`);
        continue;
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const name = file.name.split(/[/\\]/).pop() || "file";
      next.push({
        id: crypto.randomUUID(),
        name,
        mime: file.type || "application/octet-stream",
        bytes,
        classId: classifyName(name),
        sample: false,
      });
    }
    const bytes = next.reduce((sum, file) => sum + file.bytes.length, 0);
    if (bytes > LIMITS.totalBytes) {
      setError(`That set is over ${formatBytes(LIMITS.totalBytes)}. Seal it in smaller kits.`);
      return;
    }
    setFiles(next);
    if (notes.length) setStatus(notes.join(" "));
  }

  async function seal() {
    setError("");
    if (secret.trim().length < 12 || secret !== repeat) {
      setError("Use matching passphrases of at least 12 characters.");
      return;
    }
    if (new Set(secret).size < 4) {
      setError("Use a passphrase that is not a single repeated character.");
      return;
    }
    setBusy(true);
    try {
      const coverage = Object.fromEntries(present.map((id) => [id, full[id] ? "complete" : "partial"])) as Partial<
        Record<ClassId, "complete" | "partial">
      >;
      const result = await createKit({
        label,
        passphrase: secret,
        files,
        coverage,
        onProgress: setStatus,
      });
      const mapped = classesFromFiles(result.manifest.files, true);
      await saveKit({
        id: result.manifest.id,
        label: result.manifest.label,
        created: result.manifest.created,
        bytes: result.payload.byteLength,
        fileCount: result.manifest.files.length,
        verifiedFiles: result.matched,
        origin: result.manifest.origin,
        rehearsed: true,
        rehearsalNote: result.note,
        codeConfirmed: false,
        classes: mapped.classes,
        payload: result.payload.buffer.slice(0),
      });
      setSealed({
        id: result.manifest.id,
        code: result.recoveryCode,
        note: result.note,
        payload: result.payload,
        fileName: `${safeDownloadName(result.manifest.label)}.ashore`,
        origin: result.manifest.origin,
        confirmed: false,
      });
      setFiles([]);
      setSecret("");
      setRepeat("");
      setStatus("");
      await onSaved();
    } catch (caught) {
      setError(caught instanceof KitError ? caught.message : "Could not seal this kit.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4">
      <Panel>
        <h2 className="font-display text-3xl leading-tight">Seal a kit</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Files are encrypted in this browser with AES-GCM. The key is wrapped by your passphrase (PBKDF2, 600,000
          rounds) and by a one-time recovery code. Ashore does not upload them. A kit that stays only on the phone
          dies with the phone.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-brass px-4 text-sm font-medium text-brass-ink">
            Choose files
            <input
              className="sr-only"
              type="file"
              multiple
              disabled={busy}
              onChange={(event) => {
                void addList(event.target.files);
                event.target.value = "";
              }}
            />
          </label>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setError("");
              setSealed(null);
              setFiles(buildSamplePack());
              setFull(Object.fromEntries(CLASS_LIST.map((item) => [item.id, true])));
              setLabel("Practice kit");
              setStatus("Nine practice files. Videos are left out on purpose, so a full drill is 90%, not a pretend 100%.");
            }}
          >
            Load practice files
          </Button>
        </div>
        <p className="mt-3 text-sm text-muted">
          {files.length} files · {formatBytes(total)} · limit {LIMITS.files} files / {formatBytes(LIMITS.totalBytes)}
        </p>
      </Panel>

      {files.length > 0 && (
        <Panel>
          <ul className="grid gap-2">
            {files.map((file) => (
              <li key={file.id} className="grid gap-2 rounded-lg bg-bg px-3 py-2 sm:grid-cols-[1fr_auto_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{file.name}</p>
                  <p className="text-sm text-muted">
                    {formatBytes(file.bytes.length)}
                    {file.sample ? " · practice" : ""}
                  </p>
                </div>
                <select
                  className="min-h-11 rounded-lg border border-line bg-surface px-2 text-sm text-fg"
                  value={file.classId}
                  onChange={(event) =>
                    setFiles((current) =>
                      current.map((item) =>
                        item.id === file.id ? { ...item, classId: event.target.value as ClassId } : item,
                      ),
                    )
                  }
                >
                  {CLASS_LIST.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <Button variant="quiet" onClick={() => setFiles((current) => current.filter((item) => item.id !== file.id))}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
          <div className="mt-4 grid gap-2">
            {present.map((id) => (
              <label key={id} className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-brass"
                  checked={Boolean(full[id])}
                  onChange={(event) => setFull((current) => ({ ...current, [id]: event.target.checked }))}
                />
                <span>
                  {CLASS_LIST.find((item) => item.id === id)?.label} is the full set I would miss. Leave this off if
                  you only grabbed some.
                </span>
              </label>
            ))}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Kit name (visible in this browser)">
              <input className={fieldClass} value={label} onChange={(event) => setLabel(event.target.value)} maxLength={80} />
            </Field>
            <div />
            <Field label="Passphrase, 12+ characters">
              <input
                className={fieldClass}
                type="password"
                autoComplete="new-password"
                value={secret}
                onChange={(event) => setSecret(event.target.value)}
              />
            </Field>
            <Field label="Repeat passphrase">
              <input
                className={fieldClass}
                type="password"
                autoComplete="new-password"
                value={repeat}
                onChange={(event) => setRepeat(event.target.value)}
              />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void seal()}>
              {busy ? "Working…" : "Seal and rehearse"}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setFiles([])}>
              Clear
            </Button>
          </div>
        </Panel>
      )}

      {status && (
        <p className="text-sm text-muted" role="status">
          {status}
        </p>
      )}
      {error && (
        <p className="text-sm text-clay" role="alert">
          {error}
        </p>
      )}

      {sealed && (
        <Panel className="border-brass">
          <p className="text-xs font-medium tracking-widest text-brass">RECOVERY CODE · SHOWN ONCE</p>
          <p className="mt-2 text-sm text-fg">{sealed.note}</p>
          <p className="mt-2 text-sm text-muted">
            {sealed.origin === "sample"
              ? "Practice kit. It proved the lock. It does not raise coverage of your phone."
              : "Download this kit onto the other device. Open Restore there and choose Download all files."}
          </p>
          <p className="mt-4 break-all rounded-lg bg-bg p-3 font-mono text-sm leading-relaxed text-brass">{sealed.code}</p>
          <p className="mt-2 text-sm text-clay">
            If you leave and this code was not copied, only the passphrase can open the kit. Ashore cannot reset either.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => downloadPayload(sealed.fileName, sealed.payload)}>Download kit</Button>
            <Button
              variant="ghost"
              onClick={() => {
                void navigator.clipboard?.writeText(sealed.code);
                setStatus("Recovery code copied. Clear your clipboard after you store it.");
              }}
            >
              Copy code
            </Button>
            <Button
              variant="ghost"
              disabled={sealed.confirmed}
              onClick={() => {
                void patchKit(sealed.id, { codeConfirmed: true }).then(onSaved);
                setSealed({ ...sealed, confirmed: true });
              }}
            >
              {sealed.confirmed ? "Code marked as stored" : "I stored the code off this device"}
            </Button>
          </div>
        </Panel>
      )}
    </div>
  );
}
