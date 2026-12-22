import { useState } from "react";
import { Link } from "react-router";
import { imageUrl } from "../../api/client";
import { GradeStamp } from "../../components/GradeStamp";
import { useErrorToast, useToast } from "../../components/Toast";
import { defectPhoto } from "../../lib/photos";
import { vnd } from "../../lib/format";
import { cartIndex, comboSource, ITEM_TYPES, photoAlt, useCartData, useCartWrite, type ComboDetail, type Listing } from "../catalog/data";
import { defectColor, defectText, PinIcon, Tick } from "../catalog/parts";
import { configFromCodes, drop, initialConfig, restore, summarize, swap, undrop, type Config, type Row } from "./config";
import { BuyBar, Defects, DoneCard, Facts, Gallery, Journey, LABEL_PHOTO, LockFact, lowerFirst, Returns, TemSection, useScrolledPast, useTems, type Photo } from "./sections";

const joinVi = (a: readonly string[]) => (a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")} và ${a[a.length - 1]}`);
const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

export function ComboPage({ combo: c }: { combo: ComboDetail }) {
  const cart = useCartData().data;
  const line = cartIndex(cart).combos.get(c.code);
  const [picked, setPicked] = useState<Config | null>(null);
  const [swapOpen, setSwapOpen] = useState<number | null>(null);
  const toast = useToast();
  const write = useCartWrite();
  const [ctaRef, ctaGone] = useScrolledPast();

  const cfg = picked ?? (line ? configFromCodes(c, line.items.map((i) => i.code)) : initialConfig(c));
  const s = summarize(c, cfg);
  const flexible = c.source === "refit" && !c.whole_set_only;
  const tems = useTems(s.chosen);
  useErrorToast(tems.error);
  const inCart = !!line && sameSet(line.items.map((i) => i.code), s.chosen);
  const cantAdd = !s.complete || !c.buyable || write.isPending;
  const showCta = !inCart;

  const apply = (next: Config, message: string) => {
    setPicked(next);
    setSwapOpen(null);
    toast(message);
  };
  const addCart = () => {
    if (cantAdd) return;
    const message = `Đã thêm combo ${c.name} vào giỏ hàng.`;
    write.mutate(line
      ? { write: { kind: "patch", lineId: line.id, chosen: s.chosen }, message }
      : { write: { kind: "combo", code: c.code, chosen: s.custom ? s.chosen : undefined }, message });
  };

  const grades = (["A", "B", "C"] as const).map((g) => [g, s.live.filter((l) => l.grade === g).length] as const).filter(([, n]) => n > 0);
  const districts = [...new Set(s.live.map((l) => l.district_name))];
  const coreRows = s.rows.filter((r) => r.slot.core);
  const rule = [
    ...coreRows.map((r) => ({ ok: r.state === "live", text: `Có ${ITEM_TYPES[r.slot.listing.item_type].short.toLowerCase()}` })),
    { ok: s.live.length >= c.min_items, text: `${s.live.length} món · tối thiểu ${c.min_items}` },
  ];
  const coreNames = joinVi(coreRows.map((r) => ITEM_TYPES[r.slot.listing.item_type].short.toLowerCase()));

  const byCode = new Map(tems.list.map((t) => [t.code, t]));
  const photos: Photo[] = [
    { tab: "set", src: imageUrl(c.image_id), caption: `Ảnh tổng hợp ${s.live.length} món trong combo ${c.code} ${c.name}` },
    ...s.live.map((l): Photo => ({ tab: "items", src: imageUrl(l.image_id), caption: `${l.title} (${l.code}) · Hạng ${l.grade} · ${defectText(l.defects)}` })),
    ...s.live.flatMap((l) => {
      const t = byCode.get(l.code);
      const id = t && defectPhoto(t.photo_ids, t.photo_slots, t.defects.length > 0);
      return id ? [{ tab: "defects", src: imageUrl(id), caption: `Cận cảnh ${t.defects.map(lowerFirst).join("; ")} của ${l.title} (${l.code})` } satisfies Photo] : [];
    }),
    { tab: "label", src: LABEL_PHOTO, caption: "Tem kiểm định QR dán trên từng món trong combo" },
  ];
  const temShown = tems.list.find((t) => t.defects.length) ?? tems.list[0];
  const source = s.custom ? { text: "ReFit ghép · Đã tùy chỉnh", tone: "st-wait" } : comboSource(c, true);
  const sourceText = !s.custom && c.source === "refit" ? `ReFit ghép · ${c.seller_count} người bán` : source.text;

  return (
    <>
      <div className="wrap" style={{ paddingTop: "20px" }}>
        <nav aria-label="Đường dẫn trang" style={{ fontSize: "14px", color: "#4F5973", display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}><Link to="/" style={{ color: "#2D354C" }}>Trang chủ</Link><span aria-hidden="true">/</span><Link to="/combos" style={{ color: "#2D354C" }}>Combo</Link><span aria-hidden="true">/</span><span aria-current="page" style={{ color: "#0E1635", fontWeight: "700" }}>{c.name}</span></nav>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "32px 40px", marginTop: "18px", alignItems: "flex-start" }}>
          <Gallery itemSet={s.chosen.join()} photos={photos} sold={false} />
          <section aria-labelledby="p-title" style={{ flex: "2 1 400px", minWidth: "0" }}>
            <div className="buy">
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 8px", alignItems: "center" }}><span className="pill st-prep m-hide">{c.group_name}</span><span className={`pill ${source.tone}`}>{sourceText}</span><span className="pill st-done">Miễn phí giao</span></div>
                <div><span className="num" style={{ fontSize: "13px", fontWeight: "700", letterSpacing: "0.06em", color: "#4F5973" }}>{c.code} · {s.live.length} món</span>
                  <h1 id="p-title" style={{ margin: "2px 0 0", fontSize: "clamp(30px, 3vw, 42px)", lineHeight: "1.1", fontWeight: "800" }}>{c.name}</h1></div>
                <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
                  <div className="ava" aria-hidden="true">{s.live.map((l) => <span key={l.code}><img alt="" src={imageUrl(l.image_id)} /></span>)}</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
                    {grades.map(([g, n]) => <span key={g} style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "14px", fontWeight: "700" }}><GradeStamp grade={g} small />{n} món Hạng {g}</span>)}
                  </div>
                </div>
                <div style={{ borderTop: "1px solid #E9EEF5", paddingTop: "14px" }}>
                  <span style={{ fontSize: "14px", color: "#4F5973" }}>Tổng giá niêm yết</span>
                  <div className="num buy-price" aria-live="polite" style={{ fontSize: "40px", fontWeight: "800", lineHeight: "1.1", color: "#1E3AC8", whiteSpace: "nowrap" }}>{vnd(s.total)}</div>
                  <p style={{ margin: "4px 0 0", fontSize: "14px", color: "#4F5973" }}><span className="m-hide">Bằng tổng giá niêm yết của từng món. </span>Giá niêm yết {c.fee_note}.</p>
                </div>
                <div className="rule" aria-label="Điều kiện combo">
                  {rule.map((r) => (
                    <span key={r.text} className={r.ok ? "ok" : "no"}>{r.ok ? <Tick color="currentColor" size={14} /> : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"></path></svg>}{r.text}</span>
                  ))}
                </div>
              </div>
              {showCta && (
                <div ref={ctaRef} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <button type="button" className="btn btn-ink btn-lg" onClick={addCart} disabled={cantAdd} style={{ width: "100%" }}>Thêm combo vào giỏ</button>
                  {!s.complete && <p role="status" style={{ margin: "0", fontSize: "14px", fontWeight: "700", color: "#B91C2E" }}>Hãy chọn món thay trước khi thêm vào giỏ</p>}
                </div>
              )}
              {inCart && <DoneCard text={`Combo ${c.name} · ${s.live.length} món · ${vnd(s.total)}`} more={{ to: "/combos", label: "Xem combo khác" }} />}
              <Facts>
                <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 6h12v10H2zM14 10h4l3 3v3h-7"></path><circle cx="6" cy="18" r="2"></circle><circle cx="17" cy="18" r="2"></circle></svg><span><strong>Miễn phí giao tận phòng.</strong> ReFit lấy hàng từ người bán ở {joinVi(districts)} và giao một lượt đến phòng bạn.</span></li>
                <LockFact text="Từng món trong combo đều là đồ độc nhất và chỉ được giữ khi bạn hoàn tất đặt đơn." />
              </Facts>
            </div>
          </section>
        </div>
      </div>

      <section aria-labelledby="cfg-h" className="wrap" style={{ paddingTop: "56px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "18px" }}>
          <div style={{ maxWidth: "760px" }}>
            <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>{flexible ? "ReFit ghép · đổi hoặc bỏ món linh hoạt" : "Nguyên bộ từ 1 người bán · chỉ bán cả bộ"}</p>
            <h2 id="cfg-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Trong combo có gì</h2>
            <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>{flexible
              ? "Bạn có thể đổi món sang đồ cùng loại đang bán trên ReFit hoặc bỏ bớt món phụ, miễn giữ đủ món cốt lõi và từ 3 món trở lên."
              : "Các món đến từ cùng một người bán, được kiểm định cùng lúc và chỉ bán cả bộ."}</p>
          </div>
          {s.custom && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "2px" }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => apply(restore(c), "Đã khôi phục danh sách món gốc của combo.")}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></svg>Khôi phục combo gốc</button>
              <span style={{ fontSize: "13px", color: "#4F5973" }}>Bạn đã thay đổi cấu hình so với combo gốc.</span>
            </div>
          )}
        </div>
        <div className="cfg-grid cfg-head" aria-hidden="true"><span>Món đồ</span><span>Kích thước và chất liệu</span><span>Hạng</span><span>Lỗi đã ghi nhận</span><span>Khu vực người bán</span><span style={{ textAlign: "right" }}>Giá niêm yết</span><span>Tùy chọn</span></div>
        <ul className="cfg" aria-label={`Các món trong combo ${c.code}`} style={{ marginTop: "8px" }}>
          {s.rows.map((r) => (
            <SlotRow key={r.slot.position} row={r} flexible={flexible} open={swapOpen === r.slot.position}
              onToggle={() => setSwapOpen(swapOpen === r.slot.position ? null : r.slot.position)}
              onDrop={() => apply(drop(cfg, r.slot.position), `Đã bỏ ${r.listing.title} khỏi combo.`)}
              onUndrop={() => apply(undrop(cfg, r.slot.position), `Đã thêm lại ${r.listing.title} vào combo.`)}
              onChoose={(o) => {
                const next = swap(cfg, r.slot.position, o.code);
                apply(next, `Đã đổi sang ${o.title}. Tổng giá niêm yết mới là ${vnd(summarize(c, next).total)}.`);
              }} />
          ))}
        </ul>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", marginTop: "24px", alignItems: "stretch" }}>
          <div style={{ flex: "1 1 520px", minWidth: "0", background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px 22px" }}>
            <h3 style={{ margin: "0 0 6px", fontSize: "18px", fontWeight: "800" }}>Bạn trả bao nhiêu</h3>
            <dl className="calc-rows" aria-live="polite">
              {s.live.map((l) => (
                <div key={l.code} className="calc-row"><span className="pic calc-pic" aria-hidden="true"><img alt="" src={imageUrl(l.image_id)} /></span><dt>{l.title}<small className="num">{l.code} · Hạng {l.grade}</small></dt><dd className="num">{vnd(l.listed_price)}</dd></div>
              ))}
              <div className="calc-row"><span className="calc-op" aria-hidden="true">+</span><dt>Phí giao<small>Đơn có combo được Miễn phí giao</small></dt><dd style={{ color: "#006B46" }}>Miễn phí</dd></div>
              <div className="calc-row calc-total"><span className="calc-op" aria-hidden="true">=</span><dt>Tổng giá niêm yết<small>Đã gồm phí kiểm định, làm sạch và chụp ảnh của ReFit</small></dt><dd className="num">{vnd(s.total)}</dd></div>
            </dl>
          </div>
          <div style={{ flex: "1 1 360px", minWidth: "0", background: "#E9EEF5", borderRadius: "20px", padding: "22px", display: "flex", flexDirection: "column", gap: "14px" }}>
            <h3 style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}>Cách ReFit ghép combo</h3>
            <ul className="ck" style={{ fontSize: "14px" }}>
              <li><Tick /><span><strong>Món cốt lõi:</strong> {coreNames}, luôn có trong combo.</span></li>
              <li><Tick /><span><strong>Đổi món:</strong> sang món cùng loại đang bán, giá cập nhật theo món mới.</span></li>
              <li><Tick /><span><strong>Bỏ món:</strong> chỉ món kèm thêm, khi combo còn từ {c.min_items} món trở lên.</span></li>
            </ul>
            {showCta && <button type="button" className="btn btn-ink m-hide" onClick={addCart} disabled={cantAdd} style={{ width: "100%", marginTop: "auto" }}>Thêm combo vào giỏ</button>}
          </div>
        </div>
      </section>

      <Journey eyebrow={`Cả ${s.live.length} món đã qua 3 bước`} sold={false} />
      <Defects tems={tems.list} />
      <Returns />
      <TemSection tem={temShown} codes={tems.list} />
      {ctaGone && showCta && <BuyBar label="Tổng giá niêm yết" price={vnd(s.total)} delivery="Miễn phí giao" deliveryColor="#006B46" cta="Thêm combo vào giỏ" disabled={cantAdd} onAdd={addCart} />}
    </>
  );
}

