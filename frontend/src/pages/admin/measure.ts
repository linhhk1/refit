// The inspector's re-measure on the QC screen: the typed fields, parsed together, and what changed.

import { parseCm, parseKg, type Size } from "../../lib/size";

export type SizeText = Record<keyof Size, string>;

export const sizeText = (s: Size): SizeText => ({
  length_cm: String(s.length_cm),
  width_cm: String(s.width_cm),
  height_cm: String(s.height_cm),
  weight_kg: String(s.weight_kg).replace(".", ","),
});

/** Every field parsed, or null when any is invalid. */
export function parseSize(t: SizeText): Size | null {
  const length_cm = parseCm(t.length_cm);
  const width_cm = parseCm(t.width_cm);
  const height_cm = parseCm(t.height_cm);
  const weight_kg = parseKg(t.weight_kg);
  if (length_cm === null || width_cm === null || height_cm === null || weight_kg === null) return null;
  return { length_cm, width_cm, height_cm, weight_kg };
}

/** Only the fields that differ from the seller's, for InspectionIn; the backend keeps the rest. */
export function sizeChanges(from: Size, to: Size): Partial<Size> {
  return Object.fromEntries((Object.keys(to) as (keyof Size)[]).filter((k) => to[k] !== from[k]).map((k) => [k, to[k]]));
}
