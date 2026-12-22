import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { imageUrl } from "../api/client";
import { GradeStamp } from "../components/GradeStamp";
import { StoreLayout } from "../components/StoreLayout";
import { useErrorToast } from "../components/Toast";
import { vnd } from "../lib/format";
import { DISTRICTS } from "../lib/site";
import {
  byNewest, cartIndex, comboItems, comboSource, GROUPS, isNew, ITEM_TYPES, photoAlt, useCartData, useCartWrite, useComboDetails, useCombos, useListings,
  type Cart, type Grade, type Group, type ItemType, type Listing,
} from "./catalog/data";
import { Chip, PinIcon, ShopSeg, Tick } from "./catalog/parts";
import { BULKY_SURCHARGE } from "../lib/size";
import { shipHint } from "./cart/ship";
import "./Items.css";

type Sort = "new" | "asc" | "desc";
const GRADES: readonly [Grade, string][] = [["A", "Gần như mới, không lỗi"], ["B", "Có vết dùng nhẹ"], ["C", "Còn dùng tốt, có lỗi nhỏ đã ghi trên tem"]];
const PRICES = [
  ["u200", "Dưới 200.000 ₫", (p: number) => p < 200_000],
  ["m200", "200.000 – 400.000 ₫", (p: number) => p >= 200_000 && p <= 400_000],
  ["o400", "Trên 400.000 ₫", (p: number) => p > 400_000],
] as const;
type PriceId = (typeof PRICES)[number][0];
const SHADES = ["#1E3AC8", "#4A63D6", "#162CA1", "#6B82E0"];

interface Filters {
  group: Group | "all";
  type: ItemType | "";
  grade: Grade | "";
  price: PriceId | "";
  district: string;
}
const NO_FILTERS: Filters = { group: "all", type: "", grade: "", price: "", district: "" };
type Facet = Exclude<keyof Filters, "group"> | "group";

function matches(l: Listing, f: Filters, skip?: Facet) {
  const price = PRICES.find((p) => p[0] === f.price);
  return (skip === "group" || f.group === "all" || l.group === f.group)
    && (skip === "type" || !f.type || l.item_type === f.type)
    && (skip === "grade" || !f.grade || l.grade === f.grade)
    && (skip === "price" || !price || price[2](l.listed_price))
    && (skip === "district" || !f.district || l.district_name === f.district);
}

/** "1 lỗi đã ghi nhận · ngăn trên cùng hơi rít" or "Không lỗi", the card's short form. */
function shortDefects(defects: readonly string[]) {
  if (!defects.length) return "Không lỗi";
  const list = defects.map((d) => d.charAt(0).toLowerCase() + d.slice(1)).join("; ");
  return `${defects.length} lỗi đã ghi nhận · ${list}`;
}

