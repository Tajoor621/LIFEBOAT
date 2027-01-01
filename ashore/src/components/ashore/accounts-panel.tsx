import { useState } from "react";
import { ACCOUNT_SOURCES, describeImport, stageAccountExports, type ImportReport } from "@/lib/ashore/account-import";
import { formatBytes } from "@/lib/ashore/classes";
import type { StagedFile } from "@/lib/ashore/classes";
import { Button, Panel } from "./ui";

export function AccountsPanel({ onReady }: { onReady: (files: StagedFile[]) => void }) {
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [ready, setReady] = useState<StagedFile[]>([]);
  const [error, setError] = useState("");

  async function take(list: FileList | null) {
    if (!list?.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await stageAccountExports([...list]);
      setReport(result.report);
      setReady(result.files);
      if (result.files.length === 0) setError(result.report.notes[0] ?? "Nothing usable in that drop.");
    } catch {
      setError("That export could not be read.");
      setReady([]);
    } finally {
      setBusy(false);
    }
  }

  const bytes = ready.reduce((sum, file) => sum + file.bytes.length, 0);

  return (
    <div className="grid gap-4">
      <Panel>
        <p className="text-xs font-medium tracking-widest text-brass">STOLEN PHONE · THIS DEVICE</p>
        <h2 className="mt-2 font-display text-3xl leading-tight">Pull contacts and the gallery from the mail account</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          The stolen handset stays locked. Contacts and photos come back only if they already synced to a Google,
          Apple, or Microsoft account you can still open on this device. Sign in on their site. Drop the export here.
          Ashore seals a kit you can download onto this phone.
        </p>
        <p className="mt-3 text-sm text-clay">Do not type the mailbox password into Ashore. The login belongs on the provider’s page.</p>
      </Panel>

      <div className="grid gap-3 sm:grid-cols-2">
        {ACCOUNT_SOURCES.map((source) => (
          <Panel key={source.id}>
            <p className="text-xs text-brass">{source.gets}</p>
            <h3 className="mt-1 text-base font-medium">{source.title}</h3>
            <p className="mt-1 text-sm text-muted">{source.steps}</p>
            <a
              className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-brass"
              href={source.href}
              target="_blank"
              rel="noreferrer"
            >
              Open {source.title}
            </a>
          </Panel>
        ))}
      </div>

      <Panel>
        <h3 className="font-display text-2xl">Drop the export</h3>
        <p className="mt-2 text-sm text-muted">
          vCard, contact CSV, photos, or a Google Takeout zip. WhatsApp chats restore inside WhatsApp with the same
          phone number — not from this page.
        </p>
        <label className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-brass px-4 text-sm font-medium text-brass-ink">
          {busy ? "Reading export…" : "Choose export files"}
          <input
            className="sr-only"
            type="file"
            multiple
            accept=".vcf,.vcard,.csv,.zip,.jpg,.jpeg,.png,.webp,.heic,.gif,.mp4,.mov,.pdf,.ics,.txt"
            disabled={busy}
            onChange={(event) => {
              void take(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
        {report && ready.length > 0 && (
          <div className="mt-4">
            <p className="text-sm text-fg" role="status">
              {describeImport(report)} · {formatBytes(bytes)}
            </p>
            <ul className="mt-2 grid gap-1">
              {report.notes.map((note) => (
                <li key={note} className="text-sm text-muted">
                  {note}
                </li>
              ))}
            </ul>
            <ul className="mt-3 grid gap-1">
              {ready.slice(0, 8).map((file) => (
                <li key={file.id} className="truncate text-sm text-muted">
                  {file.name} · {file.classId} · {formatBytes(file.bytes.length)}
                </li>
              ))}
              {ready.length > 8 && <li className="text-sm text-muted">+ {ready.length - 8} more</li>}
            </ul>
            <div className="mt-4">
              <Button onClick={() => onReady(ready)}>Seal this copy and download it</Button>
            </div>
          </div>
        )}
        {error && (
          <p className="mt-3 text-sm text-clay" role="alert">
            {error}
          </p>
        )}
      </Panel>
    </div>
  );
}
