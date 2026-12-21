import { describe, expect, it } from "vitest";
import { date, dayMonth, listingDay, vnd } from "./format";

describe("format", () => {
  it("prints money as the design does", () => {
    expect(vnd(1520000)).toBe("1.520.000\u00A0₫");
    expect(vnd(0)).toBe("0\u00A0₫");
  });
  it("prints dates as dd/mm/yyyy without shifting a plain ISO date", () => {
    expect(date("2026-12-13")).toBe("13/12/2026");
    expect(date(new Date(2026, 11, 1))).toBe("01/12/2026");
    expect(dayMonth("2026-12-19")).toBe("19/12");
  });
  it("prints the 14-day clock", () => {
    expect(listingDay(9)).toBe("Ngày 9/14");
    expect(listingDay(16)).toBe("Ngày 16/14");
  });
});
