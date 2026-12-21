import { describe, expect, it } from "vitest";
import { feeQuote } from "./fee";

describe("feeQuote", () => {
  it("takes 15% from a seller price up to 200.000 ₫ and adds 5% for the buyer", () => {
    expect(feeQuote(200_000, false)).toEqual({ pct: 15, commission: 30_000, charged: 30_000, bonus: 0, platform: 10_000, listed: 210_000, receive: 170_000 });
  });

  it("takes 20% above 200.000 ₫", () => {
    expect(feeQuote(201_000, false)).toMatchObject({ pct: 20, commission: 40_000, platform: 10_000, listed: 211_000, receive: 161_000 });
    expect(feeQuote(600_000, false)).toMatchObject({ pct: 20, commission: 120_000, platform: 30_000, listed: 630_000, receive: 480_000 });
  });

  it("rounds each part half up to 1.000 ₫, with no minimum fee", () => {
    expect(feeQuote(150_000, false)).toMatchObject({ commission: 23_000, platform: 8_000, listed: 158_000, receive: 127_000 });
    expect(feeQuote(50_000, false)).toMatchObject({ commission: 8_000, platform: 3_000, listed: 53_000, receive: 42_000 });
  });

  it("cuts the commission 30% from day 15, pays the difference to the seller and keeps the listed price", () => {
    expect(feeQuote(200_000, true)).toEqual({ pct: 15, commission: 30_000, charged: 21_000, bonus: 9_000, platform: 10_000, listed: 210_000, receive: 179_000 });
    expect(feeQuote(600_000, true)).toMatchObject({ charged: 84_000, bonus: 36_000, listed: 630_000, receive: 516_000 });
  });

  it("rounds a day-15 half up in whole đồng like the backend, not 1.000 ₫ short", () => {
    expect(feeQuote(425_000, true)).toMatchObject({ commission: 85_000, charged: 60_000, bonus: 25_000, platform: 21_000, listed: 446_000, receive: 365_000 });
  });
});
