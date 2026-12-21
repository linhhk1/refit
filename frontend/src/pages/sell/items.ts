// What ReFit accepts, as the Sell form offers it, and the whole-set rule (backend app/market.py combo_group).
import type { components } from "../../api/schema";

export type ItemType = components["schemas"]["ItemType"];
export type Group = components["schemas"]["Group"];
type SetGroup = Exclude<Group, "compact">;

export const GROUPS: Record<Group, { label: string; types: readonly (readonly [ItemType, string])[] }> = {
  hoc_tap: { label: "Combo góc học tập", types: [["BH", "Bàn học / bàn làm việc"], ["GH", "Ghế"], ["DB", "Đèn bàn"], ["KS", "Kệ / tủ sách tháo lắp được"]] },
  sua_soan: { label: "Combo góc sửa soạn", types: [["GT", "Giá / cây treo quần áo"], ["GL", "Gương toàn thân"], ["GB", "Gương nhỏ để bàn"], ["KG", "Kệ để giày"], ["GX", "Ghế xếp nhỏ gọn"]] },
  compact: { label: "Đồ nhỏ gọn", types: [["BG", "Bàn gấp / bàn nhỏ"], ["TN", "Tủ nhựa / hộc kéo nhỏ"], ["HD", "Hộp đựng đồ / móc treo"]] },
};

/** The items a set of each group cannot do without. */
export const CORE: Record<SetGroup, readonly ItemType[]> = { hoc_tap: ["BH", "GH"], sua_soan: ["GT", "GL"] };
const SET_MIN = 3;

export const groupOf = (t: ItemType) => (Object.keys(GROUPS) as Group[]).find((g) => GROUPS[g].types.some(([v]) => v === t))!;
export const typeLabel = (t: ItemType) => GROUPS[groupOf(t)].types.find(([v]) => v === t)![1];

export type ComboCheck =
  | { kind: "valid"; group: SetGroup }
  | { kind: "partial"; group: SetGroup; missing: ItemType[]; more: number }
  | { kind: "none" };

/** Do the chosen item types make a set (core items and at least 3 of one group), or how far off is the first started one? */
export function comboCheck(types: readonly ItemType[]): ComboCheck {
  const groups = Object.keys(CORE) as SetGroup[];
  const of = (g: SetGroup) => types.filter((t) => groupOf(t) === g);
  const valid = groups.find((g) => of(g).length >= SET_MIN && CORE[g].every((c) => of(g).includes(c)));
  if (valid) return { kind: "valid", group: valid };
  const started = groups.find((g) => of(g).length > 0);
  if (!started) return { kind: "none" };
  return { kind: "partial", group: started, missing: CORE[started].filter((c) => !of(started).includes(c)), more: Math.max(0, SET_MIN - of(started).length) };
}
