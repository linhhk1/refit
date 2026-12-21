// The combo rule as staff see it while picking items (mirrors the backend's pricing.combo_ok):
// the group's core types are present and there are at least 3 items. The backend checks again on save.
import type { S } from "./shared";

export type ComboGroup = Exclude<S["Group"], "compact">;

const CORE: Record<ComboGroup, readonly (readonly [S["ItemType"], string])[]> = {
  hoc_tap: [["BH", "Có bàn học hoặc bàn làm việc"], ["GH", "Có ghế"]],
  sua_soan: [["GT", "Có giá treo hoặc cây treo"], ["GL", "Có gương toàn thân"]],
};
const CORE_ERROR: Record<ComboGroup, string> = {
  hoc_tap: "Combo góc học tập phải có ít nhất 1 bàn và 1 ghế.",
  sua_soan: "Combo góc sửa soạn phải có ít nhất 1 giá treo và 1 gương toàn thân.",
};
export const MIN_ITEMS = 3;

export interface ComboCheck {
  ok: boolean;
  rules: { label: string; ok: boolean }[];
  errors: string[];
}

export function comboCheck(group: ComboGroup, types: readonly S["ItemType"][]): ComboCheck {
  const core = CORE[group].map(([type, label]) => ({ label, ok: types.includes(type) }));
  const enough = { label: `Tối thiểu ${MIN_ITEMS} món (đang chọn ${types.length})`, ok: types.length >= MIN_ITEMS };
  const errors = [...(enough.ok ? [] : [`Combo cần tối thiểu ${MIN_ITEMS} món.`]), ...(core.every((r) => r.ok) ? [] : [CORE_ERROR[group]])];
  return { ok: errors.length === 0, rules: [...core, enough], errors };
}
