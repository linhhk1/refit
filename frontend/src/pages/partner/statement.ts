// The payout statement the Tiền bán hàng page downloads, as CSV that Excel opens with Vietnamese intact.
import { date } from "../../lib/format";

export interface StatementRow {
  code: string;
  listingCode: string;
  title: string;
  deliveredOn: string;
  returnUntil: string;
  sellerPrice: number;
  /** Hoa hồng ReFit before any day-15 cut. */
  commission: number;
  /** The day-15 cut paid back to the seller. amount = sellerPrice − commission + bonus. */
  bonus: number;
  amount: number;
  status: string;
}

const field = (v: string | number) => {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** A byte-order mark first so Excel reads UTF-8; CRLF rows as RFC 4180 asks. */
export function payoutsCsv(rows: readonly StatementRow[]): string {
  const lines = [
    ["Mã chi trả", "Mã món", "Món hàng", "Ngày giao", "Hết hạn đổi trả", "Giá bạn đặt", "Hoa hồng ReFit", "Giảm hoa hồng từ ngày 15", "Tổng nhận", "Trạng thái"],
    ...rows.map((r) => [r.code, r.listingCode, r.title, date(r.deliveredOn), date(r.returnUntil), r.sellerPrice, r.commission, r.bonus, r.amount, r.status]),
  ];
  return "\uFEFF" + lines.map((l) => l.map(field).join(",")).join("\r\n") + "\r\n";
}

/** Save `text` as a file through a temporary link. */
export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
