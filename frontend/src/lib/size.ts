// An item's size and weight, as the sell form asks for them and the inspector re-measures them, and the bulky
// rule that adds a surcharge to its Be trip. Mirrors backend app/seller.py (bounds) and app/pricing.py (is_bulky).

/** Added to a Be trip for each bulky item on it. */
export const BULKY_SURCHARGE = 15_000;
export const BULKY_KG = 20;
export const BULKY_CM = 60;
export const MAX_CM = 300;
export const MAX_KG = 200;

export interface Size {
  length_cm: number;
  width_cm: number;
  height_cm: number;
  weight_kg: number;
}

/** A side in whole cm, 1–300, or null. */
export function parseCm(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= MAX_CM ? n : null;
}

/** A weight in kg typed "12,5" or "12.5", above 0 and at most 200, or null. */
export function parseKg(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && n <= MAX_KG ? n : null;
}

/** Too big for a motorbike: over 20 kg or any side over 60 cm. A NaN field (not typed yet) never counts. */
export const isBulky = (s: Size) =>
  s.weight_kg > BULKY_KG || [s.length_cm, s.width_cm, s.height_cm].some((cm) => cm > BULKY_CM);
