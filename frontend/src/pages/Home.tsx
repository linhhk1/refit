import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { api, imageUrl } from "../api/client";
import { GradeStamp } from "../components/GradeStamp";
import { ListingCard } from "../components/ListingCard";
import { StoreLayout } from "../components/StoreLayout";
import { TemCard } from "../components/TemCard";
import { useErrorToast } from "../components/Toast";
import { vnd } from "../lib/format";
import { LISTING_STATUS } from "../lib/status";
import {
  byNewest, cartIndex, comboItems, comboSource, GROUPS, isNew, useCartData, useCartWrite, useComboDetails, useCombos, useListings,
  type Combo, type ComboDetail, type Grade, type Group, type Listing, type Tem,
} from "./catalog/data";
import { feeQuote, LOW_PCT } from "../lib/fee";
import { Chip, defectColor, defectText, MiniGrade, Tick } from "./catalog/parts";
import "./Home.css";

/** The listing whose tem the home page shows as a sample. */
const SAMPLE_TEM = "RF-KS-0170";
/** One real listing per grade for the grade explainer; any live listing of the grade stands in if one is gone. */
const GRADE_EXAMPLES: Record<Grade, string> = { A: "RF-GH-0192", B: "RF-GH-0151", C: "RF-BH-0188" };
const PRESETS = [140_000, 200_000, 600_000];
const NEW_SHOWN = 8;

const GRADE_COPY: Record<Grade, [string, string]> = {
  A: ["Gần như mới", "Không có lỗi nào được ghi nhận về ngoại hình lẫn công năng."],
  B: ["Có vết dùng nhẹ", "Dùng ổn định, có 1–2 vết xước hoặc ố nhẹ bề mặt đã chụp rõ trong ảnh."],
  C: ["Còn dùng tốt, có lỗi nhỏ", "Kết cấu chắc chắn, có vết trầy hoặc lỗi chức năng nhỏ được ghi cụ thể trên tem và trong ảnh."],
};

const QC_LIST = ["Khung chịu lực", "Mối mọt, ẩm mốc", "Ốc vít, mối nối", "Độ cân bằng", "Bản lề, ray, chốt gấp", "Bề mặt", "Gương, cạnh sắc", "Đèn, bộ phận điện", "Làm sạch, khử mùi", "Đủ bộ phận"];

const HERO_TILES: { group: Group; title: string; core: string; extra: string; alt: string }[] = [
  { group: "hoc_tap", title: "Combo góc học tập", core: "Bàn học hoặc bàn làm việc + Ghế", extra: "Đèn bàn, kệ hoặc tủ sách tháo lắp được", alt: "Combo góc học tập: bàn, ghế, đèn bàn và kệ sách đặt cạnh nhau" },
  { group: "sua_soan", title: "Combo góc sửa soạn", core: "Giá hoặc cây treo quần áo + Gương toàn thân", extra: "Kệ để giày, gương nhỏ để bàn, ghế xếp nhỏ gọn", alt: "Combo góc sửa soạn: giá treo, gương toàn thân, kệ giày và gương để bàn" },
];

const ARROW = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>;

