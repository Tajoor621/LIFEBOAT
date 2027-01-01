import { useState } from "react";
import { classLabel, formatBytes } from "@/lib/ashore/classes";
import { KitError, decryptFile, openKit, parseRecoveryCode, safeDownloadName, type OpenedKit } from "@/lib/ashore/kit";
import { buildRestoreZip } from "@/lib/ashore/restore-pack";
import { deleteKit, readKit, type KitMeta } from "@/lib/ashore/vault";
import { Button, Field, Panel, fieldClass } from "./ui";

function saveFile(name: string, bytes: Uint8Array, mime: string) {
  const copy = new Uint8Array(bytes);
  const url = URL.createObjectURL(new Blob([copy], { type: mime || "application/octet-stream" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = safeDownloadName(name);
  link.click();
  URL.revokeObjectURL(url);
}

export function RestorePanel({ kits, onChanged }: { kits: KitMeta[]; onChanged: () => Promise<void> }) {
  const [passphrase, setPassphrase] = useState("");
  const [code, setCode] = useState("");
  const [useCode, setUseCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [opened, setOpened] = useState<OpenedKit | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  async function unlock(payload: Uint8Array) {
    setError("");
    setNote("");
    setBusy(true);
    try {
      const kit = useCode
        ? await openKit(payload, { type: "recovery", secret: await parseRecoveryCode(code) })
        : await openKit(payload, { type: "passphrase", passphrase });
      setOpened(kit);
      setPassphrase("");
      setCode("");
      setNote(
        `${kit.manifest.files.length} files. Names stay hidden until this unlock. ${kit.manifest.origin === "sample" ? "Practice data." : "Real files."}`,
      );
    } catch (caught) {
      setError(caught instanceof KitError ? caught.message : "Could not open that kit.");
    } finally {
      setBusy(false);
    }
  }

  async function fromRecord(id: string) {
    const record = await readKit(id);
    if (!record) {
      setError("That kit is no longer in this browser.");
      return;
    }
    await unlock(new Uint8Array(record.payload));
  }

  return (
    <div className="grid gap-4">
      <Panel>
        <h2 className="font-display text-3xl leading-tight">Open a kit</h2>
        <p className="mt-2 text-sm text-muted">
          On the other device, open the .ashore file with the passphrase or recovery code, then download every file
          in one zip. Each file is checked against the hash from the backup. A mismatch stops the restore.
        </p>
        <div className="mt-4 flex gap-2">
          <Button variant={useCode ? "ghost" : "primary"} onClick={() => setUseCode(false)}>
            Passphrase
          </Button>
          <Button variant={useCode ? "primary" : "ghost"} onClick={() => setUseCode(true)}>
            Recovery code
          </Button>
        </div>
        <div className="mt-3 grid gap-3">
          {useCode ? (
            <Field label="Recovery code">
              <input className={fieldClass} value={code} autoComplete="off" onChange={(event) => setCode(event.target.value)} />
            </Field>
          ) : (
            <Field label="Passphrase">
              <input
                className={fieldClass}
                type="password"
                autoComplete="current-password"
                value={passphrase}
                onChange={(event) => setPassphrase(event.target.value)}
              />
            </Field>
          )}
          <label className="inline-flex min-h-11 w-fit cursor-pointer items-center rounded-lg border border-line bg-bg px-4 text-sm">
            Open a .ashore file
            <input
              className="sr-only"
              type="file"
              accept=".ashore"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                void file.arrayBuffer().then((buffer) => unlock(new Uint8Array(buffer)));
              }}
            />
          </label>
        </div>
      </Panel>

      <Panel>
        <h3 className="font-display text-2xl">In this browser</h3>
        {kits.length === 0 && <p className="mt-2 text-sm text-muted">No kits yet. Seal one first, or open a file above.</p>}
        <ul className="mt-3 grid gap-2">
          {kits.map((kit) => (
            <li key={kit.id} className="rounded-lg bg-bg px-3 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{kit.label}</p>
                  <p className="text-sm text-muted">
                    {new Date(kit.created).toLocaleString()} · {kit.fileCount} files · {formatBytes(kit.bytes)} ·{" "}
                    {kit.origin === "sample" ? "practice" : "real"} ·{" "}
                    {kit.rehearsed ? `${kit.verifiedFiles} verified` : "not rehearsed"}
                    {kit.codeConfirmed ? "" : " · recovery code not marked stored"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button disabled={busy} onClick={() => void fromRecord(kit.id)}>
                    Unlock
                  </Button>
                  {pendingDelete === kit.id ? (
                    <>
                      <Button
                        variant="clay"
                        onClick={() => {
                          void deleteKit(kit.id).then(onChanged);
                          setPendingDelete(null);
                          if (opened?.manifest.id === kit.id) setOpened(null);
                        }}
                      >
                        Confirm delete
                      </Button>
                      <Button variant="ghost" onClick={() => setPendingDelete(null)}>
                        Keep
                      </Button>
                    </>
                  ) : (
                    <Button variant="quiet" onClick={() => setPendingDelete(kit.id)}>
                      Remove
                    </Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      {error && (
        <p className="text-sm text-clay" role="alert">
          {error}
        </p>
      )}
      {note && (
        <p className="text-sm text-muted" role="status">
          {note}
        </p>
      )}

      {opened && (
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-2xl">{opened.manifest.label}</h3>
              <p className="text-sm text-muted">{new Date(opened.manifest.created).toLocaleString()}</p>
            </div>
            <Button
              disabled={busy}
              onClick={() => {
                setBusy(true);
                setError("");
                void buildRestoreZip(opened, setNote)
                  .then(({ zipped, matched }) => {
                    saveFile(`${safeDownloadName(opened.manifest.label)}-restored.zip`, zipped, "application/zip");
                    setNote(`Downloaded ${matched} of ${matched} files. Hashes matched.`);
                  })
                  .catch((caught: unknown) => {
                    setError(caught instanceof KitError ? caught.message : "Could not pack the restore.");
                  })
                  .finally(() => setBusy(false));
              }}
            >
              {busy ? "Restoring…" : "Download all files"}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setOpened(null);
                setNote("Locked. Plaintext from this unlock was dropped.");
              }}
            >
              Lock
            </Button>
          </div>
          <ul className="mt-3 grid gap-2">
            {opened.manifest.files.map((file) => (
              <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-bg px-3 py-2">
                <div>
                  <p className="text-sm font-medium">{file.name}</p>
                  <p className="text-sm text-muted">
                    {classLabel(file.classId)} · {file.coverage === "complete" ? "marked full" : "subset"} ·{" "}
                    {formatBytes(file.size)} · {file.sha256.slice(0, 12)}
                  </p>
                </div>
                <Button
                  onClick={() => {
                    void decryptFile(opened, file)
                      .then((bytes) => {
                        saveFile(file.name, bytes, file.mime);
                        setNote(`Restored ${file.name}. Hash matched.`);
                      })
                      .catch((caught: unknown) => {
                        setError(caught instanceof KitError ? caught.message : "Restore failed.");
                      });
                  }}
                >
                  Restore
                </Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
