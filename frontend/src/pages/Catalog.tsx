import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { imageUrl } from "../api/client";
import { StoreLayout } from "../components/StoreLayout";
import { useErrorToast } from "../components/Toast";
import { vnd } from "../lib/format";
import { DISTRICTS } from "../lib/site";
import { cartIndex, comboItems, comboSource, useCartData, useCartWrite, useComboDetails, useCombos, type Combo, type ComboDetail, type Grade, type Group } from "./catalog/data";
import { Chip, defectColor, defectText, MiniGrade, PinIcon, ReturnIcon, ShopSeg, Tick } from "./catalog/parts";
import "./Catalog.css";

type ComboGroup = Extract<Group, "hoc_tap" | "sua_soan">;
type Sort = "new" | "asc" | "desc";

/** Key, active-filter label, group chip label. */
const GROUP_CHIPS: readonly [ComboGroup | "all", string, string][] = [["all", "Tất cả nhóm", "Tất cả"], ["hoc_tap", "Combo góc học tập", "Góc học tập"], ["sua_soan", "Combo góc sửa soạn", "Góc sửa soạn"]];
const SOURCES = [["all", "Tất cả nguồn"], ["refit", "ReFit ghép"], ["seller_set", "Nguyên bộ từ 1 người bán"]] as const;
const BUDGETS = [["all", "Mọi mức giá", 0, Infinity], ["lt1200", "Dưới 1.200.000 ₫", 0, 1_200_000], ["mid", "Từ 1.200.000 ₫ đến 1.500.000 ₫", 1_200_000, 1_500_000], ["gt1500", "Trên 1.500.000 ₫", 1_500_000, Infinity]] as const;
const GRADES = [["all", "Mọi hạng"], ["A", "Hạng A · Gần như mới"], ["B", "Hạng B · Có vết dùng nhẹ"], ["C", "Hạng C · Có lỗi nhỏ đã ghi nhận"]] as const;

interface Filters {
  source: (typeof SOURCES)[number][0];
  budget: (typeof BUDGETS)[number][0];
  grade: (typeof GRADES)[number][0];
  district: string;
}
const NO_FILTERS: Filters = { source: "all", budget: "all", grade: "all", district: "all" };

/** The worst grade in the combo; "C" sorts after "A". */
const worst = (c: Combo): Grade => [...c.grades].sort().pop() ?? "C";

function passes(c: Combo, f: Filters) {
  const [, , lo, hi] = BUDGETS.find((b) => b[0] === f.budget)!;
  return (f.source === "all" || c.source === f.source)
    && c.price >= lo && c.price < hi
    && (f.grade === "all" || worst(c) <= f.grade)
    && (f.district === "all" || c.districts.includes(f.district));
}

/** The newest go-live date among the combo's items, for "Mới lên sàn". */
const newest = (d: ComboDetail | undefined) => (d ? comboItems(d).map((l) => l.live_on ?? "").sort().pop() ?? "" : "");