export default function Home() {
  const listingsQuery = useListings();
  const combosQuery = useCombos();
  const temQuery = useQuery({ queryKey: ["tem", SAMPLE_TEM], queryFn: () => api.get<Tem>(`/tem/${SAMPLE_TEM}`) });
  const cart = useCartData().data;
  const combos = (combosQuery.data ?? []).filter((c) => c.buyable);
  const details = useComboDetails(combos.map((c) => c.code));
  useErrorToast(listingsQuery.error ?? combosQuery.error ?? details.error);
  const listings = [...(listingsQuery.data ?? [])].sort(byNewest);
  const inCart = cartIndex(cart).listings;
  const write = useCartWrite();

  const [group, setGroup] = useState<Group | "all">("all");
  const [price, setPrice] = useState(600_000);
  const [late, setLate] = useState(false);
  const q = feeQuote(price, late);

  const shown = group === "all" ? listings.slice(0, NEW_SHOWN) : listings.filter((l) => l.group === group);
  const filters: { id: Group | "all"; label: string; count: number }[] = [
    { id: "all", label: "Tất cả", count: listings.length },
    ...GROUPS.map(([id, label]) => ({ id, label, count: listings.filter((l) => l.group === id).length })),
  ];
  const example = (g: Grade) => listings.find((l) => l.code === GRADE_EXAMPLES[g]) ?? listings.find((l) => l.grade === g);
  const tem = temQuery.data;

  return (
    <StoreLayout page="home" title="Pre-loved ReFit — Mua bán đồ nội thất cũ có kiểm định tại Hà Nội">
      <main id="noi-dung">
        <section className="on-red" aria-labelledby="hero-h" style={{ background: "#0E1635", color: "#FFFFFF" }}>
          <div className="hero-grid" style={{ maxWidth: "1280px", margin: "0 auto", padding: "48px 24px 28px", display: "grid", gridTemplateColumns: "minmax(0, 1.08fr) minmax(0, 1fr)", gap: "40px", alignItems: "center" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "18px", alignItems: "flex-start", minWidth: "0" }}>
              <p style={{ margin: "0", fontSize: "15px", fontWeight: "800", color: "#2CE69B" }}>Sàn đồ nội thất cũ có kiểm định tại Hà Nội</p>
              <h1 id="hero-h" style={{ margin: "0", fontSize: "clamp(34px, 4vw, 54px)", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.03em" }}>Đồ cũ dùng tốt, kiểm định tận nhà và ghi rõ từng vết xước</h1>
              <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.55", maxWidth: "560px", color: "#E9EEF5" }}>ReFit kết nối người cần bán và người cần mua bàn ghế, giá treo, gương, kệ cho phòng nhỏ. Mỗi món được kiểm tra, làm sạch, chụp ảnh thật và dán Tem kiểm định QR trước khi lên sàn.</p>
              <nav aria-label="Mua theo nhóm đồ" className="entries" style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "4px" }}>
                <Link className="entry" to="/combos"><span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10h18M5 10v10M19 10v10M9 14h6"></path><path d="M14 10V5h4"></path></svg></span>Góc học tập <small>bàn, ghế, đèn, kệ</small></Link>
                <Link className="entry" to="/combos"><span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 21V4M20 21V4M4 6h16"></path><path d="M9 6v4M15 6v5"></path></svg></span>Góc sửa soạn <small>giá treo, gương, kệ giày</small></Link>
                <Link className="entry" to="/items"><span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"></rect><path d="M4 12h16M10 8h4M10 16h4"></path></svg></span>Đồ nhỏ gọn <small>bàn gấp, tủ nhựa, hộp</small></Link>
              </nav>
              <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "4px" }}>
                <Link className="btn btn-mint btn-lg" to="/combos">Xem combo<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg></Link>
                <Link className="btn btn-ghost-white btn-lg" to="/sell">Đăng bán đồ</Link>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
              {HERO_TILES.map((t) => {
                const inGroup = combos.filter((c) => c.group === t.group);
                if (!inGroup.length) return null;
                const from = Math.min(...inGroup.map((c) => c.price));
                return (
                  <Link key={t.group} className="combo-tile" to="/combos">
                    <div className="pic"><img alt={t.alt} src={imageUrl(inGroup[0]!.image_id)} /></div>
                    <div className="tile-body" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: "8px", minWidth: "0" }}>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 10px", alignItems: "center" }}><h2 style={{ margin: "0", fontSize: "20px", lineHeight: "1.2", fontWeight: "800" }}>{t.title}</h2><span className="pill st-done">Miễn phí giao</span></div>
                      <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}><strong style={{ color: "#0E1635" }}>Món chính:</strong> {t.core}</p>
                      <p className="tile-extra" style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}><strong style={{ color: "#0E1635" }}>Đi kèm:</strong> {t.extra}</p>
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: "4px 12px", marginTop: "auto" }}>
                        <span style={{ fontSize: "13px", color: "#4F5973" }}>Giá niêm yết từ <span className="num" style={{ fontSize: "22px", fontWeight: "800", color: "#1E3AC8", whiteSpace: "nowrap" }}>{vnd(from)}</span></span>
                        <span className="go" style={{ display: "inline-flex", alignItems: "center", gap: "4px", color: "#1E3AC8", fontWeight: "700", fontSize: "14px" }}>Xem bộ{ARROW}</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
          <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "0 24px 32px" }}>
            <ul className="facts" aria-label="Thông tin tóm tắt dịch vụ ReFit" style={{ listStyle: "none", margin: "0", padding: "18px 0 0", borderTop: "1px solid rgba(255,255,255,.2)", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "0 16px" }}>
              {[["8 quận", "Phục vụ tại nội thành Hà Nội"], ["10 tiêu chí", "Kiểm định tại nhà trước khi đăng"], ["14 ngày", "Cam kết bán hàng cho người bán"], ["7 ngày", "Đổi trả miễn phí với lỗi ẩn"]].map(([n, t], i) => (
                <li key={n} style={{ padding: "4px 16px 4px 0", borderRight: i < 3 ? "1px solid rgba(255,255,255,.2)" : undefined }}><span className="num" style={{ display: "block", fontSize: "24px", fontWeight: "800", color: "#2CE69B", lineHeight: "1.2" }}>{n}</span><span style={{ fontSize: "14px", color: "#D9E0EA" }}>{t}</span></li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="svc-h" style={{ background: "#FFFFFF", borderBottom: "1.5px solid #D9E0EA" }}>
          <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "0 24px" }}>
            <h2 id="svc-h" className="sr">ReFit làm gì cho mỗi món đồ trên sàn</h2>
            <ul className="svc">
              <SvcItem title="Kiểm định tại nhà người bán" text="10 tiêu chí. Đồ hỏng kết cấu bị từ chối, không thu phí."><path d="M3 11 12 4l9 7"></path><path d="M5 10v10h14V10"></path><path d="m9 15 2 2 4-4"></path></SvcItem>
              <SvcItem title="Làm sạch, không sửa" text="Lau, khử mùi. Bạn nhận đúng hiện trạng nguyên bản."><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"></path></SvcItem>
              <SvcItem title="Chụp ảnh thật & tem QR" text="Cận cảnh từng vết xước, tra cứu hạng trên tem."><path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><circle cx="12" cy="13" r="3.5"></circle></SvcItem>
              <SvcItem title="Lấy hàng và giao tận phòng" text="Mang lên phòng, lắp lại phần đã tháo để chở."><path d="M2 6h12v10H2zM14 10h4l3 3v3h-7"></path><circle cx="6" cy="18" r="2"></circle><circle cx="17" cy="18" r="2"></circle></SvcItem>
              <SvcItem title="Đổi trả 7 ngày với lỗi ẩn" text="Phản hồi trong 48 giờ, lấy lại miễn phí."><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></SvcItem>
            </ul>
          </div>
        </section>

        <section aria-labelledby="new-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "56px 24px 0" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "18px" }}>
            <div style={{ maxWidth: "720px" }}>
              <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Mỗi món chỉ có một chiếc</p>
              <h2 id="new-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Mới lên sàn</h2>
              <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Giá niêm yết đã gồm phí kiểm định, làm sạch và chụp ảnh của ReFit.</p>
            </div>
            <Link className="btn btn-text" to="/items">Xem tất cả Món lẻ</Link>
          </div>
          <div role="group" aria-label="Lọc theo nhóm đồ" style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "18px" }}>
            {filters.map((f) => <Chip key={f.id} label={f.label} count={f.count} pressed={group === f.id} onClick={() => setGroup(f.id)} />)}
          </div>
          {shown.length > 0 ? (
            <ul className="lst-grid" aria-label="Danh sách món lẻ mới lên sàn" style={{ listStyle: "none", margin: "0", padding: "0", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "18px" }}>
              {shown.map((l) => (
                <ListingCard key={l.code} code={l.code} name={l.title} grade={l.grade ?? "C"} listedPrice={l.listed_price} district={l.district_name} defects={l.defects} img={imageUrl(l.image_id)} isNew={isNew(l)} to={`/items/${l.code}`}
                  inCart={inCart.has(l.code)} addedLabel="Đã thêm vào giỏ"
                  onAdd={() => write.mutate({ write: { kind: "listing", code: l.code }, message: "Đã thêm vào giỏ hàng. Món đồ chỉ được giữ khi bạn hoàn tất đặt đơn." })} />
              ))}
            </ul>
          ) : listingsQuery.isPending ? null : (
            <div style={{ border: "1.5px dashed #C3CEDF", borderRadius: "16px", padding: "32px", textAlign: "center", background: "#FFFFFF" }}><h3 style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}>Hiện chưa có món mới lên sàn</h3><p style={{ margin: "6px auto 0", maxWidth: "520px", fontSize: "14px", color: "#4F5973" }}>Các món đồ mới sẽ hiển thị ngay khi Kiểm định viên hoàn tất kiểm tra và người bán xác nhận giá.</p></div>
          )}
        </section>

        <section aria-labelledby="combo-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "56px 24px 0" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "18px" }}>
            <div style={{ maxWidth: "760px" }}>
              <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Mua trọn góc gọn gàng</p>
              <h2 id="combo-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Combo đang bán</h2>
              <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Giá combo bằng tổng giá niêm yết các món bên trong. Với combo ReFit ghép, bạn có thể đổi món cùng loại hoặc bỏ bớt món phụ miễn còn đủ món chính và từ 3 món trở lên.</p>
            </div>
            <Link className="btn btn-text" to="/combos">Xem tất cả combo</Link>
          </div>
          <div className="m-swipe" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "18px" }}>
            {combos.map((c) => <ComboCard key={c.code} combo={c} detail={details.byCode.get(c.code)} />)}
          </div>
          <div className="buy-box" style={{ marginTop: "40px", padding: "24px 28px", border: "1.5px solid #D9E0EA", borderRadius: "16px", background: "#FFFFFF" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 24px", alignItems: "baseline", justifyContent: "space-between", marginBottom: "18px" }}><h3 style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>Mua trên ReFit thế nào</h3><Link className="btn btn-text" to="/about#cach-hoat-dong">Xem chi tiết cho người mua</Link></div>
            <ol className="steps buy-steps" aria-label="Quy trình 4 bước cho người mua" style={{ fontSize: "14px" }}>
              <Step title="Chọn combo hoặc Món lẻ" text="Xem ảnh thật, hạng A/B/C và mục Lỗi đã ghi nhận." />
              <Step title="Đặt đơn, chọn khung giờ giao" text={cart ? `Phí giao tính riêng theo giá tham khảo Be (từ ${vnd(cart.delivery_from)}), miễn phí với combo hoặc đơn từ ${vnd(cart.free_delivery_from)}.` : "Phí giao tính riêng theo giá tham khảo Be, miễn phí với combo."} />
              <Step title="Nhận đồ tại phòng, kiểm tra tem" text="Chuyển khoản QR hoặc tiền mặt khi nhận." />
              <Step title="An tâm trong 7 ngày đầu" text="ReFit giữ tiền đến hết hạn đổi trả lỗi ẩn." />
            </ol>
          </div>
        </section>

        <section className="on-red sell-band" aria-labelledby="sell-h" style={{ background: "#0E1635", color: "#FFFFFF", marginTop: "64px" }}>
          <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "56px 24px 48px", display: "flex", flexWrap: "wrap", gap: "32px 48px", alignItems: "stretch" }}>
            <div style={{ flex: "1 1 560px", minWidth: "0", display: "flex", flexDirection: "column", gap: "16px", alignItems: "flex-start" }}>
              <p style={{ margin: "0", fontSize: "14px", fontWeight: "800", color: "#2CE69B" }}>Dành cho người sắp chuyển phòng hoặc dọn lại góc làm việc</p>
              <h2 id="sell-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 42px)", lineHeight: "1.12", fontWeight: "800" }}>Đăng bán đồ cũ với cam kết bán trong 14 ngày</h2>
              <p style={{ margin: "0", fontSize: "17px", color: "#D9E0EA", maxWidth: "640px" }}>Bạn tự đặt giá, đồ để tại nhà cho đến khi bán được. Nếu món đồ bán ra từ ngày 15 trở đi, ReFit tự động giảm 30% hoa hồng và cộng phần chênh lệch đó cho bạn.</p>
              <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "8px", fontSize: "15px" }}>
                {["Hoa hồng ReFit rõ ràng: 15% (giá đến 200.000 ₫) hoặc 20% (trên 200.000 ₫), chỉ trừ khi món đã bán.", "Kiểm định tại nhà không đạt sẽ từ chối đăng và không thu bất kỳ khoản phí nào.", "Bạn có thể rút tin miễn phí bất cứ lúc nào khi chưa có người đặt mua."].map((t) => (
                  <li key={t} style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}><Tick color="#2CE69B" width="2.6" size={18} style={{ flex: "none", marginTop: "3px" }} /><span>{t}</span></li>
                ))}
              </ul>
              <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "8px" }}><Link className="btn btn-mint btn-lg" to="/sell">Đăng bán ngay</Link><Link className="btn btn-ghost-white btn-lg" to="/about#phi">Xem biểu phí & cam kết</Link></div>
              <div className="pic sell-photo" style={{ aspectRatio: "2 / 1", width: "100%", borderRadius: "16px", marginTop: "8px" }}><img alt="Người bán đang đóng thùng chuyển nhà, bàn học, ghế và kệ giày chờ ReFit đến kiểm định" src={imageUrl("site-seller")} /></div>
            </div>
            <div style={{ flex: "1 1 380px", minWidth: "0", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div className="calc" role="group" aria-labelledby="calc-h">
                <div><h3 id="calc-h" style={{ margin: "0", fontSize: "20px", lineHeight: "1.25", fontWeight: "800" }}>Bạn nhận được bao nhiêu</h3><p style={{ margin: "4px 0 0", fontSize: "14px", color: "#4F5973" }}>Bạn tự đặt giá. ReFit chỉ trừ hoa hồng theo một công thức duy nhất.</p></div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 20px" }}>
                  <fieldset><legend>Giá bạn đặt</legend><div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                    {PRESETS.map((p) => <button key={p} type="button" className="chip num" aria-pressed={price === p} onClick={() => setPrice(p)}>{vnd(p)}</button>)}
                  </div></fieldset>
                  <fieldset><legend>Món bán được</legend><div className="seg" style={{ background: "#E9EEF5" }}>
                    <button type="button" className="seg-btn" aria-pressed={!late} onClick={() => setLate(false)}>Trong 14 ngày</button><button type="button" className="seg-btn" aria-pressed={late} onClick={() => setLate(true)}>Từ ngày 15</button>
                  </div></fieldset>
                </div>
                <div aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                  <dl className="calc-rows">
                    <div className="calc-row"><span className="calc-op" aria-hidden="true" style={{ background: "transparent" }}></span><dt>Giá bạn đặt<small>Bạn tự đặt</small></dt><dd className="num">{vnd(price)}</dd></div>
                    <div className="calc-row"><span className="calc-op" aria-hidden="true">−</span>
                      {late
                        ? <><dt>Hoa hồng ReFit ({q.pct}%)<small>Giảm 30% khi bán từ ngày 15</small></dt><dd className="num"><s>{vnd(q.commission)}</s>{vnd(q.charged)}</dd></>
                        : <><dt>Hoa hồng ReFit ({q.pct}%)<small>{q.pct === LOW_PCT ? "Giá đến 200.000 ₫" : "Giá trên 200.000 ₫"}</small></dt><dd className="num">{vnd(q.commission)}</dd></>}
                    </div>
                    <div className="calc-row calc-total"><span className="calc-op" aria-hidden="true">=</span><dt>Bạn nhận được<small>Sau 7 ngày đổi trả của người mua</small></dt><dd className="num">{vnd(q.receive)}</dd></div>
                  </dl>
                  {late
                    ? <p className="calc-get">Bán từ ngày 15: bạn nhận <span className="num">{vnd(q.receive)}</span> (giảm 30% hoa hồng).</p>
                    : <p className="calc-get">Giá đăng trên web <span className="num">{vnd(q.listed)}</span>, giữ nguyên cả khi hoa hồng giảm.</p>}
                </div>
                <p style={{ margin: "0", fontSize: "13px", color: "#4F5973" }}>Giá đăng trên web cao hơn giá bạn đặt một chút; phần này người mua trả, không trừ vào tiền của bạn. Phí giao cũng tính riêng cho người mua.</p>
              </div>
            </div>
            <div style={{ flex: "1 1 100%", minWidth: "0", paddingTop: "28px", borderTop: "1px solid rgba(255,255,255,.2)" }}>
              <h3 style={{ margin: "0 0 16px", fontSize: "18px", fontWeight: "800" }}>5 bước để đăng bán</h3>
              <ol className="steps sell-steps" aria-label="Quy trình 5 bước cho người bán" style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: "14px 24px", fontSize: "14px" }}>
                <Step dark title="Đăng bán và đặt lịch" text="Nhập giá bạn đặt, kích thước và ảnh từng món, chọn khung giờ Kiểm định viên đến nhà." />
                <Step dark title="ReFit xác nhận lịch" text="Qua Zalo hoặc điện thoại." />
                <Step dark title="Kiểm định và làm sạch tại nhà" text="Chụp ảnh, dán Tem kiểm định QR. Đồ vẫn ở nhà bạn." />
                <Step dark title="Xem kết quả và đồng ý phí" text="Tin lên sàn, đồng hồ 14 ngày bắt đầu." />
                <Step dark title="ReFit lấy hàng, bạn nhận tiền" text="Hết 7 ngày đổi trả của người mua, ReFit chuyển khoản trong 24 giờ." />
              </ol>
            </div>
          </div>
        </section>

        <section aria-labelledby="grade-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "72px 24px 0" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "28px" }}>
            <div style={{ maxWidth: "760px" }}>
              <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Minh bạch hiện trạng</p>
              <h2 id="grade-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Phân hạng rõ ràng và Tem kiểm định QR</h2>
              <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Thay vì mô tả chung chung như còn mới hay dùng tốt, mỗi món được chấm hạng theo bảng tiêu chí cố định và ghi rõ mọi vết lỗi lên tem.</p>
            </div>
            <Link className="btn btn-text" to="/about#cham-hang">Cách ReFit chấm hạng</Link>
          </div>
          <div className="grades">
            {(["A", "B", "C"] as const).map((g) => {
              const ex = example(g);
              return (
                <div key={g} className="grade"><GradeStamp grade={g} large style={{ alignSelf: "flex-start" }} /><h3>{GRADE_COPY[g][0]}</h3><p>{GRADE_COPY[g][1]}</p>
                  {ex && <GradeExample listing={ex} />}
                </div>
              );
            })}
          </div>
          <div className="proof">
            <div className="qc">
              <div className="pic"><img alt="Kiểm định viên ReFit kiểm tra mối nối bàn học gỗ sồi tại nhà người bán" src={imageUrl("site-inspect")} /></div>
              <div className="qc-body">
                <h3 style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>10 tiêu chí kiểm định tại nhà</h3>
                <p style={{ margin: "0", fontSize: "15px", color: "#4F5973" }}>Có ít nhất một tiêu chí không đạt về kết cấu, mối mọt hoặc an toàn thì món đó bị từ chối đăng, không thu phí.</p>
                <ul className="qc-list">{QC_LIST.map((t) => <li key={t}><Tick />{t}</li>)}</ul>
                <Link className="btn btn-ghost" to="/about#kiem-dinh">Xem chi tiết tiêu chí</Link>
              </div>
            </div>
            {tem?.grade && tem.inspected_on && (
              <TemCard code={tem.code} name={tem.title} grade={tem.grade} listedPrice={tem.listed_price} district={tem.district_name} inspectedOn={tem.inspected_on} inspector={tem.inspector_name ?? ""}
                defects={tem.defects} status={LISTING_STATUS.buyer[tem.status]} caption="Mẫu Tem kiểm định QR" link={{ to: `/tem/${tem.code}`, label: "Xem trang Tem kiểm định QR" }} />
            )}
          </div>
        </section>

        <section aria-labelledby="voice-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "64px 24px 72px" }}>
          <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Người dùng nói về ReFit</p>
          <h2 id="voice-h" style={{ margin: "0 0 20px", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Một lần chuyển phòng gọn gàng hơn</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "18px" }}>
            <Voice tint="#F3ECE1" name="Trần Văn Bình" role="Người bán tại Cầu Giấy" quote="Trước khi chuyển nhà, mình đăng bán chiếc giá treo đồ và kệ sách qua ReFit. Kiểm định viên đến đúng khung giờ sáng, lau sạch, chụp ảnh và ghi rõ vết ố nhẹ trên kệ. Mình không phải tiếp khách xem đồ từng người." />
            <Voice tint="#E9EEF5" name="Nguyễn Minh Anh" role="Người mua tại Nam Từ Liêm" quote="Mình đặt ghế xếp và tủ nhựa về ký túc xá Mỹ Đình. Lúc nhận tủ thấy ngăn kéo kẹt ray không có trên tem, mình gửi yêu cầu đổi trả ngay từ trang Tem kiểm định QR mà không cần gọi điện nhiều lần." />
            <div className="pic" style={{ minHeight: "240px", borderRadius: "16px" }}><img alt="Phòng nhỏ ở Hà Nội với góc học tập và góc sửa soạn gọn gàng" src={imageUrl("site-hero")} /></div>
          </div>
        </section>
      </main>
    </StoreLayout>
  );
}

