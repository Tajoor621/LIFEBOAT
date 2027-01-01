import { deviceGone, type DeviceState } from "@/lib/ashore/decide";
import { Button, Panel } from "./ui";

const STEPS = [
  {
    id: "codes",
    title: "Save 2FA backup codes",
    body: "Use each account’s own backup-code page while you can still sign in. Put that file in a kit. Ashore never asks for passwords.",
  },
  {
    id: "contacts",
    title: "Export the address book",
    body: "Export a .vcf from the phone, then seal it. A photo of the screen is not a backup.",
  },
  {
    id: "photos",
    title: "Copy photos that fully open",
    body: "Skip cloud icons that only show a thumbnail. If you cannot select the whole library, mark the class as a subset.",
  },
  {
    id: "video",
    title: "Copy at least the videos you cannot replace",
    body: "Videos are the class people skip, then miss. One real file in the kit is what moves this class off unknown.",
  },
  {
    id: "chats",
    title: "Use each chat app’s export",
    body: "WhatsApp and the rest: their official export. Do not pull a hidden database or a lock screen.",
  },
  {
    id: "docs",
    title: "Take documents and downloads",
    body: "Scans, tickets, PDFs, and files sitting in Downloads. Split the set if it passes 100 MB.",
  },
  {
    id: "off",
    title: "Move the kit off this device",
    body: "Download the .ashore file to a computer or a USB stick. Store the recovery code somewhere else again.",
  },
  {
    id: "drill",
    title: "Open the kit on that second device",
    body: "Restore one contact and one photo. The hash has to match. Until then the kit is only a sealed promise.",
  },
];

export function RescuePanel({
  device,
  rescue,
  onToggle,
  onProtect,
}: {
  device: DeviceState;
  rescue: Record<string, boolean>;
  onToggle: (id: string) => void;
  onProtect: () => void;
}) {
  const done = STEPS.filter((step) => rescue[step.id]).length;
  const gone = deviceGone(device);

  return (
    <div className="grid gap-4">
      <Panel>
        <p className="text-xs font-medium tracking-widest text-brass">WHILE YOU STILL CAN</p>
        <h2 className="mt-2 font-display text-3xl leading-tight">Thirty-minute rescue</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          {done} of {STEPS.length} done. This list is for a device you can still unlock. It does not recover a phone
          that is already gone.
        </p>
        {gone ? (
          <p className="mt-3 text-sm text-clay" role="status">
            This device is marked gone. Copying from it is no longer realistic. Use the loss desk and any kit you
            already moved off the phone.
          </p>
        ) : (
          <div className="mt-4">
            <Button onClick={onProtect}>Seal the files you just exported</Button>
          </div>
        )}
      </Panel>
      <ol className="grid gap-3">
        {STEPS.map((step, index) => (
          <li key={step.id}>
            <Panel>
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 size-4 accent-brass"
                  checked={Boolean(rescue[step.id])}
                  onChange={() => onToggle(step.id)}
                />
                <span>
                  <span className="block text-sm text-brass">0{index + 1}</span>
                  <span className="mt-1 block text-base font-medium">{step.title}</span>
                  <span className="mt-1 block text-sm text-muted">{step.body}</span>
                </span>
              </label>
            </Panel>
          </li>
        ))}
      </ol>
    </div>
  );
}
