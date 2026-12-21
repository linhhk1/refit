import { describe, expect, it } from "vitest";
import { payoutsCsv } from "./statement";

const row = (over: Partial<Parameters<typeof payoutsCsv>[0][number]> = {}) => ({
  code: "PT-1207",
  listingCode: "RF-GT-0118",
  title: "Giá treo quần áo",
  deliveredOn: "2026-11-30",
  returnUntil: "2026-12-07",
  sellerPrice: 300_000,
  commission: 60_000,
  bonus: 18_000,
  amount: 258_000,
  status: "Đã chuyển",
  ...over,
});

describe("payout statement CSV", () => {
  it("opens in Excel with Vietnamese intact: BOM first, CRLF rows, header then one row per payout", () => {
    const text = payoutsCsv([row()]);
    expect(text.startsWith("\uFEFF")).toBe(true);
    expect(text.slice(1).split("\r\n")).toEqual([
      "Mã chi trả,Mã món,Món hàng,Ngày giao,Hết hạn đổi trả,Giá bạn đặt,Hoa hồng ReFit,Giảm hoa hồng từ ngày 15,Tổng nhận,Trạng thái",
      "PT-1207,RF-GT-0118,Giá treo quần áo,30/11/2026,07/12/2026,300000,60000,18000,258000,Đã chuyển",
      "",
    ]);
  });

  it("quotes a field that holds a comma or a quote", () => {
    const line = payoutsCsv([row({ title: 'Kệ "gỗ", 4 tầng' })]).split("\r\n")[1];
    expect(line).toContain('"Kệ ""gỗ"", 4 tầng"');
  });
});