function SlotRow({ row: r, flexible, open, onToggle, onDrop, onUndrop, onChoose }: { row: Row; flexible: boolean; open: boolean; onToggle: () => void; onDrop: () => void; onUndrop: () => void; onChoose: (l: Listing) => void }) {
  const l = r.listing;
  const type = ITEM_TYPES[l.item_type].short;
  const why = r.slot.core ? "Món cốt lõi, luôn có trong combo nên không bỏ được" : r.state === "live" && !r.canDrop ? "Combo cần giữ món lõi và ít nhất 3 món" : "";
  const opts = [r.slot.listing, ...r.slot.swaps].filter((o) => o.status === "live");
  const alts = opts.filter((o) => !(o.code === l.code && r.state === "live"));
  return (
    <li className={`cfg-grid cfg-row ${r.state === "sold" ? "is-sold " : r.state === "dropped" ? "is-dropped " : ""}${open ? "is-open" : ""}`}>
      <div className="c-item">
        <div className="pic c-pic"><img alt={photoAlt(l)} src={imageUrl(l.image_id)} /></div>
        <div style={{ minWidth: "0", display: "flex", flexDirection: "column", gap: "3px", alignItems: "flex-start" }}>
          <span className={`c-tag ${r.slot.core ? "core" : ""}`}>{r.slot.core ? "Cốt lõi" : "Kèm thêm"} · {type}</span>
          <strong style={{ fontSize: "15px", lineHeight: "1.3" }}>{l.title}</strong>
          <span className="num" style={{ fontSize: "12px", color: "#4F5973" }}>{l.code}</span>
        </div>
      </div>
      {r.state === "live" && (
        <>
          <span className="c-spec" style={{ color: "#2D354C" }}><span className="m-lab">Kích thước: </span>{l.size_material || "Đang cập nhật"}</span>
          <span className="c-grade">{l.grade && <GradeStamp grade={l.grade} />}</span>
          <span className="c-def" style={{ color: defectColor(l.defects), fontWeight: "500" }}><span className="m-lab">Lỗi đã ghi nhận: </span>{l.defects.length ? l.defects.join("; ") : "Không có lỗi nào được ghi nhận"}</span>
          <span className="c-dist" style={{ display: "flex", alignItems: "center", gap: "5px", color: "#4F5973" }}><PinIcon />Người bán ở {l.district_name}</span>
          <span className="c-price num" style={{ fontSize: "17px", fontWeight: "800", whiteSpace: "nowrap", textAlign: "right" }}>{vnd(l.listed_price)}</span>
          <div className="c-act">
            {flexible && <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open} onClick={onToggle}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h14l-3-3M20 17H6l3 3"></path></svg>Đổi món</button>}
            {flexible && !r.slot.core && <button type="button" className="btn btn-text btn-sm" onClick={onDrop} disabled={!r.canDrop} aria-label={`Bỏ ${l.title} khỏi combo`}>Bỏ món</button>}
            {flexible && why && <span className="c-why">{why}</span>}
          </div>
        </>
      )}
      {r.state === "sold" && (
        <div className="c-wide" style={{ display: "flex", flexWrap: "wrap", gap: "10px 16px", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ minWidth: "0", flex: "1 1 320px" }}><span className="pill" style={{ background: "#FCE8EA", color: "#B91C2E" }}>Đã bán · chọn món thay</span><p style={{ margin: "6px 0 0", fontSize: "14px", color: "#2D354C" }}>Món này vừa được bán lẻ. Hãy chọn món cùng loại thay thế để tiếp tục đặt combo.</p></div>
          {flexible && <button type="button" className="btn btn-ink btn-sm" aria-expanded={open} onClick={onToggle}>Chọn món thay</button>}
        </div>
      )}
      {r.state === "dropped" && (
        <div className="c-wide" style={{ display: "flex", flexWrap: "wrap", gap: "10px 16px", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: "14px", color: "#4F5973" }}>Đã bỏ khỏi combo · <s className="num">{vnd(l.listed_price)}</s></span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onUndrop}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>Thêm lại vào combo</button>
        </div>
      )}
      {open && (
        <div className="swap rise">
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px" }}>
            <div style={{ minWidth: "0", flex: "1 1 320px" }}><strong style={{ fontSize: "17px" }}>Chọn món thay thế · {type}</strong><p style={{ margin: "2px 0 0", fontSize: "14px", color: "#4F5973" }}>Chỉ hiển thị các món cùng loại đang mở bán trên ReFit. Tổng giá niêm yết sẽ tự động cập nhật.</p></div>
            <button type="button" className="icon-btn" aria-label="Đóng hộp chọn món thay" onClick={onToggle}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"></path></svg></button>
          </div>
          {alts.length > 0 ? (
            <div className="opts">
              {opts.map((o) => {
                const cur = o.code === l.code && r.state === "live";
                const d = o.listed_price - l.listed_price;
                const diff = cur ? "Món hiện tại" : d > 0 ? `+${vnd(d)} so với món hiện tại` : d < 0 ? `-${vnd(-d)} so với món hiện tại` : "Bằng giá món hiện tại";
                const diffColor = d > 0 && !cur ? "#B91C2E" : d < 0 && !cur ? "#006B46" : "#4F5973";
                return (
                  <div key={o.code} className={`opt ${cur ? "is-cur" : ""}`}>
                    <div className="pic" style={{ aspectRatio: "16 / 9" }}><img alt={photoAlt(o)} src={imageUrl(o.image_id)} />{o.grade && <GradeStamp grade={o.grade} style={{ position: "absolute", top: "10px", left: "10px" }} />}{cur && <span className="pill st-wait" style={{ position: "absolute", top: "10px", right: "10px" }}>Đang chọn</span>}</div>
                    <div style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: "4px", flex: "1" }}>
                      <strong style={{ fontSize: "15px", lineHeight: "1.3" }}>{o.title} <span className="num" style={{ fontWeight: "500", color: "#4F5973" }}>({o.code})</span></strong>
                      <span style={{ fontSize: "13px", color: "#4F5973" }}>Người bán ở {o.district_name}</span>
                      <span style={{ fontSize: "13px", color: defectColor(o.defects), fontWeight: "500" }}>{defectText(o.defects)}</span>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", alignItems: "baseline", marginTop: "4px" }}><span className="num" style={{ fontSize: "19px", fontWeight: "800" }}>{vnd(o.listed_price)}</span><span className="num" style={{ fontSize: "13px", fontWeight: "700", color: diffColor }}>{diff}</span></div>
                      {!cur && <button type="button" className="btn btn-ink btn-sm" onClick={() => onChoose(o)} style={{ marginTop: "8px" }}>Chọn món này</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ display: "flex", gap: "14px", alignItems: "center", background: "#E9EEF5", borderRadius: "14px", padding: "16px" }}><span style={{ width: "44px", height: "44px", borderRadius: "999px", background: "#FFFFFF", color: "#4F5973", display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg></span><div><strong style={{ display: "block", fontSize: "15px" }}>Hiện chưa có món cùng loại khác đang bán để đổi.</strong><Link className="shop-link" to="/items" style={{ fontSize: "14px" }}>Xem Món lẻ đang lên sàn</Link></div></div>
          )}
        </div>
      )}
    </li>
  );
}

