import { CLASS_IDS, type ClassId } from "./classes";
import type { ClassClaim, DeviceState } from "./decide";

export type DeskState = {
  device: DeviceState;
  claims: Partial<Record<ClassId, ClassClaim>>;
  rescue: Record<string, boolean>;
};

const KEY = "ashore.desk.v1";

export const EMPTY_DESK: DeskState = { device: "in_hand", claims: {}, rescue: {} };

export function loadDesk(): DeskState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY_DESK;
    const parsed = JSON.parse(raw) as Partial<DeskState>;
    const device = parsed.device;
    const allowed: DeviceState[] = ["in_hand", "broken", "lost", "stolen", "wiped"];
    return {
      device: device && allowed.includes(device) ? device : "in_hand",
      claims: parsed.claims ?? {},
      rescue: parsed.rescue ?? {},
    };
  } catch {
    return EMPTY_DESK;
  }
}

export function saveDesk(desk: DeskState) {
  localStorage.setItem(KEY, JSON.stringify(desk));
}

export function claimFor(desk: DeskState, classId: ClassId): ClassClaim {
  return desk.claims[classId] ?? { independent: "unknown", opened: false };
}

export function blankClaims() {
  return Object.fromEntries(CLASS_IDS.map((id) => [id, { independent: "unknown", opened: false }])) as Record<
    ClassId,
    ClassClaim
  >;
}