export default function Items() {
  const listingsQuery = useListings();
  const all = listingsQuery.data ?? [];
  const combosQuery = useCombos();
  const crossSell = (combosQuery.data ?? []).filter((c) => c.buyable && c.source === "refit");
  const details = useComboDetails(crossSell.map((c) => c.code));
  useErrorToast(listingsQuery.error ?? combosQuery.error ?? details.error);
  const cart = useCartData().data;
  const inCart = cartIndex(cart).listings;
  const write = useCartWrite();

  const [f, setF] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<Sort>("new");
  const [more, setMore] = useState(false);
  const toggle = <K extends "type" | "grade" | "price" | "district">(key: K, v: Filters[K]) => setF((p) => ({ ...p, [key]: p[key] === v ? "" : v }));

  const sorters: Record<Sort, (a: Listing, b: Listing) => number> = { new: byNewest, asc: (a, b) => a.listed_price - b.listed_price, desc: (a, b) => b.listed_price - a.listed_price };
  const shown = all.filter((l) => matches(l, f)).sort(sorters[sort]);
  const countWhere = (skip: Facet, test: (l: Listing) => boolean) => all.filter((l) => test(l) && matches(l, f, skip)).length;

  const types = (Object.keys(ITEM_TYPES) as ItemType[])
    .map((id) => ({ id, count: countWhere("type", (l) => l.item_type === id) }))
    .filter((o) => o.count > 0 || f.type === o.id);
  const districts = DISTRICTS.filter((d) => all.some((l) => l.district_name === d));
  const active: { label: string; key: "type" | "price" | "district" }[] = [];
  if (f.type) active.push({ label: ITEM_TYPES[f.type].filter, key: "type" });
  if (f.price) active.push({ label: PRICES.find((p) => p[0] === f.price)![1], key: "price" });
  if (f.district) active.push({ label: f.district, key: "district" });
  const filtered = f.group !== "all" || !!f.grade || active.length > 0;
  const clearAll = () => setF(NO_FILTERS);
  const n = shown.length;
  const loading = listingsQuery.isPending;

  return (
    <StoreLayout page="items" title="Món lẻ đã kiểm định | Pre-loved ReFit">
      <main id="noi-dung">
        <section aria-labelledby="items-h" className="page-top" style={{ maxWidth: "1280px", margin: "0 auto", padding: "44px 24px 0" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "16px 40px", alignItems: "flex-end", justifyContent: "space-between" }}>
            <div style={{ maxWidth: "680px" }}>
              <h1 id="items-h" style={{ margin: "0", fontSize: "clamp(34px, 4vw, 54px)", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.02em" }}>Món lẻ đang lên sàn</h1>
              <p className="lead" style={{ margin: "10px 0 0", fontSize: "17px", color: "#4F5973" }}>Từng món đồ cũ duy nhất từ người bán tại Hà Nội, đã kiểm định, làm sạch, chụp ảnh thật và gắn Tem kiểm định QR.</p>
            </div>
            <ShopSeg current="items" />
          </div>
          <div className="toolbar" style={{ display: "flex", flexWrap: "wrap", gap: "12px 20px", alignItems: "center", justifyContent: "space-between", marginTop: "32px" }}>
            <div className="group-chips" role="group" aria-label="Nhóm đồ" style={{ display: "flex", flexWrap: "wrap", gap: "8px", flex: "0 1 auto", minWidth: "0" }}>
              {([["all", "Tất cả"], ...GROUPS] as const).map(([id, label]) => (
                <Chip key={id} label={label} count={countWhere("group", (l) => id === "all" || l.group === id)} pressed={f.group === id} onClick={() => setF((p) => ({ ...p, group: id, type: "" }))} />
              ))}
            </div>
            <div className="grade-chips" role="group" aria-labelledby="f-grade-q">
              <span id="f-grade-q" className="grade-lbl">Hạng</span>
              {GRADES.map(([id, hint]) => (
                <Chip key={id} label={id} title={hint} aria={`Hạng ${id}: ${hint}`} count={countWhere("grade", (l) => l.grade === id)} pressed={f.grade === id} onClick={() => toggle("grade", id)} />
              ))}
            </div>
            <div className="tool-right" style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center", marginLeft: "auto" }}>
              <button type="button" className="btn btn-ghost more-btn" aria-expanded={more} aria-controls="loc-them" onClick={() => setMore(!more)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"></path></svg>Lọc thêm{active.length > 0 && <span className="num more-count">{active.length}</span>}</button>
              <label className="sort" style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "14px", fontWeight: "700" }}><span className="sort-label">Sắp xếp theo</span>
                <select className="field" aria-label="Chọn thứ tự sắp xếp món lẻ" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                  <option value="new">Mới lên sàn</option>
                  <option value="asc">Giá thấp → cao</option>
                  <option value="desc">Giá cao → thấp</option>
                </select>
              </label>
            </div>
          </div>
          {more && (
            <div id="loc-them" className="facet-panel" role="region" aria-label="Bộ lọc món lẻ" style={{ marginTop: "16px", background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "22px 24px", display: "flex", flexDirection: "column", gap: "22px" }}>
              <div role="group" aria-labelledby="f-type">
                <p id="f-type" className="facet-h">Loại món</p>
                <div className="facet-chips">{types.map((o) => <Chip key={o.id} label={ITEM_TYPES[o.id].filter} count={o.count} pressed={f.type === o.id} onClick={() => toggle("type", o.id)} />)}</div>
              </div>
              <div className="facets" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "22px 32px" }}>
                <div role="group" aria-labelledby="f-price">
                  <p id="f-price" className="facet-h">Mức giá niêm yết</p>
                  <div className="facet-chips">{PRICES.map(([id, label]) => <Chip key={id} label={label} pressed={f.price === id} onClick={() => toggle("price", id)} />)}</div>
                </div>
                <div role="group" aria-labelledby="f-district">
                  <p id="f-district" className="facet-h">Khu vực người bán</p>
                  <div className="facet-chips">{districts.map((d) => <Chip key={d} label={d} pressed={f.district === d} onClick={() => toggle("district", d)} />)}</div>
                </div>
              </div>
              <div className="panel-foot" style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center", justifyContent: "space-between", paddingTop: "16px", borderTop: "1.5px solid #E9EEF5" }}>
                <button type="button" className="link-btn" onClick={clearAll}>Xóa bộ lọc</button>
                <button type="button" className="btn btn-ink" onClick={() => setMore(false)}>{n ? `Xem ${n} món` : "Đóng bộ lọc"}</button>
              </div>
            </div>
          )}
          {active.length > 0 && !more && (
            <div role="group" aria-label="Điều kiện lọc đang áp dụng" style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center", marginTop: "14px" }}>
              {active.map((a) => (
                <button key={a.key} type="button" className="x-chip" aria-label={`Xóa điều kiện lọc: ${a.label}`} onClick={() => setF((p) => ({ ...p, [a.key]: "" }))}>{a.label}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"></path></svg></button>
              ))}
              <button type="button" className="link-btn" onClick={clearAll}>Xóa bộ lọc</button>
            </div>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 24px", alignItems: "baseline", justifyContent: "space-between", margin: "24px 0 16px" }}>
            <p aria-live="polite" style={{ margin: "0", fontSize: "15px", fontWeight: "700" }}>{loading ? "" : filtered ? `Tìm thấy ${n} món lẻ phù hợp` : `Đang hiển thị ${n} món lẻ`}</p>
            <p className="ship-note" style={{ margin: "0", display: "flex", alignItems: "center", gap: "8px", fontSize: "14px", color: "#4F5973" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", color: "#1E3AC8" }}><path d="M2 6h12v10H2zM14 10h4l3 3v3h-7"></path><circle cx="6" cy="18" r="2"></circle><circle cx="17" cy="18" r="2"></circle></svg><span>{cart ? shipHint(cart.delivery_from, cart.free_delivery_from) : "Phí giao tính riêng theo giá tham khảo Be, miễn phí với combo."}</span></p>
          </div>
          {n > 0 && (
            <>
              <ul className="lst-grid" aria-label="Danh sách món lẻ" style={{ listStyle: "none", margin: "0", padding: "0", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "18px" }}>
                {shown.map((l) => (
                  <ItemCard key={l.code} listing={l} inCart={inCart.has(l.code)}
                    onAdd={() => write.mutate({ write: { kind: "listing", code: l.code }, message: "" })} />
                ))}
                <li className={`fill-tile d${n % 4} t${n % 3} m${n % 2}`} style={{ background: "#E9EEF5", borderRadius: "20px", padding: "24px", flexDirection: "column", justifyContent: "center", alignItems: "flex-start", gap: "10px", minWidth: "0" }}>
                  <span style={{ width: "44px", height: "44px", borderRadius: "12px", background: "#FFFFFF", color: "#006B46", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect><path d="M17.5 14v7M14 17.5h7"></path></svg></span>
                  <p style={{ margin: "0", fontSize: "19px", fontWeight: "800", lineHeight: "1.25" }}>Muốn đủ cả một góc?</p>
                  <p style={{ margin: "0", fontSize: "14px", color: "#2D354C", maxWidth: "460px" }}>Combo ghép sẵn bàn, ghế, đèn hoặc giá treo, gương. Có combo trong đơn, cả đơn được Miễn phí giao.</p>
                  <a className="btn btn-ghost btn-sm" href="#mua-kem-combo">Xem combo</a>
                </li>
              </ul>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 32px", alignItems: "flex-start", justifyContent: "space-between", marginTop: "20px" }}>
                <p style={{ margin: "0", fontSize: "14px", color: "#4F5973", flex: "1 1 320px" }}>Giá niêm yết đã gồm phí kiểm định, làm sạch và chụp ảnh của ReFit. Mỗi món chỉ có một chiếc và chỉ được giữ khi bạn đặt đơn.</p>
                <ul className="trust" aria-label="ReFit cam kết với người mua" style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexWrap: "wrap", gap: "6px 22px", fontSize: "14px", color: "#2D354C" }}>
                  <li><Tick width="2" style={{ flex: "none", marginTop: "3px" }} />Tem kiểm định QR trên từng món</li>
                  <li><Tick width="2" style={{ flex: "none", marginTop: "3px" }} />ReFit giữ tiền đến hết 7 ngày đổi trả</li>
                  <li><Tick width="2" style={{ flex: "none", marginTop: "3px" }} /><Link className="shop-link" to="/about#doi-tra">Đổi trả 7 ngày với lỗi ẩn</Link></li>
                </ul>
              </div>
            </>
          )}
          {!loading && n === 0 && (
            <div style={{ border: "1.5px dashed #C3CEDF", borderRadius: "16px", padding: "48px 24px", textAlign: "center", background: "#FFFFFF", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
              <span style={{ width: "56px", height: "56px", borderRadius: "999px", background: "#E9EEF5", color: "#1E3AC8", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg></span>
              <h2 style={{ margin: "0", fontSize: "22px", fontWeight: "800" }}>Không có món lẻ nào khớp với bộ lọc</h2>
              <p style={{ margin: "0", maxWidth: "480px", color: "#4F5973" }}>Mỗi món đồ trên ReFit chỉ có duy nhất một chiếc và cập nhật mới mỗi ngày. Bạn thử mở rộng bộ lọc hoặc xem các combo đang bán.</p>
              <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "12px", justifyContent: "center", marginTop: "6px" }}><button type="button" className="btn btn-ink" onClick={clearAll}>Xóa toàn bộ bộ lọc</button><Link className="btn btn-ghost" to="/combos">Xem Combo</Link></div>
            </div>
          )}
        </section>

        <section id="mua-kem-combo" aria-labelledby="combo-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "56px 24px 0" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "18px" }}>
            <div style={{ maxWidth: "760px" }}>
              <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Mua kèm combo</p>
              <h2 id="combo-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Có combo trong đơn, cả đơn Miễn phí giao</h2>
              <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Giá combo bằng đúng tổng giá niêm yết của từng món bên trong. Món có dòng “Có trong combo” cũng nằm trong một combo dưới đây.</p>
            </div>
            <Link className="btn btn-text" to="/combos">Xem tất cả combo</Link>
          </div>
          <div className="m-swipe" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "18px" }}>
            {crossSell.map((c) => {
              const d = details.byCode.get(c.code);
              const items = d ? comboItems(d) : [];
              const counts = (["A", "B", "C"] as const).map((g) => [g, items.filter((i) => i.grade === g).length] as const).filter(([, k]) => k > 0);
              const source = comboSource(c);
              return (
                <Link key={c.code} className="card-link xtile" to={`/combos/${c.code}`}>
                  <div className="pic"><img alt={`Combo ${c.code} ${c.name}: ${items.map((i) => i.title.toLowerCase()).join(", ")}`} src={imageUrl(c.image_id)} /></div>
                  <div className="xtile-body" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: "8px", minWidth: "0" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}><span className={`pill ${source.tone}`}>{source.text}</span><span className="pill st-done">Miễn phí giao</span></div>
                    <h3 style={{ margin: "0", fontSize: "19px", lineHeight: "1.25", fontWeight: "800" }}>{c.name}</h3>
                    <span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{c.code} · {c.item_count} món{counts.length ? ` · ${counts.map(([g, k]) => `${k} Hạng ${g}`).join(", ")}` : ""}</span>
                    <span className="num" style={{ marginTop: "auto", fontSize: "24px", fontWeight: "800", color: "#1E3AC8", whiteSpace: "nowrap" }}>{vnd(c.price)}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="help-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "56px 24px 72px" }}>
          <div className="help-wrap" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 2fr)", gap: "40px", alignItems: "start" }}>
            <div>
              <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Trước khi chọn món</p>
              <h2 id="help-h" style={{ margin: "0", fontSize: "clamp(24px, 2.4vw, 30px)", lineHeight: "1.15", fontWeight: "800" }}>Ba điều nên biết</h2>
            </div>
            <div style={{ borderBottom: "1.5px solid #D9E0EA" }}>
              <Help title="Hạng A, B, C khác nhau thế nào?">
                <p style={{ display: "flex", gap: "10px", alignItems: "baseline" }}><GradeStamp grade="A" small /><span>Gần như mới, không có lỗi nào được ghi nhận.</span></p>
                <p style={{ display: "flex", gap: "10px", alignItems: "baseline" }}><GradeStamp grade="B" small /><span>Có vết dùng nhẹ.</span></p>
                <p style={{ display: "flex", gap: "10px", alignItems: "baseline" }}><GradeStamp grade="C" small /><span>Còn dùng tốt, có lỗi ngoại hình hoặc chức năng nhỏ đã ghi trên tem và trong ảnh.</span></p>
                <p>Hạng do Kiểm định viên chấm tại nhà người bán. Mọi lỗi đã ghi nhận đều in trên Tem kiểm định QR. <Link className="shop-link" to="/about#cham-hang">Xem cách chấm hạng</Link></p>
              </Help>
              <Help title="Giá niêm yết, phí giao và thanh toán">
                <p>Giá niêm yết đã gồm phí kiểm định, làm sạch và chụp ảnh của ReFit. Bạn chỉ trả đúng giá này.</p>
                <p><strong>Phí giao tính riêng{cart && <>, từ <span className="num">{vnd(cart.delivery_from)}</span></>}.</strong> Mỗi người bán là một chuyến, tính theo giá tham khảo xe máy Be từ quận người bán đến quận của bạn. Món cồng kềnh (trên 20 kg hoặc có cạnh trên 60 cm) cộng thêm <span className="num">{vnd(BULKY_SURCHARGE)}</span>. ReFit lấy món tại nhà người bán, mang lên phòng và lắp lại phần đã tháo để chở.</p>
                {cart && <p><strong style={{ color: "#006B46" }}>Miễn phí từ <span className="num">{vnd(cart.free_delivery_from)}</span>.</strong> Tạm tính từ <span className="num">{vnd(cart.free_delivery_from)}</span> là cả đơn được Miễn phí giao, gộp được món của nhiều người bán.</p>}
                <p><strong style={{ color: "#006B46" }}>Miễn phí khi có combo.</strong> Mua kèm bất kỳ combo nào, cả đơn được Miễn phí giao. <Link className="shop-link" to="/combos">Xem Combo</Link></p>
                <p>Thanh toán chuyển khoản QR hoặc khi nhận hàng. ReFit giữ tiền đến hết 7 ngày đổi trả rồi mới chuyển cho người bán.</p>
                <p>Mỗi món là đồ độc nhất, số lượng 1 và chỉ được giữ khi bạn hoàn tất đặt đơn.</p>
              </Help>
              <Help title="Đổi trả 7 ngày với lỗi ẩn">
                <p>Trong 7 ngày từ khi nhận hàng, bạn có thể trả món có lỗi ẩn: lỗi kết cấu hoặc chức năng có từ trước, không ghi trên tem và không thấy trong ảnh, như khung nứt, mối mọt, đèn không sáng.</p>
                <p>ReFit trả lời trong 48 giờ. Nếu chấp nhận, ReFit lấy món về miễn phí và bạn chọn hoàn 100% hoặc đổi sang món khác.</p>
                <p><Link className="shop-link" to="/about#doi-tra">Đọc chính sách đổi trả</Link></p>
              </Help>
            </div>
          </div>
        </section>
        <div aria-live="polite" aria-label="Thông báo giỏ hàng">{cart && cart.count > 0 && <CartBar cart={cart} />}</div>
      </main>
    </StoreLayout>
  );
}

function ItemCard({ listing: l, inCart, onAdd }: { listing: Listing; inCart: boolean; onAdd: () => void }) {
  const label = inCart ? "Đã có trong giỏ" : "Thêm vào giỏ";
  return (
    <li className="lcard">
      <div className="pic" style={{ aspectRatio: "4 / 3" }}>
        <img alt={photoAlt(l)} src={imageUrl(l.image_id)} loading="lazy" />
        {l.grade && <GradeStamp grade={l.grade} style={{ position: "absolute", top: "10px", left: "10px" }} />}
        {isNew(l) && <span className="lcard-new" style={{ position: "absolute", top: "10px", right: "10px", background: "#2CE69B", color: "#0E1635", fontSize: "12px", fontWeight: "800", padding: "3px 9px", borderRadius: "999px" }}>Mới lên sàn</span>}
      </div>
      <div className="lcard-body" style={{ padding: "14px", display: "flex", flexDirection: "column", gap: "6px", flex: "1" }}>
        <h3 className="lcard-name" style={{ margin: "0", fontSize: "16px", lineHeight: "1.3", fontWeight: "700" }}><Link className="lcard-link" to={`/items/${l.code}`}>{l.title}</Link></h3>
        <span className="num lcard-price" style={{ fontSize: "20px", fontWeight: "800", color: "#0E1635", whiteSpace: "nowrap" }}>{vnd(l.listed_price)}</span>
        <span className="lcard-place" style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "13px", color: "#4F5973" }}><PinIcon /><span>Người bán ở {l.district_name}</span></span>
        <span className="lcard-def" style={{ fontSize: "13px", color: l.defects.length ? "#2D354C" : "#006B46", fontWeight: "500" }}>{shortDefects(l.defects)}</span>
        {l.combo_code && <span className="lcard-combo" style={{ fontSize: "13px", fontWeight: "700", color: "#1E3AC8" }}>Có trong combo {l.combo_code}</span>}
        <button type="button" className="btn btn-ghost btn-sm lcard-cart" aria-label={`${label}: ${l.title}`} disabled={inCart} onClick={onAdd} style={{ marginTop: "auto", alignSelf: "stretch", minHeight: "40px" }}>{label}</button>
      </div>
    </li>
  );
}

function Help({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="help">
      <summary>{title}<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg></summary>
      <div className="help-body">{children}</div>
    </details>
  );
}

/** The bar after the first add: lines, subtotal, delivery fee and the free-delivery meter, all from the cart API. */
function CartBar({ cart }: { cart: Cart }) {
  const free = cart.free_reason !== null;
  const gap = Math.max(0, cart.free_delivery_from - cart.subtotal);
  const scale = Math.max(cart.subtotal, cart.free_delivery_from);
  const color = free ? "#006B46" : "#2D354C";
  const shipText = free
    ? cart.free_reason === "combo" ? "Có combo trong đơn, cả đơn được Miễn phí giao" : `Đơn từ ${vnd(cart.free_delivery_from)} được Miễn phí giao`
    : `Thêm ${vnd(gap)} hoặc một combo để được Miễn phí giao`;
  const shipShort = free ? "Miễn phí giao" : `Còn ${vnd(gap)} để Miễn phí giao`;
  const segs = free ? [{ w: "100%", bg: "#008053" }] : cart.lines.map((l, i) => ({ w: `${((l.price / scale) * 100).toFixed(2)}%`, bg: SHADES[i % SHADES.length]! }));
  return (
    <div className="cartbar" role="region" aria-label="Giỏ hàng của bạn">
      <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "12px 24px calc(12px + env(safe-area-inset-bottom))", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px 24px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "14px", minWidth: "0", flex: "1 1 auto" }}>
          <span className="cart-ic" aria-hidden="true" style={{ width: "44px", height: "44px", flex: "none", borderRadius: "12px", background: "#E3F9EF", color: "#006B46", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Tick color="currentColor" width="2.4" size={22} /></span>
          <div style={{ minWidth: "0", flex: "1 1 auto" }}>
            <p className="cart-sum" style={{ margin: "0", fontSize: "15px", fontWeight: "800", lineHeight: "1.3" }}><span style={{ whiteSpace: "nowrap" }}>{cart.count} món trong giỏ</span><span className="cart-sep"> · </span><span className="num" style={{ whiteSpace: "nowrap" }}>Tạm tính {vnd(cart.subtotal)}</span><span className="cart-fee"> · <span className="num" style={{ whiteSpace: "nowrap", color }}>{free ? "Miễn phí giao" : cart.delivery_fee === null ? "Phí giao tính theo quận nhận" : `Phí giao ${vnd(cart.delivery_fee)}`}</span></span></p>
            <div className="meter" role="progressbar" aria-label={`Tiến độ tới mức Miễn phí giao ${vnd(cart.free_delivery_from)}`} aria-valuemin={0} aria-valuemax={cart.free_delivery_from} aria-valuenow={Math.min(cart.subtotal, cart.free_delivery_from)} aria-valuetext={shipText}>
              {segs.map((g, i) => <span key={i} style={{ width: g.w, background: g.bg }}></span>)}
            </div>
            <p className="ship-long" style={{ margin: "6px 0 0", fontSize: "13px", color, fontWeight: "700", lineHeight: "1.35" }}>{shipText}</p>
            <p className="ship-short" style={{ display: "none", margin: "4px 0 0", fontSize: "13px", color, fontWeight: "700", lineHeight: "1.35" }}>{shipShort}</p>
            <p className="cart-hint" style={{ margin: "2px 0 0", fontSize: "13px", color: "#4F5973", lineHeight: "1.35" }}>Món chỉ được giữ khi bạn đặt đơn. ReFit giữ tiền đến hết 7 ngày đổi trả.</p>
          </div>
        </div>
        <Link className="btn btn-ink" to="/cart" style={{ flex: "none" }}>Xem giỏ hàng<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg></Link>
      </div>
    </div>
  );
}
