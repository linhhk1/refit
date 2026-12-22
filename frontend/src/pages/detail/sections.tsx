// Sections both Detail variants (combo and item) render: gallery, journey, defects with the inspection
// summary, the return policy, the tem and the phone buy bar.
import { useQueries } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { api, imageUrl } from "../../api/client";
import { GradeStamp } from "../../components/GradeStamp";
import { TemCard } from "../../components/TemCard";
import { defectPhoto } from "../../lib/photos";
import { LISTING_STATUS } from "../../lib/status";
import type { Tem } from "../catalog/data";
import { Tick } from "../catalog/parts";

// ---------- Gallery ----------

export type PhotoTab = "set" | "items" | "defects" | "label";
export interface Photo {
  tab: PhotoTab;
  src: string | undefined;
  caption: string;
  contain?: boolean;
}

const TABS: readonly [PhotoTab | "all", string][] = [["all", "Toàn bộ"], ["items", "Từng món"], ["defects", "Cận lỗi đã ghi nhận"], ["label", "Nhãn và kích thước"]];

/** The photo of the tem on an item, which every gallery ends with. */
export const LABEL_PHOTO = imageUrl("site-qr-scan");

/** `itemSet` names the items shown: a new set goes back to the first photo but keeps the tab. */
export function Gallery({ photos, sold, itemSet = "" }: { photos: readonly Photo[]; sold: boolean; itemSet?: string }) {
  const [tab, setTab] = useState<PhotoTab | "all">("all");
  const [picked, setPicked] = useState({ itemSet, at: 0 });
  const sel = picked.itemSet === itemSet ? picked.at : 0;
  const setSel = (at: number) => setPicked({ itemSet, at });
  const inTab = (t: PhotoTab | "all") => (t === "all" ? photos : photos.filter((p) => p.tab === t));
  const shown = inTab(tab);
  const i = Math.max(0, Math.min(sel, shown.length - 1));
  const photo = shown[i];
  const step = (d: number) => setSel((i + d + shown.length) % shown.length);
  return (
    <section aria-label="Thư viện ảnh thật do ReFit chụp" style={{ flex: "3 1 560px", minWidth: "0", display: "flex", flexDirection: "column", gap: "12px" }}>
      <div className="gal-tabs" role="group" aria-label="Loại ảnh" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
        {TABS.map(([id, label]) => (
          <button key={id} type="button" className="chip" aria-pressed={tab === id} onClick={() => { setTab(id); setSel(0); }}>{label} <span className="num" style={{ opacity: ".75" }}>{inTab(id).length}</span></button>
        ))}
      </div>
      <figure style={{ margin: "0", display: "flex", flexDirection: "column", gap: "10px" }}>
        <div className="pic gal-main">
          <span className="gal-badge"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><circle cx="12" cy="13" r="3.5"></circle></svg>Ảnh thật ReFit chụp khi kiểm định</span>
          {photo ? (
            <>
              <span className="gal-count num">{i + 1} / {shown.length}</span>
              <img className={photo.contain ? "fit-contain" : undefined} alt={photo.caption} src={photo.src} />
              {shown.length > 1 && (
                <>
                  <button type="button" className="gal-nav" aria-label="Xem ảnh trước" onClick={() => step(-1)} style={{ left: "12px" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"></path></svg></button>
                  <button type="button" className="gal-nav" aria-label="Xem ảnh tiếp theo" onClick={() => step(1)} style={{ right: "12px" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"></path></svg></button>
                </>
              )}
            </>
          ) : photos.length > 0 && (
            <div className="slot" style={{ background: "#E3F9EF", color: "#005236" }}><span className="done-ic" style={{ width: "64px", height: "64px" }}><Tick color="currentColor" width="2.6" size={30} /></span><strong style={{ fontSize: "20px" }}>Không có lỗi nào được ghi nhận</strong><span style={{ fontWeight: "500", fontSize: "15px", maxWidth: "360px" }}>Các món đang chọn không có vết lỗi nào cần chụp cận cảnh.</span></div>
          )}
          {sold && <span className="stamp gC gal-sold">Đã bán</span>}
        </div>
        {photo && <figcaption className="gal-cap" aria-live="polite" style={{ fontSize: "14px", color: "#2D354C", minHeight: "21px" }}>{photo.caption}</figcaption>}
      </figure>
      <div className="thumbs" role="group" aria-label="Chọn ảnh">
        {shown.map((p, k) => (
          <button key={k} type="button" className="thumb" aria-pressed={k === i} aria-label={`Xem ảnh ${k + 1}: ${p.caption}`} onClick={() => setSel(k)}><img alt="" src={p.src} />{p.tab === "defects" && <span className="thumb-tag">Lỗi</span>}</button>
        ))}
      </div>
    </section>
  );
}

// ---------- Tems of the items on the page ----------

/** The public tem of each code: checklist, defects, close-up photos and the inspector. */
export function useTems(codes: readonly string[]) {
  return useQueries({
    queries: codes.map((code) => ({ queryKey: ["tem", code], queryFn: () => api.get<Tem>(`/tem/${code}`) })),
    combine: (results) => ({ list: results.flatMap((r) => (r.data ? [r.data] : [])), error: results.find((r) => r.error)?.error ?? null }),
  });
}

export const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

// ---------- Buy box pieces ----------

export function Facts({ children }: { children: ReactNode }) {
  return (
    <ul className="facts">
      {children}
      <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></svg><span><strong>Đổi trả 7 ngày với lỗi ẩn.</strong> ReFit giữ tiền bạn thanh toán đến hết 7 ngày rồi mới trả người bán. <a className="shop-link" href="#doi-tra">Xem điều kiện</a></span></li>
    </ul>
  );
}

export const LockFact = ({ text }: { text: string }) => (
  <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg><span>{text}</span></li>
);

export function DoneCard({ text, more }: { text: string; more: { to: string; label: string } }) {
  return (
    <div className="done-card rise" role="status">
      <div style={{ display: "flex", gap: "12px", alignItems: "center" }}><span className="done-ic"><Tick color="currentColor" width="2.8" size={22} /></span><div><strong style={{ display: "block", fontSize: "17px", color: "#005236" }}>Đã có trong giỏ hàng</strong><span style={{ fontSize: "14px", color: "#0E1635" }}>{text}</span></div></div>
      <ol style={{ margin: "0", padding: "0", listStyle: "none", display: "flex", flexWrap: "wrap", gap: "6px", fontSize: "13px", fontWeight: "700" }}><li style={{ background: "#FFFFFF", borderRadius: "999px", padding: "4px 10px", color: "#005236" }}>Đã thêm vào giỏ</li><li style={{ background: "#FFFFFF", borderRadius: "999px", padding: "4px 10px", color: "#2D354C" }}>Chọn ngày giao</li><li style={{ background: "#FFFFFF", borderRadius: "999px", padding: "4px 10px", color: "#2D354C" }}>QR hoặc COD</li></ol>
      <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}><Link className="btn btn-ink" to="/cart" style={{ flex: "1 1 160px" }}>Xem giỏ hàng</Link><Link className="btn btn-ghost" to={more.to} style={{ flex: "1 1 160px" }}>{more.label}</Link></div>
    </div>
  );
}

/** True once the element has scrolled off the top, so phones get the bottom buy bar. */
export function useScrolledPast() {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setGone(!!e && !e.isIntersecting), { rootMargin: "0px 0px 100000px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [el]);
  return [setEl, gone] as const;
}

export function BuyBar({ label, price, delivery, deliveryColor, cta, disabled, onAdd }: { label: string; price: string; delivery: string; deliveryColor: string; cta: string; disabled: boolean; onAdd: () => void }) {
  return (
    <div className="buy-bar" role="region" aria-label="Thanh đặt mua">
      <div style={{ minWidth: "0" }}><div style={{ fontSize: "13px", color: "#2D354C" }}>{label} · <span style={{ color: deliveryColor, fontWeight: "700" }}>{delivery}</span></div><div className="num" style={{ fontSize: "19px", fontWeight: "800", whiteSpace: "nowrap", color: "#1E3AC8" }}>{price}</div></div>
      <button type="button" className="btn btn-ink" onClick={onAdd} disabled={disabled} style={{ flex: "none" }}>{cta}</button>
    </div>
  );
}

// ---------- Journey ----------

function JourneyDone({ img, alt, title, text }: { img: string; alt: string; title: string; text: string }) {
  return <li className="is-done"><span className="j-mark"><Tick color="currentColor" /></span><div className="pic j-pic"><img alt={alt} src={imageUrl(img)} /></div><div><span className="j-when" style={{ color: "#006B46" }}>Đã xong</span><strong style={{ display: "block", fontSize: "16px", lineHeight: "1.3" }}>{title}</strong><span style={{ fontSize: "14px", color: "#4F5973" }}>{text}</span></div></li>;
}

export function Journey({ eyebrow, sold }: { eyebrow: string; sold: boolean }) {
  return (
    <section aria-labelledby="jr-h" style={{ background: "#FFFFFF", borderTop: "1.5px solid #D9E0EA", borderBottom: "1.5px solid #D9E0EA", marginTop: "64px" }}>
      <div className="wrap" style={{ paddingTop: "40px", paddingBottom: "40px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "24px" }}>
          <div style={{ maxWidth: "760px" }}>
            <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>{eyebrow}</p>
            <h2 id="jr-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Hành trình từ nhà người bán đến phòng bạn</h2>
            <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Đồ ở tại nhà người bán đến khi có đơn. ReFit lấy hàng và giao thẳng cho bạn.</p>
          </div>
        </div>
        <ol className="journey">
          <JourneyDone img="site-inspect" alt="Kiểm định viên ReFit kiểm tra mối nối bàn học tại nhà người bán" title="Kiểm định tại nhà người bán" text="10 tiêu chí. Đồ hỏng kết cấu bị từ chối." />
          <JourneyDone img="site-clean" alt="Nhân viên ReFit lau sạch ghế gỗ bằng khăn và dung dịch nhẹ" title="Làm sạch, không sửa" text="Lau, khử mùi. Bạn nhận đúng hiện trạng nguyên bản." />
          <JourneyDone img="site-photo" alt="Nhân viên ReFit chụp ảnh gương toàn thân và giá treo trước tường trắng" title="Chụp ảnh thật & tem QR" text="Cận cảnh từng vết xước, tra cứu hạng trên tem." />
          <li className={sold ? "is-done" : "is-now"}><span className="j-mark">{sold ? <Tick color="currentColor" /> : "4"}</span><div className="j-ic"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11 12 4l9 7"></path><path d="M5 10v10h14V10"></path></svg>{sold ? "Đã bán" : "Đang bán"}</div><div><span className="j-when" style={{ color: sold ? "#006B46" : "#1E3AC8" }}>{sold ? "Đã xong" : "Bây giờ"}</span><strong style={{ display: "block", fontSize: "16px", lineHeight: "1.3" }}>Đang bán, đồ vẫn ở nhà người bán</strong><span style={{ fontSize: "14px", color: "#4F5973" }}>Chỉ được giữ khi bạn hoàn tất đặt đơn.</span></div></li>
          <li><span className="j-mark">5</span><div className="j-ic"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 6h12v10H2zM14 10h4l3 3v3h-7"></path><circle cx="6" cy="18" r="2"></circle><circle cx="17" cy="18" r="2"></circle></svg></div><div><span className="j-when" style={{ color: "#4F5973" }}>Sau khi đặt</span><strong style={{ display: "block", fontSize: "16px", lineHeight: "1.3" }}>Lấy hàng và giao tận phòng</strong><span style={{ fontSize: "14px", color: "#4F5973" }}>Mang lên phòng, lắp lại phần đã tháo để chở.</span></div></li>
          <li><span className="j-mark">6</span><div className="pic j-pic"><img alt="Người mua quét Tem kiểm định QR trên món đồ bằng điện thoại" src={LABEL_PHOTO} /></div><div><span className="j-when" style={{ color: "#4F5973" }}>7 ngày đầu</span><strong style={{ display: "block", fontSize: "16px", lineHeight: "1.3" }}>Đổi trả 7 ngày với lỗi ẩn</strong><span style={{ fontSize: "14px", color: "#4F5973" }}>ReFit giữ tiền đến hết hạn đổi trả rồi mới trả người bán.</span></div></li>
        </ol>
      </div>
    </section>
  );
}

// ---------- Defects + inspection summary ----------

const CELL = {
  pass: { cls: "ok", text: "Đạt", short: "Đạt" },
  defect: { cls: "noted", text: "Có lỗi đã ghi nhận", short: "Có lỗi" },
  fail: { cls: "noted", text: "Không đạt", short: "Không đạt" },
  na: { cls: "na", text: "—", short: "—", label: "Không áp dụng" },
  none: { cls: "na", text: "—", short: "—", label: "Chưa có kết quả" },
} as const;

export function Defects({ tems }: { tems: readonly Tem[] }) {
  const withDefects = tems.filter((t) => t.defects.length);
  const clean = tems.filter((t) => !t.defects.length);
  const criteria = tems[0]?.checklist.map((c) => c.criterion) ?? [];
  const inspectors = [...new Set(tems.map((t) => t.inspector_name).filter(Boolean))];
  return (
    <section aria-labelledby="def-h" className="wrap" style={{ paddingTop: "56px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "18px" }}>
        <div style={{ maxWidth: "760px" }}>
          <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Minh bạch hiện trạng</p>
          <h2 id="def-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Lỗi đã ghi nhận</h2>
          <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Mọi lỗi ngoại hình hoặc chức năng nhỏ được Kiểm định viên ghi nhận trực tiếp trên tem và chụp cận cảnh. Các lỗi này không thuộc phạm vi đổi trả.</p>
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 560px", minWidth: "0", display: "flex", flexDirection: "column", gap: "12px" }}>
          {withDefects.map((t) => {
            const close = defectPhoto(t.photo_ids, t.photo_slots, true);
            return (
              <div key={t.code} className="def-card">
                <div className="pic def-pic"><img alt={`Cận cảnh lỗi đã ghi nhận của ${t.title} ${t.code}`} src={imageUrl(close ?? t.photo_ids[0])} />{!close && <span className="def-ring" aria-hidden="true"></span>}</div>
                <div className="def-body" style={{ flex: "1 1 240px", minWidth: "0", display: "flex", flexDirection: "column", gap: "8px", padding: "6px 4px" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 10px", alignItems: "center" }}>{t.grade && <GradeStamp grade={t.grade} />}<span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{t.code}</span></div>
                  <strong style={{ fontSize: "18px", lineHeight: "1.3" }}>{t.title}</strong>
                  <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Lỗi đã ghi nhận: <strong style={{ color: "#0E1635" }}>{t.defects.map(lowerFirst).join("; ")}</strong></p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "auto" }}><span className="pill st-prep">Ghi trên tem</span><span className="pill st-prep">Chụp cận cảnh</span><span className="pill st-prep">Không thuộc phạm vi đổi trả</span></div>
                </div>
              </div>
            );
          })}
          {withDefects.length === 0 && tems.length > 0 && (
            <div style={{ display: "flex", gap: "14px", alignItems: "center", background: "#E3F9EF", borderRadius: "16px", padding: "20px" }}><span className="done-ic"><Tick color="currentColor" width="2.8" size={22} /></span><div><strong style={{ display: "block", fontSize: "17px", color: "#005236" }}>Không có lỗi nào được ghi nhận.</strong><span style={{ fontSize: "14px", color: "#0E1635" }}>Các món đang chọn đều đạt Hạng A hoặc không có vết lỗi cần ghi.</span></div></div>
          )}
          {clean.length > 0 && (
            <ul className="clean" aria-label="Món không có lỗi">
              {clean.map((t) => (
                <li key={t.code}><div className="pic"><img alt={`${t.title} ${t.code}`} src={imageUrl(t.photo_ids[0])} /></div><div style={{ minWidth: "0" }}><strong style={{ display: "block", fontSize: "14px", lineHeight: "1.3" }}>{t.title}</strong><span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "13px", color: "#006B46", fontWeight: "500" }}><Tick color="currentColor" size={14} />Không có lỗi nào được ghi nhận</span></div></li>
              ))}
            </ul>
          )}
        </div>
        {tems.length > 0 && (
          <div className="qc-panel" style={{ flex: "1 1 100%", minWidth: "0", background: "#E9EEF5", borderRadius: "20px", padding: "22px", display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 24px", alignItems: "flex-end", justifyContent: "space-between" }}>
              <div><h3 id="qc-h" style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>Tóm tắt kiểm định tại nhà người bán</h3><p style={{ margin: "4px 0 0", fontSize: "14px", color: "#4F5973" }}>Kiểm định viên {inspectors.join(", ")} · Đã làm sạch và khử mùi, không sửa kết cấu.</p></div>
              <Link className="shop-link" to="/about#kiem-dinh" style={{ fontSize: "14px", display: "inline-flex", alignItems: "center", minHeight: "32px" }}>Xem chi tiết 10 tiêu chí</Link>
            </div>
            <table className="qc" aria-labelledby="qc-h">
              <thead><tr>
                <th scope="col" style={{ width: "32%" }}>Tiêu chí</th>
                {tems.map((t) => <th key={t.code} scope="col"><span className="num q-long">{t.code}</span><span className="num q-short">{t.code.slice(3)}</span></th>)}
              </tr></thead>
              <tbody>
                {criteria.map((label) => (
                  <tr key={label}><th scope="row">{label}</th>
                    {tems.map((t) => {
                      const v = CELL[t.checklist.find((c) => c.criterion === label)?.result ?? "none"];
                      return <td key={t.code} className={v.cls}>{"label" in v ? <><span aria-hidden="true">—</span><span className="sr">{v.label}</span></> : <><span className="q-long">{v.text}</span><span className="q-short">{v.short}</span></>}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Đạt: không có vấn đề. Có lỗi đã ghi nhận: lỗi nhỏ đã ghi trên tem và trong ảnh. Dấu —: tiêu chí không áp dụng cho món này.</p>
          </div>
        )}
      </div>
    </section>
  );
}

// ---------- Returns ----------

const OK = (t: string) => <li key={t}><Tick />{t}</li>;
const NO = (t: string) => <li key={t}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#B91C2E" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"></path></svg>{t}</li>;

export function Returns() {
  return (
    <section className="on-red" id="doi-tra" aria-labelledby="rt-h" style={{ background: "#0E1635", color: "#FFFFFF", marginTop: "64px" }}>
      <div className="wrap" style={{ paddingTop: "56px", paddingBottom: "48px", display: "flex", flexDirection: "column", gap: "28px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ maxWidth: "760px" }}>
            <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#2CE69B" }}>Sau khi nhận hàng</p>
            <h2 id="rt-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Đổi trả 7 ngày với lỗi ẩn</h2>
            <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#D9E0EA" }}>Trong vòng 7 ngày kể từ ngày nhận hàng, bạn có quyền gửi yêu cầu đổi trả nếu phát hiện lỗi kết cấu hoặc lỗi chức năng có từ trước khi giao mà chưa được ghi trên Tem kiểm định QR hoặc ảnh chụp.</p>
          </div>
          <Link className="btn btn-ghost-white" to="/about#doi-tra">Đọc chi tiết chính sách đổi trả</Link>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", fontSize: "13px", fontWeight: "700", color: "#C3CEDF" }}><span>Ngày nhận hàng</span><span>Hết 7 ngày, ReFit trả tiền người bán</span></div>
          <div className="days" role="img" aria-label="7 ngày kể từ ngày nhận hàng để gửi yêu cầu đổi trả">{[1, 2, 3, 4, 5, 6, 7].map((d) => <span key={d}>{d}</span>)}</div>
          <p style={{ margin: "0", fontSize: "14px", color: "#D9E0EA" }}>Gửi yêu cầu kèm ảnh hoặc video từ trang Tem kiểm định QR, không cần tài khoản.</p>
        </div>
        <ol className="rt-steps">
          <li><span className="rt-n">1</span><div><strong style={{ display: "block", fontSize: "15px" }}>ReFit phản hồi trong 48 giờ</strong><span style={{ fontSize: "14px", color: "#4F5973" }}>So sánh với tem và ảnh chụp khi kiểm định.</span></div></li>
          <li><span className="rt-n">2</span><div><strong style={{ display: "block", fontSize: "15px" }}>Giao vận lấy hàng miễn phí</strong><span style={{ fontSize: "14px", color: "#4F5973" }}>Khi yêu cầu được chấp nhận.</span></div></li>
          <li><span className="rt-n">3</span><div><strong style={{ display: "block", fontSize: "15px" }}>Hoàn tiền 100% hoặc đổi món</strong><span style={{ fontSize: "14px", color: "#4F5973" }}>Bạn chọn, chênh lệch giá được tính lại.</span></div></li>
        </ol>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "16px" }}>
          <div style={{ background: "#FFFFFF", color: "#0E1635", borderRadius: "16px", padding: "20px" }}>
            <h3 style={{ margin: "0 0 12px", fontSize: "17px", fontWeight: "800", color: "#006B46" }}>Trường hợp được chấp nhận</h3>
            <ul className="ck">{["Khung nứt hoặc gãy", "Mối mọt đang ăn gỗ", "Ốc long không siết lại được", "Bàn gấp không khóa được chân", "Đèn không sáng"].map(OK)}</ul>
          </div>
          <div style={{ background: "#FFFFFF", color: "#0E1635", borderRadius: "16px", padding: "20px" }}>
            <h3 style={{ margin: "0 0 12px", fontSize: "17px", fontWeight: "800", color: "#B91C2E" }}>Trường hợp không áp dụng</h3>
            <ul className="ck">{["Lỗi đã ghi nhận trên tem hoặc thấy rõ trong ảnh", "Hư hỏng phát sinh sau khi nhận hàng", "Hao mòn thông thường", "Đổi ý không muốn dùng nữa"].map(NO)}</ul>
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------- Tem ----------

export function TemSection({ tem, codes }: { tem: Tem | undefined; codes?: readonly Tem[] }) {
  return (
    <section aria-labelledby="tem-h" className="wrap" style={{ paddingTop: "56px", paddingBottom: "72px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "32px 48px", alignItems: "center" }}>
        <div style={{ flex: "1 1 520px", minWidth: "0", display: "flex", flexDirection: "column", gap: "16px", alignItems: "flex-start" }}>
          <p style={{ margin: "0", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Tem kiểm định QR</p>
          <h2 id="tem-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Mỗi món đều có Tem kiểm định QR riêng</h2>
          <p style={{ margin: "0", fontSize: "16px", color: "#2D354C", maxWidth: "620px" }}>Quét mã trên đồ hoặc nhập mã món để xem biên bản kiểm định, Lỗi đã ghi nhận, ảnh chụp gốc và gửi yêu cầu đổi trả mà không cần đăng nhập.</p>
          <div className="pic tem-photo" style={{ aspectRatio: "2 / 1", width: "100%", maxWidth: "620px", borderRadius: "16px" }}><img alt="Người mua quét Tem kiểm định QR trên món đồ bằng điện thoại" src={LABEL_PHOTO} /></div>
          {codes ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", width: "100%" }}>
              <strong style={{ fontSize: "15px" }}>Tra cứu tem của các món trong combo</strong>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {codes.map((c) => (
                  <Link key={c.code} className="code-chip num" to={`/tem/${c.code}`} aria-label={`Xem Tem kiểm định QR của ${c.code} ${c.title}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M20 20h.01M17 17h3v3"></path></svg>{c.code}</Link>
                ))}
              </div>
            </div>
          ) : tem && <Link className="btn btn-ghost" to={`/tem/${tem.code}`}>Xem Tem kiểm định QR của {tem.code}</Link>}
        </div>
        {tem?.grade && tem.inspected_on && (
          <TemCard code={tem.code} name={tem.title} grade={tem.grade} listedPrice={tem.listed_price} district={tem.district_name} inspectedOn={tem.inspected_on} inspector={tem.inspector_name ?? ""}
            defects={tem.defects} size={tem.size_material} status={LISTING_STATUS.buyer[tem.status]} link={{ to: `/tem/${tem.code}`, label: "Xem trang Tem kiểm định QR" }} />
        )}
      </div>
    </section>
  );
}
