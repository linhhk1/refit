import type { ReactNode } from "react";
import { Link } from "react-router";
import { date, vnd } from "../lib/format";
import type { Grade, StatusView } from "../lib/status";
import { GradeStamp } from "./GradeStamp";
import { QrCode } from "./QrCode";
import { StatusPill } from "./StatusPill";

export interface TemCardProps {
  code: string;
  name: string;
  grade: Grade;
  listedPrice: number;
  district: string;
  /** ISO date of the inspection. */
  inspectedOn: string;
  inspector: string;
  defects: readonly string[];
  /** "120 × 60 × 75 cm · 12,5 kg · Gỗ cao su" (the API's size_material); the row is left out when omitted. */
  size?: string;
  /** The pill top right: "Đang bán" (LISTING_STATUS.buyer.live) or "Đã giao 12/12" (st-done). */
  status: StatusView;
  /** Top-left caption; Home's sample says "Mẫu Tem kiểm định QR". */
  caption?: string;
  /** The return line: "Đổi trả 7 ngày với lỗi ẩn", or "Còn 6 ngày đổi trả · đến 19/12" once delivered. */
  returnLine?: ReactNode;
  /** The link at the bottom; omit on the Tem page itself. */
  link?: { to: string; label: string; ghost?: boolean };
  /** Extra content at the bottom of the card, after the link. */
  children?: ReactNode;
}

const RETURN_ICON = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></svg>;

const DT = { color: "#4F5973" };
const DD = { margin: "0", fontWeight: "700" };

/** The Tem kiểm định QR card (arena/style.md): jade frame, real QR, grade, facts and recorded defects. */
export function TemCard({ code, name, grade, listedPrice, district, inspectedOn, inspector, defects, size, status, caption = "Tem kiểm định QR", returnLine = "Đổi trả 7 ngày với lỗi ẩn", link, children }: TemCardProps) {
  return (
    <div className="tem" style={{ background: "#008053", borderRadius: "20px", padding: "12px", maxWidth: "460px" }}>
      <div style={{ background: "#FFFFFF", borderRadius: "14px", padding: "22px", display: "flex", flexDirection: "column", gap: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
          <span style={{ fontSize: "13px", fontWeight: "800", color: "#006B46" }}>{caption}</span>
          <StatusPill view={status} />
        </div>
        <div style={{ display: "flex", gap: "16px", alignItems: "flex-start" }}>
          <QrCode code={code} size={96} style={{ flex: "none", border: "1.5px solid #D9E0EA", borderRadius: "6px" }} />
          <div style={{ minWidth: "0" }}>
            <GradeStamp grade={grade} />
            <div style={{ fontSize: "18px", fontWeight: "800", lineHeight: "1.25", marginTop: "8px" }}>{name}</div>
            <div className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{code}</div>
          </div>
        </div>
        <dl style={{ margin: "0", display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "10px 16px", fontSize: "14px" }}>
          <div><dt style={DT}>Giá niêm yết</dt><dd className="num" style={DD}>{vnd(listedPrice)}</dd></div>
          <div><dt style={DT}>Khu vực người bán</dt><dd style={DD}>{district}</dd></div>
          <div><dt style={DT}>Ngày kiểm định</dt><dd className="num" style={DD}>{date(inspectedOn)}</dd></div>
          <div><dt style={DT}>Kiểm định viên</dt><dd style={DD}>{inspector}</dd></div>
          {size && <div style={{ gridColumn: "1 / -1" }}><dt style={DT}>Kích thước và cân nặng</dt><dd className="num" style={DD}>{size}</dd></div>}
          <div style={{ gridColumn: "1 / -1", paddingTop: "10px", borderTop: "1.5px solid #D9E0EA" }}>
            <dt style={DT}>Lỗi đã ghi nhận</dt>
            <dd style={DD}>{defects.length ? defects.join("; ") : "Không có lỗi nào được ghi nhận"}</dd>
          </div>
        </dl>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "14px", fontWeight: "700", color: "#006B46" }}>{RETURN_ICON}{returnLine}</span>
        {link && <Link className={`btn ${link.ghost ? "btn-ghost" : "btn-ink"}`} to={link.to} style={{ width: "100%" }}>{link.label}</Link>}
        {children}
      </div>
    </div>
  );
}
