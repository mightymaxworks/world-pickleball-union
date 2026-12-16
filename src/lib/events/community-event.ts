export const communityTypes = {
  clinic: "Clinic",
  social: "Social",
  festival: "Festival",
} as const;

export type CommunityKind = keyof typeof communityTypes;
export type CommunitySetup = {
  kind: CommunityKind;
  mode: "registration" | "rsvp" | "walk-in";
  capacity: number;
  arrival: string;
  detail: string;
};

export function isCommunityKind(value: unknown): value is CommunityKind {
  return typeof value === "string" && Object.hasOwn(communityTypes, value);
}

export function parseCommunitySetup(value: unknown): CommunitySetup | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { kind, mode, capacity, arrival, detail } = value as Record<string, unknown>;
  if (!isCommunityKind(kind) || (mode !== "registration" && mode !== "rsvp" && mode !== "walk-in") ||
      typeof capacity !== "number" || !Number.isInteger(capacity) || capacity < 1 || capacity > 500 ||
      typeof arrival !== "string" || arrival.length > 300 || typeof detail !== "string" || detail.length > 160) return null;
  return { kind, mode, capacity, arrival: arrival.trim(), detail: detail.trim() };
}
