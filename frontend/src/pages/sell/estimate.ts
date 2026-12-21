// The seller pages' view of the money rule. The maths lives in lib/fee.ts (mirroring backend app/pricing.py);
// this only reshapes it for the Sell, Quote, Partner, Home and About previews and adds the price field's parsing.
import { feeQuote } from "../../lib/fee";

/** The lowest seller price the backend accepts. */
export const PRICE_MIN = 50_000;

export interface Estimate {
  /** Giá bạn đặt. */
  seller: number;
  pct: number;
  /** Hoa hồng ReFit, taken out of the seller price. */
  commission: number;
  /** Phí duy trì sàn, added to the buyer's price. */
  platform: number;
  /** Giá đăng = seller + platform. */
  listed: number;
  /** What the seller receives when the item sells within 14 days. */
  receive: number;
  /** The commission when it sells on day 15 or later. */
  lateCommission: number;
  /** What the seller gains when it sells late: commission − lateCommission. */
  bonus: number;
  lateGets: number;
}

export function estimate(seller: number): Estimate {
  const now = feeQuote(seller, false);
  const late = feeQuote(seller, true);
  return {
    seller, pct: now.pct, commission: now.commission, platform: now.platform, listed: now.listed, receive: now.receive,
    lateCommission: late.charged, bonus: late.bonus, lateGets: late.receive,
  };
}

/** "600.000 ₫" → 600000; empty → 0. */
export const parsePrice = (text: string) => Number(text.replace(/\D/g, "")) || 0;

/** The price field's error, or null when the backend will accept it (≥ 50.000 ₫, whole thousands). */
export function priceError(n: number): string | null {
  if (!n) return "Vui lòng nhập giá bạn đặt.";
  return n >= PRICE_MIN && n % 1000 === 0 ? null : "Giá bạn đặt cần là số chẵn nghìn, từ 50.000 ₫ trở lên.";
}
