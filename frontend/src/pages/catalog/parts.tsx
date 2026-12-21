// Small pieces the buyer browse pages share.
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { GradeStamp } from "../../components/GradeStamp";
import { useListings, useCombos, type Grade } from "./data";

/** The jade or cobalt tick the design draws in lists. */
export function Tick({ color = "#006B46", width = "3", size = 16, style }: { color?: string; width?: string; size?: number; style?: CSSProperties }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={style}><path d="M20 6 9 17l-5-5"></path></svg>;
}

export function PinIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d="M12 21s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"></path><circle cx="12" cy="9" r="2.5"></circle></svg>;
}

export function ReturnIcon({ size = 16 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></svg>;
}

/** The small inline grade badge of item lists. */
export const MiniGrade = ({ grade, style }: { grade: Grade | null; style?: CSSProperties }) =>
  grade ? <GradeStamp grade={grade} small style={style} /> : null;

/** Combo / Món lẻ switch at the top of both shop pages, with live counts. */
export function ShopSeg({ current }: { current: "combos" | "items" }) {
  const combos = useCombos().data?.filter((c) => c.buyable).length;
  const items = useListings().data?.length;
  const num = { fontWeight: "500", opacity: ".85" };
  return (
    <nav className="seg shop-seg" aria-label="Chuyển danh mục mua sắm" style={{ background: "#E9EEF5" }}>
      <Link className="seg-btn" aria-current={current === "combos" ? "page" : undefined} to="/combos">Combo <span className="num" style={num}>{combos ?? ""}</span></Link>
      <Link className="seg-btn" aria-current={current === "items" ? "page" : undefined} to="/items">Món lẻ <span className="num" style={num}>{items ?? ""}</span></Link>
    </nav>
  );
}

/** A chip of a filter row: `aria-pressed`, label and an optional count. */
export function Chip({ label, count, pressed, onClick, aria, title }: { label: string; count?: number; pressed: boolean; onClick: () => void; aria?: string; title?: string }) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} aria-label={aria} title={title} onClick={onClick}>
      {label}{count !== undefined && <> <span className="num" style={{ opacity: ".75" }}>{count}</span></>}
    </button>
  );
}

/** "Lỗi đã ghi nhận: …" with the first letter of the defect kept as the API wrote it. */
export const defectText = (defects: readonly string[]) => (defects.length ? `Lỗi đã ghi nhận: ${defects.join("; ")}` : "Không có lỗi nào được ghi nhận");
export const defectColor = (defects: readonly string[]) => (defects.length ? "#2D354C" : "#006B46");
