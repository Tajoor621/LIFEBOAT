import { classLabel, CLASS_LIST, type ClassId } from "@/lib/ashore/classes";
import type { DeskState } from "@/lib/ashore/desk";
import { claimFor } from "@/lib/ashore/desk";
import {
  coveragePercent,
  deviceGone,
  deviceLabel,
  type DeviceState,
  type Independent,
  type Verdict,
} from "@/lib/ashore/decide";
import { Panel, StatusPill, fieldClass } from "./ui";

const INDEPENDENT: Array<{ id: Independent; label: string }> = [
  { id: "unknown", label: "Not checked" },
  { id: "absent", label: "No other copy" },
  { id: "partial", label: "Partial copy elsewhere" },
  { id: "complete", label: "Full copy elsewhere" },
];

export function LossPanel({
  desk,
  onDesk,
  verdicts,
  percent,
}: {
  desk: DeskState;
  onDesk: (desk: DeskState) => void;
  verdicts: Verdict[];
  percent: number;
}) {
  const gone = deviceGone(desk.device);
  function setClaim(classId: ClassId, patch: Partial<{ independent: Independent; opened: boolean }>) {
    const current = claimFor(desk, classId);
    onDesk({
      ...desk,
      claims: { ...desk.claims, [classId]: { ...current, ...patch } },
    });
  }

  return (
    <div className="grid gap-4">
      <Panel>
        <h2 className="font-display text-3xl leading-tight">Loss desk</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          {deviceLabel(desk.device)}. Coverage from evidence is {percent}%. A folder name, a cloud account, or a
          last-backup time is not a file. Unknown means we did not prove absence.
        </p>
        <p className="mt-2 text-sm text-fg">
          {gone
            ? "Nothing new can be read from the device. Do not pay anyone who says they can bypass the lock."
            : "The device may still be readable. Use Rescue before you rely on this table."}
        </p>
      </Panel>
      <ul className="grid gap-3">
        {CLASS_LIST.map((item) => {
          const verdict = verdicts.find((row) => row.classId === item.id);
          const claim = claimFor(desk, item.id);
          return (
            <li key={item.id}>
              <Panel>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-medium">{item.label}</h3>
                    <p className="text-sm text-muted">{item.detail}</p>
                  </div>
                  {verdict && <StatusPill status={verdict.status} />}
                </div>
                <p className="mt-2 text-sm text-fg">{verdict?.summary}</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <label className="grid gap-1.5 text-sm">
                    <span className="text-muted">Independent copy</span>
                    <select
                      className={fieldClass}
                      value={claim.independent}
                      onChange={(event) =>
                        setClaim(item.id, {
                          independent: event.target.value as Independent,
                          opened: event.target.value === "unknown" || event.target.value === "absent" ? false : claim.opened,
                        })
                      }
                    >
                      {INDEPENDENT.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-brass"
                      disabled={claim.independent === "unknown" || claim.independent === "absent"}
                      checked={claim.opened}
                      onChange={(event) => setClaim(item.id, { opened: event.target.checked })}
                    />
                    I opened a real file
                  </label>
                </div>
              </Panel>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted">
        Weighted score {coveragePercent(verdicts.map((item) => item.status))}% uses only rehearsed real kits plus
        copies you opened. Practice kits are ignored here.
      </p>
    </div>
  );
}
