// The commission rule, mirroring backend app/pricing.py, for previews made before a listing exists (the sell
// form, the Home and About calculators). Integer maths only: `85_000 * 0.7` in floating point lands just under
// a half (59.499,99…) and would round 1.000 ₫ away from the backend.

/** `amount × pct / 100`, rounded half up to 1.000 ₫. */
const pct1000 = (amount: number, pct: number) => Math.floor((amount * pct + 50_000) / 100_000) * 1000;

/** Seller prices up to this pay the low commission. */
export const LOW_UP_TO = 200_000;
export const LOW_PCT = 15;
export const HIGH_PCT = 20;
/** Phí duy trì sàn, added to the buyer's price. */
export const PLATFORM_PCT = 5;
/** From day 15 ReFit keeps 70% of the commission; the listed price stays. */
export const LATE_PCT = 70;

export interface FeeQuote {
  pct: typeof LOW_PCT | typeof HIGH_PCT;
  /** Hoa hồng at listing time, taken from the seller's price. */
  commission: number;
  /** The commission ReFit keeps: `commission`, or 70% of it when sold from day 15. */
  charged: number;
  /** The commission cut paid to the seller from day 15. */
  bonus: number;
  /** Phí duy trì sàn, paid by the buyer. */
  platform: number;
  /** Giá đăng = seller price + platform fee. Buyers pay this either way. */
  listed: number;
  /** What the seller receives after the 7-day return window. */
  receive: number;
}

export function feeQuote(price: number, late: boolean): FeeQuote {
  const pct = price <= LOW_UP_TO ? LOW_PCT : HIGH_PCT;
  const commission = pct1000(price, pct);
  const charged = late ? pct1000(commission, LATE_PCT) : commission;
  const platform = pct1000(price, PLATFORM_PCT);
  return { pct, commission, charged, bonus: commission - charged, platform, listed: price + platform, receive: price - charged };
}
