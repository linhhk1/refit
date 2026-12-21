import { describe, expect, it } from "vitest";
import { isBulky, parseCm, parseKg } from "./size";

describe("item size", () => {
  it("accepts whole cm from 1 to 300", () => {
    expect(parseCm("120")).toBe(120);
    expect(parseCm(" 1 ")).toBe(1);
    expect(parseCm("0")).toBeNull();
    expect(parseCm("301")).toBeNull();
    expect(parseCm("12.5")).toBeNull();
    expect(parseCm("")).toBeNull();
  });

  it("accepts a weight typed with a comma or a dot, above 0 and up to 200 kg", () => {
    expect(parseKg("12,5")).toBe(12.5);
    expect(parseKg("12.5")).toBe(12.5);
    expect(parseKg("200")).toBe(200);
    expect(parseKg("0")).toBeNull();
    expect(parseKg("200,1")).toBeNull();
    expect(parseKg("abc")).toBeNull();
  });

  it("flags an item over 20 kg or with a side over 60 cm as bulky", () => {
    expect(isBulky({ length_cm: 60, width_cm: 60, height_cm: 60, weight_kg: 20 })).toBe(false);
    expect(isBulky({ length_cm: 61, width_cm: 40, height_cm: 40, weight_kg: 5 })).toBe(true);
    expect(isBulky({ length_cm: 40, width_cm: 40, height_cm: 40, weight_kg: 20.5 })).toBe(true);
  });

  it("judges a half-typed size by the fields typed so far", () => {
    expect(isBulky({ length_cm: 120, width_cm: NaN, height_cm: NaN, weight_kg: NaN })).toBe(true);
    expect(isBulky({ length_cm: NaN, width_cm: NaN, height_cm: NaN, weight_kg: NaN })).toBe(false);
  });
});