export default function Catalog() {
  const combosQuery = useCombos();
  const combos = (combosQuery.data ?? []).filter((c) => c.buyable);
  const details = useComboDetails(combos.map((c) => c.code));
  useErrorToast(combosQuery.error ?? details.error);
  const cart = useCartData().data;
  const inCart = cartIndex(cart).combos;
  const write = useCartWrite();

  const [group, setGroup] = useState<ComboGroup | "all">("all");
  const [f, setF] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<Sort>("new");
  const [panel, setPanel] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const filterBtn = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    // Opening moves focus to the first filter; closing returns it to the Bộ lọc button.
    if (panel) panelRef.current?.querySelector("button")?.focus();
    else if (opened.current) filterBtn.current?.focus();
    opened.current = panel;
  }, [panel]);

  const inGroup = (c: Combo, g = group) => g === "all" || c.group === g;
  const pool = combos.filter((c) => passes(c, f));
  const sorters: Record<Sort, (a: Combo, b: Combo) => number> = {
    new: (a, b) => newest(details.byCode.get(b.code)).localeCompare(newest(details.byCode.get(a.code))),
    asc: (a, b) => a.price - b.price,
    desc: (a, b) => b.price - a.price,
  };
  const list = pool.filter((c) => inGroup(c)).sort(sorters[sort]);

  const set = (patch: Partial<Filters>) => setF((prev) => ({ ...prev, ...patch }));
  const countWith = (patch: Partial<Filters>) => combos.filter((c) => passes(c, { ...f, ...patch }) && inGroup(c)).length;
  const labelOf = (rows: readonly (readonly [string, string, ...unknown[]])[], k: string) => rows.find((r) => r[0] === k)![1];

  const active: { label: string; clear: () => void }[] = [];
  if (group !== "all") active.push({ label: labelOf(GROUP_CHIPS, group), clear: () => setGroup("all") });
  if (f.source !== "all") active.push({ label: labelOf(SOURCES, f.source), clear: () => set({ source: "all" }) });
  if (f.budget !== "all") active.push({ label: labelOf(BUDGETS, f.budget), clear: () => set({ budget: "all" }) });
  if (f.grade !== "all") active.push({ label: `Từ hạng ${f.grade}`, clear: () => set({ grade: "all" }) });
  if (f.district !== "all") active.push({ label: `Người bán ở ${f.district}`, clear: () => set({ district: "all" }) });
  const moreCount = active.length - (group !== "all" ? 1 : 0);
  const clearAll = () => { setGroup("all"); setF(NO_FILTERS); };
  const loading = combosQuery.isPending;

  return (
    <StoreLayout page="catalog" title="Combo đồ cũ đã kiểm định | Pre-loved ReFit">
      <main id="noi-dung">
        <section className="cat-top" aria-labelledby="cat-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "48px 24px 0" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "20px 40px", alignItems: "flex-end", justifyContent: "space-between" }}>
            <div style={{ maxWidth: "860px" }}>
              <h1 id="cat-h" style={{ margin: "0", fontSize: "clamp(34px, 4vw, 54px)", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.03em" }}>Combo đồ dùng cho góc nhỏ</h1>
              <p style={{ margin: "12px 0 0", fontSize: "17px", color: "#4F5973" }}>Mỗi combo có món cốt lõi và từ 3 món trở lên, đã kiểm định, làm sạch và chụp ảnh thật tại nhà người bán ở Hà Nội. Mọi combo đều Miễn phí giao.</p>
            </div>
            <ShopSeg current="combos" />
          </div>
          <div className="tools" style={{ display: "flex", flexWrap: "wrap", gap: "16px 24px", alignItems: "center", justifyContent: "space-between", marginTop: "40px" }}>
            <div role="group" aria-label="Nhóm combo" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {GROUP_CHIPS.map(([g, , label]) => <Chip key={g} label={label} count={pool.filter((c) => inGroup(c, g)).length} pressed={group === g} onClick={() => setGroup(g)} />)}
            </div>
            <div className="tools-right" style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
              <button ref={filterBtn} type="button" id="cat-filter-btn" className="btn btn-ghost" aria-expanded={panel} aria-controls="cat-panel" onClick={() => setPanel(!panel)} style={{ minHeight: "44px", padding: "0 16px" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"></path></svg>Bộ lọc<span className="flt-hint">Nguồn · Ngân sách · Hạng · Khu vực</span>
                {moreCount > 0 && <span className="num" style={{ minWidth: "22px", height: "22px", padding: "0 6px", borderRadius: "999px", background: "#1E3AC8", color: "#FFFFFF", fontSize: "12px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{moreCount}</span>}
              </button>
              <label style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "14px", fontWeight: "700" }}><span className="sort-label">Sắp xếp theo</span>
                <select className="field" aria-label="Chọn thứ tự sắp xếp combo" value={sort} onChange={(e) => setSort(e.target.value as Sort)} style={{ width: "210px", minHeight: "44px" }}>
                  <option value="new">Mới lên sàn</option>
                  <option value="asc">Giá thấp đến cao</option>
                  <option value="desc">Giá cao đến thấp</option>
                </select>
              </label>
            </div>
          </div>
          {panel && (
            <div ref={panelRef} id="cat-panel" role="region" aria-label="Bộ lọc combo" style={{ marginTop: "16px", background: "#E9EEF5", borderRadius: "20px", padding: "24px" }}>
              <div className="fpanel">
                <fieldset><legend>Nguồn combo</legend>
                  <div className="chips-wrap" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    {SOURCES.map(([v, label]) => <Chip key={v} label={label} count={countWith({ source: v })} pressed={f.source === v} onClick={() => set({ source: v })} />)}
                  </div>
                </fieldset>
                <fieldset><legend>Ngân sách</legend>
                  <div className="chips-wrap" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    {BUDGETS.map(([v, label]) => <Chip key={v} label={label} count={countWith({ budget: v })} pressed={f.budget === v} onClick={() => set({ budget: v })} />)}
                  </div>
                </fieldset>
                <fieldset><legend>Hạng kiểm định</legend>
                  <div className="chips-wrap" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    {GRADES.map(([v, label]) => <Chip key={v} label={label} count={countWith({ grade: v })} pressed={f.grade === v} onClick={() => set({ grade: v })} />)}
                  </div>
                  <p style={{ margin: "8px 0 0", fontSize: "13px", color: "#4F5973" }}>Mọi món trong combo đạt từ hạng này trở lên. <Link className="shop-link" to="/about#cham-hang">Cách chấm hạng</Link></p>
                </fieldset>
                <fieldset><legend>Khu vực người bán</legend>
                  <label htmlFor="cat-district" className="sr">Chọn quận của người bán</label>
                  <select id="cat-district" className="field" value={f.district} onChange={(e) => set({ district: e.target.value })} style={{ minHeight: "44px" }}>
                    <option value="all">Tất cả quận phục vụ</option>
                    {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <p style={{ margin: "8px 0 0", fontSize: "13px", color: "#4F5973" }}>Combo có ít nhất một món của người bán ở quận này.</p>
                </fieldset>
              </div>
              <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "12px", justifyContent: "flex-end", marginTop: "20px", paddingTop: "16px", borderTop: "1px solid #C3CEDF" }}>
                {moreCount > 0 && <button type="button" className="btn btn-text" onClick={() => setF(NO_FILTERS)}>Xóa bộ lọc</button>}
                <button type="button" className="btn btn-ink" onClick={() => setPanel(false)}>Xem {list.length} combo</button>
              </div>
            </div>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 16px", alignItems: "center", marginTop: "24px", minHeight: "40px" }}>
            <p aria-live="polite" style={{ margin: "0", fontSize: "15px", color: "#4F5973" }}>{loading ? "" : active.length ? `Tìm thấy ${list.length} combo phù hợp` : `Đang hiển thị ${list.length} combo`}</p>
            {active.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                {active.map((a) => (
                  <button key={a.label} type="button" className="chip" aria-label={`Xóa điều kiện lọc này: ${a.label}`} onClick={a.clear} style={{ background: "#FFFFFF", borderColor: "#C3CEDF", fontWeight: "700" }}>{a.label}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"></path></svg></button>
                ))}
                <button type="button" className="btn btn-text btn-sm" onClick={clearAll}>Xóa tất cả</button>
              </div>
            )}
          </div>
          {!loading && list.length === 0 && (
            <div style={{ marginTop: "20px", border: "1.5px dashed #C3CEDF", borderRadius: "16px", background: "#FFFFFF", padding: "56px 24px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
              <span style={{ width: "56px", height: "56px", borderRadius: "16px", background: "#E9EEF5", color: "#1E3AC8", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5M8 11h6"></path></svg></span>
              <h2 style={{ margin: "0", fontSize: "22px", fontWeight: "800" }}>Không có combo nào khớp với bộ lọc</h2>
              <p style={{ margin: "0", maxWidth: "520px", color: "#4F5973" }}>Mỗi món trên ReFit đều là đồ độc nhất đang chờ người mua. Bạn hãy bỏ bớt điều kiện lọc hoặc xem thêm các Món lẻ đang lên sàn.</p>
              <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "12px", justifyContent: "center", marginTop: "8px" }}><button type="button" className="btn btn-ink" onClick={clearAll}>Xóa toàn bộ bộ lọc</button><Link className="btn btn-ghost" to="/items">Xem Món lẻ</Link></div>
            </div>
          )}
          {list.length > 0 && (
            <ul aria-label="Danh sách combo" style={{ listStyle: "none", margin: "20px 0 0", padding: "0", display: "flex", flexDirection: "column", gap: "24px" }}>
              {list.map((c) => (
                <li key={c.code}>
                  <ComboRow combo={c} detail={details.byCode.get(c.code)} inCart={inCart.has(c.code)} busy={write.isPending}
                    onAdd={() => write.mutate({ write: { kind: "combo", code: c.code }, message: `Đã thêm combo ${c.name} vào giỏ hàng.` })} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section id="cach-ghep" aria-labelledby="how-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "56px 24px 0" }}>
          <div className="how-panel" style={{ background: "#E9EEF5", borderRadius: "20px", padding: "32px" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 24px", alignItems: "baseline", justifyContent: "space-between", marginBottom: "20px" }}>
              <h2 id="how-h" style={{ margin: "0", fontSize: "clamp(24px, 2.4vw, 30px)", lineHeight: "1.15", fontWeight: "800" }}>Cách ReFit ghép combo</h2>
              <Link className="btn btn-text" to="/about#kiem-dinh">Xem cách ReFit kiểm định từng món</Link>
            </div>
            <ul className="how-cols">
              <HowItem title="Hai nguồn combo minh bạch" text={"Combo \"Nguyên bộ từ 1 người bán\" đến từ cùng một chủ đồ, có thể gắn nhãn Chỉ bán cả bộ. Combo \"ReFit ghép\" kết hợp các món lẻ hợp nhau từ nhiều người bán tại Hà Nội."}><circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20a6.5 6.5 0 0 1 13 0"></path><path d="M16 4.5a3.5 3.5 0 0 1 0 7"></path><path d="M18.5 14.5A6.5 6.5 0 0 1 21.5 20"></path></HowItem>
              <HowItem title="Đổi món theo nhu cầu" text="Với combo ReFit ghép, bạn có thể đổi bất kỳ món nào sang món khác cùng loại hoặc bỏ bớt món phụ, miễn giữ món cốt lõi và đủ từ 3 món trở lên."><path d="M17 3l4 4-4 4"></path><path d="M21 7H9"></path><path d="M7 21l-4-4 4-4"></path><path d="M3 17h12"></path></HowItem>
              <HowItem title="Giá bằng tổng món lẻ và Miễn phí giao" text="Giá combo bằng đúng tổng giá niêm yết của từng món bên trong. Mọi đơn có combo được ReFit lấy hàng từ từng người bán và Miễn phí giao tận phòng cho bạn."><path d="M1 4h13v12H1z"></path><path d="M14 9h4l3 3v4h-7"></path><circle cx="5.5" cy="18.5" r="2"></circle><circle cx="17.5" cy="18.5" r="2"></circle></HowItem>
            </ul>
          </div>
        </section>

        <section aria-labelledby="steps-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "56px 24px 72px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "18px" }}>
            <div style={{ maxWidth: "760px" }}>
              <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Từ nhà người bán đến phòng bạn</p>
              <h2 id="steps-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Mỗi món trong combo đi qua 5 bước</h2>
              <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Đồ ở tại nhà người bán từ lúc kiểm định đến khi có đơn, rồi ReFit lấy hàng và giao thẳng cho bạn.</p>
            </div>
            <Link className="btn btn-text" to="/about#doi-tra">Xem chính sách Đổi trả 7 ngày</Link>
          </div>
          <ol className="svc" aria-label="Năm bước ReFit làm với mỗi món">
            <StepItem n={1} title="Kiểm định tại nhà người bán" text="Chấm hạng A/B/C theo 10 tiêu chí, ghi lại mọi lỗi lên tem."><path d="M3 11 12 4l9 7"></path><path d="M5 10v10h14V10"></path><path d="m9 15 2 2 4-4"></path></StepItem>
            <StepItem n={2} title="Làm sạch, không sửa" text="Lau, khử mùi. Món giữ đúng hiện trạng như trong ảnh."><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"></path></StepItem>
            <StepItem n={3} title="Chụp ảnh thật & tem QR" text="Ảnh toàn bộ, từng món và cận lỗi đã ghi nhận."><path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><circle cx="12" cy="13" r="3.5"></circle></StepItem>
            <StepItem n={4} title="Lấy hàng và giao tận phòng" text={`Combo Miễn phí giao. Món lẻ tính phí giao riêng theo giá tham khảo Be${cart ? ` (từ ${vnd(cart.delivery_from)}), miễn phí từ ${vnd(cart.free_delivery_from)}` : ""}.`}><path d="M2 6h12v10H2zM14 10h4l3 3v3h-7"></path><circle cx="6" cy="18" r="2"></circle><circle cx="17" cy="18" r="2"></circle></StepItem>
            <StepItem n={5} title="Đổi trả 7 ngày với lỗi ẩn" text="ReFit giữ tiền đến hết ngày thứ 7 rồi mới trả người bán."><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></StepItem>
          </ol>
        </section>
      </main>
    </StoreLayout>
  );
}

function ComboRow({ combo: c, detail, inCart, busy, onAdd }: { combo: Combo; detail: ComboDetail | undefined; inCart: boolean; busy: boolean; onAdd: () => void }) {
  const hid = `cb-${c.code}`;
  const source = comboSource(c, true);
  const items = detail ? comboItems(detail) : [];
  const groupName = c.group_name;
  const to = `/combos/${c.code}`;
  return (
    <article className="crow" aria-labelledby={hid}>
      <Link className="pic crow-pic" tabIndex={-1} aria-hidden="true" to={to}><img alt={c.source === "refit" ? `Ảnh chụp các món trong combo ${c.code} ${c.name}` : `Ảnh chụp nguyên bộ combo ${c.code} ${c.name}`} src={imageUrl(c.image_id)} /></Link>
      <div className="crow-body" style={{ padding: "26px 28px", display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 8px", alignItems: "center" }}><span className={`pill ${source.tone}`}>{c.source === "refit" ? `ReFit ghép · ${c.seller_count} người bán` : source.text}</span><span className="pill st-done">Miễn phí giao</span></div>
        <div>
          <h2 id={hid} className="crow-name" style={{ margin: "0", fontSize: "22px", lineHeight: "1.2", fontWeight: "800" }}><Link to={to}>{c.name}</Link></h2>
          <p className="num" style={{ margin: "4px 0 0", fontSize: "13px", color: "#4F5973" }}>{c.code} · {groupName} · {c.item_count} món đã kiểm định</p>
        </div>
        <ul className="crow-items" aria-label={`Các món trong combo ${c.name}`} style={{ listStyle: "none", margin: "0", padding: "0", fontSize: "15px" }}>
          {items.map((it) => (
            <li key={it.code}><MiniGrade grade={it.grade} style={{ marginTop: "3px" }} /><span style={{ flex: "1", minWidth: "0" }}><span style={{ display: "block" }}>{it.title}</span><span style={{ display: "block", fontSize: "13px", lineHeight: "1.4", color: defectColor(it.defects) }}>{defectText(it.defects)}</span></span><span className="num" style={{ color: "#4F5973", whiteSpace: "nowrap" }}>{vnd(it.listed_price)}</span></li>
          ))}
        </ul>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 18px", fontSize: "13px", color: "#4F5973", marginTop: "auto" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><PinIcon />Người bán ở {c.districts.join(", ")}</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontWeight: "700", color: "#1E3AC8" }}>
            {c.source === "refit"
              ? <><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d="M4 8h13l-3-3M20 16H7l3 3"></path></svg>Đổi hoặc bỏ món linh hoạt</>
              : <><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V8a4 4 0 0 1 8 0v3"></path></svg>Chỉ bán cả bộ</>}
          </span>
        </div>
      </div>
      <div className="crow-buy">
        <div>
          <span style={{ display: "block", fontSize: "13px", fontWeight: "700", color: "#4F5973" }}>Tổng giá niêm yết</span>
          <span className="num" style={{ display: "block", fontSize: "30px", lineHeight: "1.15", fontWeight: "800", color: "#1E3AC8", whiteSpace: "nowrap" }}>{vnd(c.price)}</span>
          <span style={{ display: "block", marginTop: "4px", fontSize: "13px", color: "#4F5973", maxWidth: "260px" }}>Đã gồm phí kiểm định, làm sạch và chụp ảnh của ReFit</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", marginTop: "8px", fontSize: "13px", fontWeight: "700", color: "#006B46" }}><ReturnIcon />Đổi trả 7 ngày với lỗi ẩn</span>
        </div>
        <div className="buy-acts" style={{ display: "flex", flexDirection: "column", gap: "6px", width: "100%" }}>
          <button type="button" className="btn btn-ink" aria-label={inCart ? `Combo ${c.name} đã có trong giỏ` : `Thêm combo ${c.name} vào giỏ`} disabled={inCart || busy} onClick={onAdd} style={{ width: "100%" }}>{inCart && <Tick color="currentColor" width="2.6" size={18} />}{inCart ? "Đã có trong giỏ" : "Thêm vào giỏ"}</button>
          <Link className="btn btn-ghost" to={to} aria-label={`Xem chi tiết combo ${c.name}`} style={{ width: "100%", minHeight: "44px" }}>Xem chi tiết</Link>
        </div>
      </div>
    </article>
  );
}

function HowItem({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <li style={{ display: "flex", gap: "14px", alignItems: "flex-start" }}><span className="how-ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg></span><div><h3 style={{ margin: "0 0 4px", fontSize: "17px", fontWeight: "800" }}>{title}</h3><p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>{text}</p></div></li>
  );
}

function StepItem({ n, title, text, children }: { n: number; title: string; text: string; children: ReactNode }) {
  return (
    <li><span className="svc-ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg><span className="svc-n" aria-hidden="true">{n}</span></span><div><h3 style={{ margin: "0", fontSize: "15px", fontWeight: "800", lineHeight: "1.3" }}>{title}</h3><p style={{ margin: "2px 0 0", fontSize: "13px", color: "#4F5973", lineHeight: "1.45" }}>{text}</p></div></li>
  );
}
