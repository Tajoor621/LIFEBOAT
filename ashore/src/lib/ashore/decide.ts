import { CLASS_IDS, type ClassId } from "./classes";

export type DeviceState = "in_hand" | "broken" | "lost" | "stolen" | "wiped";
export type Independent = "unknown" | "absent" | "partial" | "complete";
export type KitFact = "none" | "unrehearsed" | "partial" | "complete";
export type Status = "yes" | "partial" | "no" | "unknown";

export type ClassClaim = {
  independent: Independent;
  opened: boolean;
};

export type Verdict = {
  classId: ClassId;
  status: Status;
  summary: string;
  kit: KitFact;
};

export function deviceGone(device: DeviceState) {
  return device === "lost" || device === "stolen" || device === "wiped";
}

export function deviceLabel(device: DeviceState) {
  switch (device) {
    case "in_hand":
      return "Still with you";
    case "broken":
      return "Damaged, maybe openable";
    case "lost":
      return "Misplaced";
    case "stolen":
      return "Taken";
    case "wiped":
      return "Erased or reset";
  }
}

export function assessClass(gone: boolean, kit: KitFact, claim: ClassClaim): Pick<Verdict, "status" | "summary"> {
  if (kit === "complete") {
    return { status: "yes", summary: "Full set is in a kit that reopened cleanly." };
  }
  if (claim.independent === "complete" && claim.opened) {
    return { status: "yes", summary: "You opened a full copy that does not live on this device." };
  }
  if (kit === "partial" && claim.independent === "partial" && claim.opened) {
    return { status: "partial", summary: "Kit and the other copy are both subsets." };
  }
  if (kit === "partial") {
    return { status: "partial", summary: "A rehearsed kit holds only part of this class." };
  }
  if (claim.independent === "partial" && claim.opened) {
    return { status: "partial", summary: "You opened a partial copy elsewhere." };
  }
  if ((claim.independent === "complete" || claim.independent === "partial") && !claim.opened) {
    return {
      status: "unknown",
      summary: "A copy was named, but no real file from it has been opened.",
    };
  }
  if (kit === "unrehearsed") {
    return { status: "unknown", summary: "Sealed, but the restore drill has not passed." };
  }
  if (gone && claim.independent === "absent" && kit === "none") {
    return { status: "no", summary: "Device is gone and no usable copy was found." };
  }
  return { status: "unknown", summary: "Not checked. Unknown is not a no." };
}

export function assessAll(
  gone: boolean,
  kitByClass: Record<string, KitFact>,
  claims: Record<string, ClassClaim>,
): Verdict[] {
  return CLASS_IDS.map((classId) => {
    const claim = claims[classId] ?? { independent: "unknown" as const, opened: false };
    const kit = kitByClass[classId] ?? "none";
    const result = assessClass(gone, kit, claim);
    return { classId, kit, ...result };
  });
}

export function coveragePercent(statuses: Status[]) {
  if (statuses.length === 0) return 0;
  const weight = statuses.reduce((sum, status) => sum + (status === "yes" ? 1 : status === "partial" ? 0.5 : 0), 0);
  return Math.round((weight / statuses.length) * 100);
}

export function strongestKit(levels: Array<"partial" | "complete" | "unrehearsed">): KitFact {
  if (levels.includes("complete")) return "complete";
  if (levels.includes("partial")) return "partial";
  if (levels.includes("unrehearsed")) return "unrehearsed";
  return "none";
}
