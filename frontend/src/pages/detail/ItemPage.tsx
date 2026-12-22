import { Link } from "react-router";
import { imageUrl } from "../../api/client";
import { GradeStamp } from "../../components/GradeStamp";
import { useErrorToast } from "../../components/Toast";
import { vnd } from "../../lib/format";
import { GRADE } from "../../lib/status";
import { cartIndex, comboItems, GROUPS, useCartData, useCartWrite, useCombo, type ListingDetail } from "../catalog/data";
import { PinIcon } from "../catalog/parts";
import { defectPhoto } from "../../lib/photos";
import { BULKY_SURCHARGE } from "../../lib/size";
import { BULKY_NOTE, shipHint } from "../cart/ship";
import { BuyBar, Defects, DoneCard, Facts, Gallery, Journey, LABEL_PHOTO, LockFact, lowerFirst, Returns, TemSection, useScrolledPast, useTems, type Photo } from "./sections";

export function ItemPage({ listing: l }: { listing: ListingDetail }) {
  const cart = useCartData().data;
  const inCart = cartIndex(cart).listings.has(l.code);
  const write = useCartWrite();
  const tems = useTems([l.code]);
  const tem = tems.list[0];
  const comboRef = l.combos[0];
  const comboQuery = useCombo(comboRef?.code);
  useErrorToast(tems.error ?? comboQuery.error);
  const [ctaRef, ctaGone] = useScrolledPast();

  const sold = l.status !== "live";
  const size = `${l.length_cm} × ${l.width_cm} × ${l.height_cm} cm`;
  const showCta = !inCart && !sold;
  const price = l.listed_price;
  const addCart = () => { if (!sold) write.mutate({ write: { kind: "listing", code: l.code }, message: `Đã thêm ${l.title} vào giỏ hàng.` }); };
  const group = GROUPS.find(([g]) => g === l.group)?.[1];

  const closeUp = defectPhoto(l.photo_ids, l.photo_slots, l.defects.length > 0);
  const photos: Photo[] = [
    ...l.photo_ids.slice(0, 1).map((id): Photo => ({ tab: "items", src: imageUrl(id), contain: true, caption: `Toàn cảnh ${l.title} (${l.code})` })),
    ...l.photo_ids.slice(1).map((id): Photo => (id === closeUp
      ? { tab: "defects", src: imageUrl(id), caption: `Cận cảnh Lỗi đã ghi nhận: ${l.defects.map(lowerFirst).join("; ")} (${l.code})` }
      : { tab: "items", src: imageUrl(id), caption: `${l.title} (${l.code})` })),
    { tab: "label", src: LABEL_PHOTO, caption: `Tem kiểm định QR của ${l.code}` },
  ];
  const combo = comboQuery.data;

  return (
    <>
      <div className="wrap" style={{ paddingTop: "20px" }}>
        <nav aria-label="Đường dẫn trang" style={{ fontSize: "14px", color: "#4F5973", display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}><Link to="/" style={{ color: "#2D354C" }}>Trang chủ</Link><span aria-hidden="true">/</span><Link to="/items" style={{ color: "#2D354C" }}>Món lẻ</Link><span aria-hidden="true">/</span><span aria-current="page" style={{ color: "#0E1635", fontWeight: "700" }}>{l.title}</span></nav>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "32px 40px", marginTop: "18px", alignItems: "flex-start" }}>
          <Gallery photos={photos} sold={sold} />
          <section aria-labelledby="p-title" style={{ flex: "2 1 400px", minWidth: "0" }}>
            <div className="buy">
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 8px", alignItems: "center" }}>{group && <span className="pill st-prep m-hide">{group}</span>}<span className="pill st-wait">Món lẻ · số lượng 1</span></div>
                <div><span className="num" style={{ fontSize: "13px", fontWeight: "700", letterSpacing: "0.06em", color: "#4F5973" }}>{l.code}</span>
                  <h1 id="p-title" style={{ margin: "2px 0 0", fontSize: "clamp(30px, 3vw, 42px)", lineHeight: "1.1", fontWeight: "800" }}>{l.title}</h1></div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "center" }}>
                  {l.grade && <GradeStamp grade={l.grade}>Hạng {l.grade} · {GRADE[l.grade].name}</GradeStamp>}
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "14px", color: "#4F5973" }}><PinIcon />Người bán ở {l.district_name}</span>
                </div>
                <div style={{ borderTop: "1px solid #E9EEF5", paddingTop: "14px" }}>
                  <span style={{ fontSize: "14px", color: "#4F5973" }}>Giá niêm yết</span>
                  <div className="num buy-price" style={{ fontSize: "40px", fontWeight: "800", lineHeight: "1.1", color: "#1E3AC8", whiteSpace: "nowrap" }}>{vnd(price)}</div>
                  <p style={{ margin: "4px 0 0", fontSize: "14px", color: "#4F5973" }}>{l.fee_note.charAt(0).toUpperCase() + l.fee_note.slice(1)}.</p>
                </div>
                {!sold && cart && (
                  <div style={{ background: "#E9EEF5", borderRadius: "14px", padding: "14px 16px", display: "flex", flexDirection: "column", gap: "10px" }}>
                    <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "1px" }}><path d="M2 6h12v10H2zM14 10h4l3 3v3h-7"></path><circle cx="6" cy="18" r="2"></circle><circle cx="17" cy="18" r="2"></circle></svg><div><strong style={{ display: "block", fontSize: "15px" }}>Giao hàng tận phòng tại Hà Nội</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>{shipHint(cart.delivery_from, cart.free_delivery_from)}</span>{l.bulky && <span style={{ display: "block", marginTop: "4px", fontSize: "14px", fontWeight: "700", color: "#0E1635" }}>{BULKY_NOTE}</span>}</div></div>
                    <div className="progress" role="progressbar" aria-label="Tiến tới mức Miễn phí giao" aria-valuemin={0} aria-valuemax={cart.free_delivery_from} aria-valuenow={Math.min(price, cart.free_delivery_from)}><span style={{ width: `${Math.min(100, Math.round((price / cart.free_delivery_from) * 100))}%` }}></span></div>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", fontSize: "13px" }}><span style={{ fontWeight: "700", color: "#0E1635" }}>{price >= cart.free_delivery_from ? "Đơn này được Miễn phí giao" : `Chỉ cần thêm ${vnd(cart.free_delivery_from - price)} trong giỏ hàng để được Miễn phí giao.`}</span><span className="num" style={{ color: "#4F5973", whiteSpace: "nowrap" }}>{vnd(cart.free_delivery_from)}</span></div>
                  </div>
                )}
                {comboRef && <a className="shop-link" href="#co-trong-combo" style={{ alignSelf: "flex-start", fontSize: "14px", display: "inline-flex", alignItems: "center", minHeight: "32px" }}>Có trong combo {comboRef.code} {comboRef.name}</a>}
              </div>
              {showCta && (
                <div ref={ctaRef} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <button type="button" className="btn btn-ink btn-lg" onClick={addCart} disabled={write.isPending} style={{ width: "100%" }}>Thêm vào giỏ</button>
                </div>
              )}
              {inCart && <DoneCard text={`${l.title} · ${vnd(price)}`} more={{ to: "/items", label: "Xem Món lẻ khác" }} />}
              {sold && (
                <div style={{ border: "2px dashed #C3CEDF", borderRadius: "14px", padding: "20px", display: "flex", flexDirection: "column", gap: "10px", alignItems: "flex-start", background: "#F8F9FB" }}>
                  <span className="stamp gC">Đã bán</span>
                  <strong style={{ fontSize: "18px" }}>Món này đã bán</strong>
                  <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Sản phẩm {l.code} đã có người mua. Bạn có thể xem các món lẻ khác đang lên sàn.</p>
                  <Link className="btn btn-ink" to="/items">Xem Món lẻ khác</Link>
                </div>
              )}
              <Facts><LockFact text="Số lượng 1 · món duy nhất. Sản phẩm chỉ được giữ khi bạn hoàn tất đặt đơn." /></Facts>
            </div>
          </section>
        </div>
      </div>

      <section aria-labelledby="spec-h" className="wrap" style={{ paddingTop: "56px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "stretch" }}>
          <div style={{ flex: "1 1 520px", minWidth: "0", display: "flex", flexDirection: "column", gap: "16px" }}>
            <div><p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>{l.code}</p><h2 id="spec-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Thông tin món đồ</h2></div>
            <div className="spec-box">
              {l.description && <p className="spec-desc">{l.description}</p>}
              <dl className="spec-tiles">
                <div><dt>Kích thước (dài × rộng × cao)</dt><dd className="num">{size}</dd></div>
                <div><dt>Cân nặng</dt><dd className="num">{l.weight_kg.toLocaleString("vi-VN")} kg{l.bulky && " · hàng cồng kềnh"}</dd></div>
                {l.material && <div><dt>Chất liệu</dt><dd>{l.material}</dd></div>}
                {l.grade && <div><dt>Hạng kiểm định</dt><dd>Hạng {l.grade} · {GRADE[l.grade].name}</dd></div>}
                <div><dt>Khu vực người bán</dt><dd>{l.district_name}, Hà Nội</dd></div>
              </dl>
            </div>
          </div>
          {comboRef && combo && (
            <div id="co-trong-combo" style={{ flex: "1 1 400px", minWidth: "0", background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", overflow: "hidden", display: "flex", flexDirection: "column" }}>
              <div className="pic" style={{ aspectRatio: "16 / 9" }}><img alt={`Combo ${combo.code} ${combo.name}: ${comboItems(combo).map((i) => i.title.toLowerCase()).join(", ")}`} src={imageUrl(combo.image_id)} /><span className="pill st-done" style={{ position: "absolute", top: "12px", left: "12px" }}>Miễn phí giao</span></div>
              <div style={{ padding: "18px 20px 20px", display: "flex", flexDirection: "column", gap: "12px", flex: "1" }}>
                <h3 style={{ margin: "0", fontSize: "19px", lineHeight: "1.25", fontWeight: "800" }}>Món này đang có trong {combo.group_name}</h3>
                <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>{l.code} được ReFit ghép trong combo {combo.code} {combo.name} gồm {combo.item_count} món, tổng giá niêm yết {vnd(combo.price)} và được Miễn phí giao.</p>
                <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "8px" }}>
                  {comboItems(combo).map((i) => {
                    const me = i.code === l.code;
                    return (
                      <li key={i.code} style={{ minWidth: "0", display: "flex", flexDirection: "column", gap: "4px" }}><div className="pic" style={{ aspectRatio: "1 / 1", borderRadius: "10px", boxShadow: me ? "0 0 0 3px #1E3AC8" : "none" }}><img alt={`${i.title} ${i.code}`} src={imageUrl(i.image_id)} /></div><span style={{ fontSize: "12px", lineHeight: "1.3", fontWeight: me ? "800" : "500" }}>{me ? "Món này" : i.title}</span><span className="num" style={{ fontSize: "12px", color: "#4F5973" }}>{vnd(i.listed_price)}</span></li>
                    );
                  })}
                </ul>
                <Link className="btn btn-ghost" to={`/combos/${combo.code}`} style={{ marginTop: "auto" }}>Xem combo {combo.code}</Link>
              </div>
            </div>
          )}
        </div>
      </section>

      <Journey eyebrow={`${l.code} đã qua 3 bước`} sold={sold} />
      <Defects tems={tem ? [tem] : []} />
      <Returns />
      <TemSection tem={tem} />
      {ctaGone && showCta && <BuyBar label="Giá niêm yết" price={vnd(price)} delivery={cart ? `Phí giao từ ${vnd(cart.delivery_from + (l.bulky ? BULKY_SURCHARGE : 0))}` : "Phí giao tính riêng"} deliveryColor="#2D354C" cta="Thêm vào giỏ" disabled={write.isPending} onAdd={addCart} />}
    </>
  );
}
