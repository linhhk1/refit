import type { CSSProperties } from "react";
import { Link } from "react-router";
import { vnd } from "../lib/format";
import type { Grade } from "../lib/status";
import { GradeStamp } from "./GradeStamp";

export interface ListingCardProps {
  code: string;
  name: string;
  grade: Grade;
  /** Giá niêm yết, the only price a buyer sees. */
  listedPrice: number;
  /** The seller's district; buyers never see a name. */
  district: string;
  /** Lỗi đã ghi nhận; empty prints "Không có lỗi nào được ghi nhận". */
  defects: readonly string[];
  /** Photo url; the alt text names the item and the code. */
  img?: string;
  /** Listing day ≤ 3 shows the "Mới lên sàn" badge. */
  isNew?: boolean;
  /** Where the name links, e.g. `/items/RF-BH-0142`. */
  to: string;
  inCart: boolean;
  onAdd: () => void;
  /** Cart button text once added; Home says "Đã thêm vào giỏ", Items "Đã có trong giỏ". */
  addedLabel?: string;
}

/**
 * The listing card (arena/style.md): photo 4:3 with grade and "Mới lên sàn", name, listed price,
 * district, recorded defects and the cart button. Put cards as `<li>` in a `<ul className="lst-grid">`
 * whose inline style sets `grid-template-columns: repeat(4, minmax(0, 1fr))`; styles/app.css does the rest.
 */
export function ListingCard({ code, name, grade, listedPrice, district, defects, img, isNew, to, inCart, onAdd, addedLabel = "Đã có trong giỏ" }: ListingCardProps) {
  const label = inCart ? addedLabel : "Thêm vào giỏ";
  return (
    <li className="lcard">
      <div className="pic" style={{ aspectRatio: "4 / 3" }}>
        {img && <img alt={`${name} ${code}, ảnh ReFit chụp tại nhà người bán`} src={img} loading="lazy" />}
        <GradeStamp grade={grade} style={{ position: "absolute", top: "10px", left: "10px" }} />
        {isNew && <span className="lcard-new" style={{ position: "absolute", top: "10px", right: "10px", background: "#2CE69B", color: "#0E1635", fontSize: "12px", fontWeight: "800", padding: "3px 9px", borderRadius: "999px" }}>Mới lên sàn</span>}
      </div>
      <div className="lcard-body" style={{ padding: "14px", display: "flex", flexDirection: "column", gap: "6px", flex: "1" }}>
        <h3 className="lcard-name" style={{ margin: "0", fontSize: "16px", lineHeight: "1.3", fontWeight: "700" }}><Link className="lcard-link" to={to}>{name}</Link></h3>
        <span className="num lcard-price" style={{ fontSize: "20px", fontWeight: "800", color: "#0E1635", whiteSpace: "nowrap" }}>{vnd(listedPrice)}</span>
        <span style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "13px", color: "#4F5973" }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d="M12 21s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"></path><circle cx="12" cy="9" r="2.5"></circle></svg>
          <span>Người bán ở {district}</span>
        </span>
        <DefectsLine defects={defects} className="lcard-def" style={{ fontSize: "13px", fontWeight: "500" }} />
        <button type="button" className="btn btn-ghost btn-sm lcard-cart" aria-label={`${label}: ${name}`} disabled={inCart} onClick={onAdd} style={{ marginTop: "auto", alignSelf: "stretch", minHeight: "40px" }}>{label}</button>
      </div>
    </li>
  );
}

/** "Lỗi đã ghi nhận: …" in slate, or "Không có lỗi nào được ghi nhận" in jade. */
export function DefectsLine({ defects, className, style }: { defects: readonly string[]; className?: string; style?: CSSProperties }) {
  const none = defects.length === 0;
  return <span className={className} style={{ color: none ? "#006B46" : "#2D354C", ...style }}>{none ? "Không có lỗi nào được ghi nhận" : `Lỗi đã ghi nhận: ${defects.join("; ")}`}</span>;
}