function SvcItem({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <li><span className="svc-ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg></span><div><h3 style={{ margin: "0", fontSize: "15px", fontWeight: "800", lineHeight: "1.3" }}>{title}</h3><p style={{ margin: "2px 0 0", fontSize: "13px", color: "#4F5973", lineHeight: "1.45" }}>{text}</p></div></li>
  );
}

function Step({ title, text, dark }: { title: string; text: string; dark?: boolean }) {
  return <li><strong style={{ display: "block", fontSize: "15px" }}>{title}</strong><span style={{ color: dark ? "#C3CEDF" : "#4F5973" }}>{text}</span></li>;
}

function Voice({ tint, name, role, quote }: { tint: string; name: string; role: string; quote: string }) {
  return (
    <figure style={{ margin: "0", background: tint, borderRadius: "16px", padding: "24px", display: "flex", flexDirection: "column", gap: "14px" }}>
      <blockquote style={{ margin: "0", fontSize: "16px", lineHeight: "1.55" }}>“{quote}”</blockquote>
      <figcaption style={{ fontSize: "14px", color: "#4F5973" }}><strong style={{ display: "block", color: "#0E1635", fontSize: "15px" }}>{name}</strong>{role}</figcaption>
    </figure>
  );
}

function GradeExample({ listing: l }: { listing: Listing }) {
  return (
    <Link className="gex" to={`/items/${l.code}`}>
      <div className="pic"><img alt={`${l.title} ${l.code}`} src={imageUrl(l.image_id)} /></div>
      <div style={{ minWidth: "0", display: "flex", flexDirection: "column", gap: "2px" }}>
        <strong style={{ fontSize: "15px", lineHeight: "1.3" }}>{l.title}</strong>
        <span style={{ fontSize: "13px", color: defectColor(l.defects), fontWeight: l.defects.length ? undefined : "500" }}>{defectText(l.defects)}</span>
        <span className="num" style={{ fontSize: "15px", fontWeight: "800" }}>{vnd(l.listed_price)}</span>
      </div>
    </Link>
  );
}

