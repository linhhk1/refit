import { describe, expect, it } from "vitest";
import { estimate, parsePrice, priceError } from "./estimate";

describe("sell estimate (mirrors backend app/pricing.py)", () => {
  it("takes 15% commission up to 200.000 ₫ and adds 5% to the listed price", () => {
    expect(estimate(50_000)).toEqual({ seller: 50_000, pct: 15, commission: 8_000, platform: 3_000, listed: 53_000, receive: 42_000, lateCommission: 6_000, bonus: 2_000, lateGets: 44_000 });
    expect(estimate(140_000)).toMatchObject({ commission: 21_000, platform: 7_000, listed: 147_000, receive: 119_000, lateCommission: 15_000, bonus: 6_000, lateGets: 125_000 });
    expect(estimate(150_000)).toMatchObject({ commission: 23_000, platform: 8_000, listed: 158_000, receive: 127_000, lateCommission: 16_000, bonus: 7_000, lateGets: 134_000 });
    expect(estimate(200_000)).toMatchObject({ pct: 15, commission: 30_000, platform: 10_000, listed: 210_000, receive: 170_000, lateCommission: 21_000, bonus: 9_000, lateGets: 179_000 });
  });

  it("takes 20% above 200.000 ₫, with no minimum fee", () => {
    expect(estimate(300_000)).toMatchObject({ pct: 20, commission: 60_000, platform: 15_000, listed: 315_000, receive: 240_000, lateCommission: 42_000, bonus: 18_000, lateGets: 258_000 });
    expect(estimate(340_000)).toMatchObject({ pct: 20, commission: 68_000, platform: 17_000, listed: 357_000, receive: 272_000, lateCommission: 48_000, bonus: 20_000, lateGets: 292_000 });
    expect(estimate(600_000)).toMatchObject({ pct: 20, commission: 120_000, platform: 30_000, listed: 630_000, receive: 480_000, lateCommission: 84_000, bonus: 36_000, lateGets: 516_000 });
  });
});

describe("price field", () => {
  it("reads digits typed with dots, spaces or a currency sign", () => {
    expect(parsePrice("600.000 ₫")).toBe(600_000);
    expect(parsePrice("")).toBe(0);
  });

  it("asks for a whole-thousand price of at least 50.000 ₫", () => {
    expect(priceError(0)).toBe("Vui lòng nhập giá bạn đặt.");
    expect(priceError(49_000)).toBe("Giá bạn đặt cần là số chẵn nghìn, từ 50.000 ₫ trở lên.");
    expect(priceError(120_500)).toBe("Giá bạn đặt cần là số chẵn nghìn, từ 50.000 ₫ trở lên.");
    expect(priceError(120_000)).toBeNull();
  });
});
