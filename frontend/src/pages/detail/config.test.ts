import { describe, expect, it } from "vitest";
import type { ComboDetail, ComboSlot, Listing } from "../catalog/data";
import { configFromCodes, drop, initialConfig, restore, summarize, swap, undrop } from "./config";

const item = (code: string, price: number, status: Listing["status"] = "live"): Listing => ({
  length_cm: 80, width_cm: 50, height_cm: 75, weight_kg: 12, material: "", bulky: false, size_material: "",
  code, item_type: "BH", type_name: "", group: "hoc_tap", title: code, grade: "A", listed_price: price, status,
  district: "caugiay", district_name: "Cầu Giấy", live_on: "2026-12-10", defects: [], image_id: null, defect_image_id: null, combo_code: "C-1", whole_set_only: false,
});
const slot = (position: number, core: boolean, listing: Listing, swaps: Listing[] = [], state: ComboSlot["state"] = "live"): ComboSlot => ({ position, core, state, listing, swaps });

const combo = (slots: ComboSlot[]): ComboDetail => ({
  code: "C-1", name: "C", group: "hoc_tap", group_name: "", source: "refit", whole_set_only: false, price: 0, item_count: slots.length,
  seller_count: 1, districts: [], grades: ["A"], image_id: null, buyable: true, slots, core_types: ["BH", "GH"], min_items: 3, fee_note: "",
});

const C = combo([
  slot(0, true, item("BH1", 690_000), [item("BH2", 575_000)]),
  slot(1, true, item("GH1", 310_000), [item("GH2", 391_000)]),
  slot(2, false, item("DB1", 170_000)),
  slot(3, false, item("KS1", 350_000)),
]);

describe("combo config", () => {
  it("starts as the original combo: every slot live, total = sum of listed prices", () => {
    const s = summarize(C, initialConfig(C));
    expect(s.chosen).toEqual(["BH1", "GH1", "DB1", "KS1"]);
    expect(s.total).toBe(1_520_000);
    expect(s.complete).toBe(true);
    expect(s.custom).toBe(false);
  });

  it("swaps a slot to a same-type listing and reprices", () => {
    const s = summarize(C, swap(initialConfig(C), 1, "GH2"));
    expect(s.chosen).toEqual(["BH1", "GH2", "DB1", "KS1"]);
    expect(s.total).toBe(1_601_000);
    expect(s.custom).toBe(true);
  });

  it("drops an extra only while more than the minimum stay, and never a core item", () => {
    const one = drop(initialConfig(C), 2);
    const s = summarize(C, one);
    expect(s.chosen).toEqual(["BH1", "GH1", "KS1"]);
    expect(s.total).toBe(1_350_000);
    expect(s.rows.find((r) => r.slot.position === 3)!.canDrop).toBe(false);
    expect(summarize(C, initialConfig(C)).rows[0]!.canDrop).toBe(false);
    expect(summarize(C, undrop(one, 2)).chosen).toHaveLength(4);
  });

  it("restores the original", () => {
    expect(summarize(C, restore(C)).custom).toBe(false);
  });

  it("marks a sold original as needing a replacement and blocks the combo until one is chosen", () => {
    const sold = combo([slot(0, true, item("BH1", 690_000, "sold"), [item("BH2", 575_000)], "sold"), ...C.slots.slice(1)]);
    const s = summarize(sold, initialConfig(sold));
    expect(s.rows[0]!.state).toBe("sold");
    expect(s.complete).toBe(false);
    expect(s.chosen).toEqual(["GH1", "DB1", "KS1"]);
    expect(summarize(sold, swap(initialConfig(sold), 0, "BH2")).complete).toBe(true);
  });

  it("reads a cart line's items back into a config", () => {
    const cfg = configFromCodes(C, ["BH1", "GH2", "KS1"]);
    expect(summarize(C, cfg).chosen).toEqual(["BH1", "GH2", "KS1"]);
  });
});