function ComboCard({ combo: c, detail }: { combo: Combo; detail: ComboDetail | undefined }) {
  const source = comboSource(c);
  const items = detail ? comboItems(detail) : [];
  const meta = `${c.code} · ${c.item_count} món${c.whole_set_only ? " · chỉ bán cả bộ" : ""}`;
  return (
    <Link className="card-link ccard" to={`/combos/${c.code}`}>
      <div className="pic"><img alt={`Combo ${c.name}: ${items.map((i) => i.title.toLowerCase()).join(", ")}`} src={imageUrl(c.image_id)} /></div>
      <div style={{ padding: "18px 20px 20px", display: "flex", flexDirection: "column", gap: "12px", flex: "1" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 8px", alignItems: "center" }}><span className={`pill ${source.tone}`}>{source.text}</span><span className="pill st-done">Miễn phí giao</span></div>
        <div><h3 style={{ margin: "0", fontSize: "19px", fontWeight: "800", lineHeight: "1.25" }}>{c.name}</h3><span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{meta}</span></div>
        <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "6px", fontSize: "14px" }}>
          {items.map((i) => (
            <li key={i.code} style={{ display: "flex", gap: "8px", alignItems: "center" }}><MiniGrade grade={i.grade} /><span style={{ flex: "1", minWidth: "0" }}>{i.title}</span><span className="num" style={{ color: "#4F5973" }}>{vnd(i.listed_price)}</span></li>
          ))}
        </ul>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: "6px 12px", marginTop: "auto", paddingTop: "10px", borderTop: "1px solid #E9EEF5" }}>
          <span className="num" style={{ fontSize: "24px", fontWeight: "800", color: "#1E3AC8" }}>{vnd(c.price)}</span>
          {c.source === "refit"
            ? <span style={{ fontSize: "13px", fontWeight: "700", color: "#1E3AC8" }}>Đổi được món</span>
            : <span style={{ fontSize: "13px", fontWeight: "700", color: "#4F5973" }}>Từ 1 người bán</span>}
        </div>
      </div>
    </Link>
  );
}
