import { describe, expect, it } from "vitest";
import { comboCheck } from "./items";

describe("whole-set check on the Sell form", () => {
  it("finds a study set with desk, chair and a third item", () => {
    expect(comboCheck(["BH", "GH", "DB"])).toEqual({ kind: "valid", group: "hoc_tap" });
    expect(comboCheck(["GT", "GL", "KG", "BG"])).toEqual({ kind: "valid", group: "sua_soan" });
  });

  it("names what a started set still lacks", () => {
    expect(comboCheck(["BH", "DB"])).toEqual({ kind: "partial", group: "hoc_tap", missing: ["GH"], more: 1 });
    expect(comboCheck(["BH", "GH"])).toEqual({ kind: "partial", group: "hoc_tap", missing: [], more: 1 });
  });

  it("ignores compact items, which never form a set", () => {
    expect(comboCheck(["BG", "TN", "HD"])).toEqual({ kind: "none" });
    expect(comboCheck([])).toEqual({ kind: "none" });
  });
});
