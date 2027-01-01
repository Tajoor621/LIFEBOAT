import { useCallback, useEffect, useMemo, useState } from "react";
import { Anchor } from "lucide-react";
import { assessAll, coveragePercent, deviceGone, strongestKit, type KitFact } from "@/lib/ashore/decide";
import { loadDesk, saveDesk, type DeskState } from "@/lib/ashore/desk";
import type { StagedFile } from "@/lib/ashore/classes";
import { listKits, type KitMeta } from "@/lib/ashore/vault";
import { AccountsPanel } from "./accounts-panel";
import { DeskPanel } from "./desk-panel";
import { LossPanel } from "./loss-panel";
import { ProtectPanel, type Intake } from "./protect-panel";
import { RescuePanel } from "./rescue-panel";
import { RestorePanel } from "./restore-panel";
import { cn } from "./ui";

type Tab = "desk" | "protect" | "restore" | "loss" | "rescue" | "accounts";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "desk", label: "Desk" },
  { id: "accounts", label: "Accounts" },
  { id: "protect", label: "Protect" },
  { id: "restore", label: "Restore" },
  { id: "loss", label: "Loss" },
  { id: "rescue", label: "Rescue" },
];

function factsFor(kits: KitMeta[]) {
  const bucket = new Map<string, Array<"partial" | "complete" | "unrehearsed">>();
  for (const kit of kits) {
    if (kit.origin !== "files") continue;
    for (const [id, level] of Object.entries(kit.classes)) {
      const list = bucket.get(id) ?? [];
      list.push(kit.rehearsed ? (level ?? "partial") : "unrehearsed");
      bucket.set(id, list);
    }
  }
  const facts: Record<string, KitFact> = {};
  for (const [id, levels] of bucket) facts[id] = strongestKit(levels);
  return facts;
}

export function AshoreApp() {
  const [tab, setTab] = useState<Tab>("desk");
  const [desk, setDesk] = useState<DeskState>({ device: "in_hand", claims: {}, rescue: {} });
  const [kits, setKits] = useState<KitMeta[]>([]);
  const [booted, setBooted] = useState(false);
  const [vaultError, setVaultError] = useState("");
  const [intake, setIntake] = useState<Intake | null>(null);
  const consumeIntake = useCallback(() => setIntake(null), []);

  function acceptImport(files: StagedFile[]) {
    setIntake({ id: Date.now(), files });
    setTab("protect");
  }

  async function refresh() {
    try {
      setKits(await listKits());
      setVaultError("");
    } catch {
      setVaultError("This browser blocked the local vault. You can still download a kit file and open it later.");
    }
  }

  useEffect(() => {
    setDesk(loadDesk());
    void refresh().finally(() => setBooted(true));
  }, []);

  useEffect(() => {
    if (booted) saveDesk(desk);
  }, [desk, booted]);

  const verdicts = useMemo(
    () => assessAll(deviceGone(desk.device), factsFor(kits), desk.claims),
    [desk, kits],
  );
  const percent = coveragePercent(verdicts.map((item) => item.status));

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-4 pb-16 pt-5 sm:px-6">
      <header className="flex items-center gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-full bg-brass text-brass-ink">
          <Anchor className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="font-display text-2xl leading-none">Ashore</p>
          <p className="truncate text-sm text-muted">Local backup desk · $0 · nothing is uploaded</p>
        </div>
      </header>

      <section className="mt-6 max-w-2xl">
        <h1 className="font-display text-4xl leading-[1.05] sm:text-5xl">
          Backup what you can still reach.
        </h1>
        <p className="mt-3 text-base text-muted">
          Seal it here, prove the files reopen, and keep the kit off the device. If the only copy was on a phone you
          cannot unlock, those files are gone. Ashore will say so.
        </p>
      </section>

      <nav className="mt-5 flex gap-2 overflow-x-auto pb-1" aria-label="Sections">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "min-h-11 shrink-0 rounded-full px-4 text-sm font-medium",
              tab === item.id ? "bg-brass text-brass-ink" : "border border-line bg-surface text-fg",
            )}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {vaultError && (
        <p className="mt-4 text-sm text-clay" role="alert">
          {vaultError}
        </p>
      )}

      <div className="mt-4" hidden={tab !== "desk"}>
        <DeskPanel
          percent={percent}
          verdicts={verdicts}
          device={desk.device}
          kits={kits}
          onDevice={(device) => setDesk({ ...desk, device })}
          onTab={setTab}
        />
      </div>
      <div className="mt-4" hidden={tab !== "protect"}>
        <ProtectPanel onSaved={refresh} intake={intake} onIntakeConsumed={consumeIntake} />
      </div>
      <div className="mt-4" hidden={tab !== "accounts"}>
        <AccountsPanel onReady={acceptImport} />
      </div>
      <div className="mt-4" hidden={tab !== "restore"}>
        <RestorePanel kits={kits} onChanged={refresh} />
      </div>
      <div className="mt-4" hidden={tab !== "loss"}>
        <LossPanel desk={desk} onDesk={setDesk} verdicts={verdicts} percent={percent} />
      </div>
      <div className="mt-4" hidden={tab !== "rescue"}>
        <RescuePanel
          device={desk.device}
          rescue={desk.rescue}
          onToggle={(id) => setDesk({ ...desk, rescue: { ...desk.rescue, [id]: !desk.rescue[id] } })}
          onProtect={() => setTab("protect")}
        />
      </div>

      <footer className="mt-8 border-t border-line pt-4 text-sm text-muted">
        No lock bypass, no FRP, no Activation Lock, no remote wipe. Available files means files you can open or
        already sealed in a kit whose hashes matched.
      </footer>
    </main>
  );
}
