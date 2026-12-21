import { describe, expect, it } from "vitest";
import { comboCheck } from "./comboRule";

describe("comboCheck", () => {
  it("passes a study corner with a desk, a chair and a third item", () => {
    const check = comboCheck("hoc_tap", ["BH", "GH", "DB"]);
    expect(check.ok).toBe(true);
    expect(check.rules.map((r) => r.ok)).toEqual([true, true, true]);
  });

  it("refuses a study corner without a chair", () => {
    const check = comboCheck("hoc_tap", ["BH", "DB", "KS"]);
    expect(check.ok).toBe(false);
    expect(check.rules.map((r) => r.ok)).toEqual([true, false, true]);
    expect(check.errors).toEqual(["Combo góc học tập phải có ít nhất 1 bàn và 1 ghế."]);
  });

  it("refuses fewer than 3 items even when the core types are there", () => {
    const check = comboCheck("sua_soan", ["GT", "GL"]);
    expect(check.ok).toBe(false);
    expect(check.rules[2]).toEqual({ label: "Tối thiểu 3 món (đang chọn 2)", ok: false });
    expect(check.errors).toEqual(["Combo cần tối thiểu 3 món."]);
  });

  it("names the grooming core types", () => {
    const check = comboCheck("sua_soan", ["GT", "KG", "GB"]);
    expect(check.rules.map((r) => r.label)).toEqual(["Có giá treo hoặc cây treo", "Có gương toàn thân", "Tối thiểu 3 món (đang chọn 3)"]);
    expect(check.errors).toEqual(["Combo góc sửa soạn phải có ít nhất 1 giá treo và 1 gương toàn thân."]);
  });

  it("lists every broken rule for an empty pick", () => {
    expect(comboCheck("hoc_tap", []).errors).toHaveLength(2);
  });
});
