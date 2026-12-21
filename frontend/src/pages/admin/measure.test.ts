import { describe, expect, it } from "vitest";
import { parseSize, sizeChanges, sizeText } from "./measure";

const desk = { length_cm: 60, width_cm: 40, height_cm: 75, weight_kg: 12.5 };

describe("QC re-measure", () => {
  it("refuses a missing or fractional side", () => {
    expect(parseSize({ ...sizeText(desk), width_cm: "" })).toBeNull();
    expect(parseSize({ ...sizeText(desk), width_cm: "40,5" })).toBeNull();
    expect(parseSize(sizeText(desk))).toEqual(desk);
  });

  it("sends only what the inspector changed", () => {
    expect(sizeChanges(desk, desk)).toEqual({});
    expect(sizeChanges(desk, { ...desk, height_cm: 72, weight_kg: 14 })).toEqual({ height_cm: 72, weight_kg: 14 });
  });
});
