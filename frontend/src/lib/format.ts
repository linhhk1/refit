/** Money in đồng, as the design prints it: 2.540.000 ₫. A no-break space keeps the sign on the amount's line. */
export const vnd = (n: number) => n.toLocaleString("vi-VN") + "\u00A0₫";

/** Digits typed into a money or number field: "800.000 ₫" → 800000. */
export const digits = (s: string) => Number(s.replace(/\D/g, "")) || 0;

function parts(value: string | Date): [string, string, string] {
  if (typeof value === "string") {
    // A plain ISO date has no time zone; read it as written so it never shifts by a day.
    const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return [m[3]!, m[2]!, m[1]!];
    value = new Date(value);
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return [pad(value.getDate()), pad(value.getMonth() + 1), String(value.getFullYear())];
}

/** Local date → ISO `YYYY-MM-DD`, the value of a date input. */
export function isoDate(value: Date) {
  const [d, m, y] = parts(value);
  return `${y}-${m}-${d}`;
}

/** ISO date or timestamp → 02/10/2026 */
export function date(value: string | Date) {
  const [d, m, y] = parts(value);
  return `${d}/${m}/${y}`;
}

/** ISO date or timestamp → 02/10 */
export function dayMonth(value: string | Date) {
  const [d, m] = parts(value);
  return `${d}/${m}`;
}

/** Days in ReFit's sell-within commitment; from day 15 the fee drops 30%. */
export const COMMIT_DAYS = 14;

/** A live listing's day on the market, day 1 being the go-live day: "Ngày 9/14", "Ngày 16/14". */
export const listingDay = (day: number) => `Ngày ${day}/${COMMIT_DAYS}`;

/** 0912345678 → 0912 345 678, landline 02435567788 → 0243 556 7788. Anything else comes back unchanged. */
export function phone(value: string) {
  const n = value.replace(/[\s.]/g, "");
  return /^0\d{9,10}$/.test(n) ? `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}` : value;
}
