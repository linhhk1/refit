// The buyer's configuration of a ReFit combo before it goes into the cart: which listing fills each
// slot and which extras are dropped. The backend checks the same rule when the cart line is written;
// this module only previews it (total, rule chips, which buttons are enabled).
import type { ComboDetail, ComboSlot, Listing } from "../catalog/data";

export interface Config {
  /** Slot position → listing code: the original or one of the slot's swaps. */
  pick: Readonly<Record<number, string>>;
  dropped: readonly number[];
}

export type SlotState = "live" | "sold" | "dropped";

export interface Row {
  slot: ComboSlot;
  listing: Listing;
  state: SlotState;
  canDrop: boolean;
}

export const initialConfig = (c: ComboDetail): Config => ({ pick: Object.fromEntries(c.slots.map((s) => [s.position, s.listing.code])), dropped: [] });
export const restore = initialConfig;
export const swap = (cfg: Config, position: number, code: string): Config => ({ pick: { ...cfg.pick, [position]: code }, dropped: cfg.dropped.filter((p) => p !== position) });
export const drop = (cfg: Config, position: number): Config => ({ ...cfg, dropped: [...cfg.dropped, position] });
export const undrop = (cfg: Config, position: number): Config => ({ ...cfg, dropped: cfg.dropped.filter((p) => p !== position) });

/** A cart line's items read back into a config: each slot takes the item it holds, or is dropped. */
export function configFromCodes(c: ComboDetail, codes: readonly string[]): Config {
  const pick: Record<number, string> = {};
  const dropped: number[] = [];
  for (const s of c.slots) {
    const held = [s.listing, ...s.swaps].find((l) => codes.includes(l.code));
    if (held) pick[s.position] = held.code;
    else { pick[s.position] = s.listing.code; dropped.push(s.position); }
  }
  return { pick, dropped };
}

const options = (s: ComboSlot) => [s.listing, ...s.swaps];

export function summarize(c: ComboDetail, cfg: Config) {
  const base = c.slots.map((slot) => {
    const code = cfg.pick[slot.position] ?? slot.listing.code;
    const listing = options(slot).find((l) => l.code === code) ?? slot.listing;
    const state: SlotState = cfg.dropped.includes(slot.position) ? "dropped" : listing.code === slot.listing.code && slot.state !== "live" ? "sold" : "live";
    return { slot, listing, state };
  });
  const live = base.filter((r) => r.state === "live");
  const rows: Row[] = base.map((r) => ({ ...r, canDrop: !r.slot.core && r.state === "live" && live.length > c.min_items }));
  const coreOk = rows.filter((r) => r.slot.core).every((r) => r.state === "live");
  return {
    rows,
    live: live.map((r) => r.listing),
    chosen: live.map((r) => r.listing.code),
    total: live.reduce((t, r) => t + r.listing.listed_price, 0),
    coreOk,
    complete: coreOk && live.length >= c.min_items,
    custom: rows.some((r) => r.state === "dropped" || r.listing.code !== r.slot.listing.code),
  };
}
