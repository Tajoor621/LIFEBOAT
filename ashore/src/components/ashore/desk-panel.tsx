import { Anchor } from "lucide-react";
import { classLabel } from "@/lib/ashore/classes";
import { deviceGone, deviceLabel, type DeviceState, type Verdict } from "@/lib/ashore/decide";
import type { KitMeta } from "@/lib/ashore/vault";
import { Button, Panel, StatusPill } from "./ui";

const DEVICES: DeviceState[] = ["in_hand", "broken", "lost", "stolen", "wiped"];

export function DeskPanel({
  percent,
  verdicts,
  device,
  onDevice,
  kits,
  onTab,
}: {
  percent: number;
  verdicts: Verdict[];
  device: DeviceState;
  onDevice: (device: DeviceState) => void;
  kits: KitMeta[];
  onTab: (tab: "protect" | "restore" | "loss" | "rescue" | "accounts") => void;
}) {
  const real = kits.filter((kit) => kit.origin === "files");
  const practice = kits.filter((kit) => kit.origin === "sample");
  const yes = verdicts.filter((item) => item.status === "yes").length;
  const gone = deviceGone(device);

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Panel>
          <p className="text-xs font-medium tracking-widest text-brass">PROVEN COVERAGE</p>
          <p className="mt-2 font-display text-6xl leading-none text-fg">{percent}%</p>
          <p className="mt-3 max-w-md text-sm text-muted">
            {yes} of 10 classes can be restored from evidence, weighted so a partial copy counts as half. 90% is
            nine full classes — of files you can still open or already sealed. It is not a scan of a locked phone.
          </p>
          <div className="mt-4 grid grid-cols-10 gap-1" aria-hidden="true">
            {verdicts.map((item) => (
              <div
                key={item.classId}
                className={
                  item.status === "yes"
                    ? "h-2 rounded-full bg-brass"
                    : item.status === "partial"
                      ? "h-2 rounded-full bg-brass/45"
                      : "h-2 rounded-full bg-line"
                }
              />
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {gone ? (
              <Button onClick={() => onTab("accounts")}>Recover from your mail</Button>
            ) : (
              <Button onClick={() => onTab("protect")}>Seal files</Button>
            )}
            <Button variant="ghost" onClick={() => onTab(gone ? "loss" : "rescue")}>
              {gone ? "Read the loss desk" : "Save what you still can"}
            </Button>
          </div>
        </Panel>
        <Panel>
          <p className="text-xs font-medium tracking-widest text-brass">THIS DEVICE</p>
          <label className="mt-3 grid gap-1.5 text-sm">
            <span className="text-muted">Where is it right now?</span>
            <select
              className="min-h-11 rounded-lg border border-line bg-bg px-3 text-base text-fg"
              value={device}
              onChange={(event) => onDevice(event.target.value as DeviceState)}
            >
              {DEVICES.map((item) => (
                <option key={item} value={item}>
                  {deviceLabel(item)}
                </option>
              ))}
            </select>
          </label>
          <p className="mt-3 text-sm text-fg">
            {device === "stolen"
              ? "The handset is gone. Sign in to the same mail account on this device and export contacts and photos. Unsynced files on that phone cannot be reached."
              : gone
                ? "Too late to read the phone. Only a rehearsed kit, or a copy you have actually opened, still counts."
                : "You can still copy files. Do that before the battery dies or the screen stays black."}
          </p>
          <p className="mt-3 text-sm text-muted">
            {real.length} real kit{real.length === 1 ? "" : "s"} in this browser. {practice.length} practice kit
            {practice.length === 1 ? "" : "s"} — practice does not raise the percent.
          </p>
        </Panel>
      </div>
      <Panel>
        <div className="mb-3 flex items-center gap-2">
          <Anchor className="size-4 text-brass" aria-hidden="true" />
          <h2 className="font-display text-2xl leading-tight">Class by class</h2>
        </div>
        <ul className="grid gap-2">
          {verdicts.map((item) => (
            <li key={item.classId} className="flex items-center justify-between gap-3 rounded-lg bg-bg px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-medium">{classLabel(item.classId)}</p>
                <p className="text-sm text-muted">{item.summary}</p>
              </div>
              <StatusPill status={item.status} />
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
