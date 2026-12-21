import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { api, imageUrl } from "../api/client";
import type { components } from "../api/schema";
import { StoreLayout } from "../components/StoreLayout";
import { TemCard } from "../components/TemCard";
import { vnd } from "../lib/format";
import { DISTRICTS, EMAIL, HOTLINE, HOTLINE_TEL, HOURS, OFFICE } from "../lib/site";
import { LISTING_STATUS } from "../lib/status";
import { useCartData } from "./catalog/data";
import { estimate, priceError, type Estimate } from "./sell/estimate";
import "./About.css";

type Tem = components["schemas"]["TemOut"];

/** The tem the policy page shows as its sample. */
const SAMPLE_TEM = "RF-KS-0170";
const PRESETS = [140_000, 200_000, 600_000];
const FEE_EXAMPLES = [600_000, 300_000, 200_000, 140_000].map(estimate);
const LATE_EXAMPLE = estimate(300_000);
/** The escrow timeline's sample item. */
const ESCROW_EXAMPLE = estimate(140_000);
/** Above this the calculator assumes a typo; a UI guard, not a business rule. */
const PRICE_CAP = 50_000_000;
const digitsText = (n: number) => n.toLocaleString("vi-VN");

function FeeExample({ e }: { e: Estimate }) {
  return (
    <tr><th scope="row" className="num" style={{ fontSize: "15px", color: "#0E1635", background: "#FFFFFF" }}>{vnd(e.seller)}</th><td className="num" data-label="Hoa hồng ReFit">{vnd(e.commission)} ({e.pct}%)</td><td className="num" data-label="Phí duy trì sàn (người mua trả)">{vnd(e.platform)}</td><td className="num" data-label="Giá đăng" style={{ fontWeight: "800", color: "#1E3AC8" }}>{vnd(e.listed)}</td><td className="num" data-label="Người bán nhận (14 ngày đầu)" style={{ fontWeight: "800" }}>{vnd(e.receive)}</td><td className="num" data-label="Người bán nhận từ ngày 15" style={{ fontWeight: "800", color: "#006B46" }}>{vnd(e.lateGets)}</td></tr>
  );
}

export default function About() {
  const [role, setRole] = useState<"buyer" | "seller">("buyer");
  const [priceInput, setPriceInput] = useState(digitsText(300_000));
  const { data: tem } = useQuery({ queryKey: ["tem", SAMPLE_TEM], queryFn: () => api.get<Tem>(`/tem/${SAMPLE_TEM}`) });
  const cart = useCartData().data;

  const typed = priceInput.replace(/[\s.,₫]/g, "");
  const isEmpty = typed === "";
  const valid = /^\d+$/.test(typed);
  const price = valid ? Number(typed) : 0;
  const errorText = isEmpty ? "" : !valid || price <= 0 ? "Vui lòng chỉ nhập số hợp lệ, lớn hơn 0." : price > PRICE_CAP ? "Giá nhập vào vượt quá mức hỗ trợ của đồ nội thất phòng nhỏ. Vui lòng kiểm tra lại." : (priceError(price) ?? "");
  const q = !isEmpty && !errorText ? estimate(price) : null;

  return (
    <StoreLayout page="about" title="Pre-loved ReFit · Chính sách & câu hỏi thường gặp">
      <main id="noi-dung">
      <section className="on-red" aria-labelledby="about-h" style={{ background: "#0E1635", color: "#FFFFFF" }}>
      <div className="hero-grid" style={{ maxWidth: "1280px", margin: "0 auto", padding: "48px 24px 28px", display: "grid", gridTemplateColumns: "minmax(0, 1.08fr) minmax(0, 1fr)", gap: "40px", alignItems: "center" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "18px", alignItems: "flex-start", minWidth: "0" }}>
      <p style={{ margin: "0", fontSize: "15px", fontWeight: "800", color: "#2CE69B" }}>Chính sách &amp; hướng dẫn</p>
      <h1 id="about-h" style={{ margin: "0", fontSize: "clamp(34px, 4vw, 54px)", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.03em" }}>Mọi quy tắc đều rõ ràng trước khi bạn mua hoặc bán</h1>
      <p className="hero-lead" style={{ margin: "0", fontSize: "17px", lineHeight: "1.55", maxWidth: "600px", color: "#E9EEF5" }}>ReFit kết nối trực tiếp người bán và người mua đồ nội thất cũ tại Hà Nội. Dưới đây là toàn bộ tiêu chí nhận đồ, cách tính phí, quy trình kiểm định và quyền lợi đổi trả.</p>
      <nav className="toc" aria-label="Mục lục trang chính sách" style={{ marginTop: "4px", display: "flex", flexWrap: "wrap", gap: "8px", maxWidth: "100%" }}><a className="chip" href="#cach-hoat-dong" style={{ textDecoration: "none" }}>Cách hoạt động</a><a className="chip" href="#tieu-chi" style={{ textDecoration: "none" }}>Tiêu chí nhận đồ</a><a className="chip" href="#kiem-dinh" style={{ textDecoration: "none" }}>Kiểm định &amp; phân hạng</a><a className="chip" href="#phi" style={{ textDecoration: "none" }}>Phí &amp; cam kết 14 ngày</a><a className="chip" href="#giao-hang" style={{ textDecoration: "none" }}>Giao hàng</a><a className="chip" href="#doi-tra" style={{ textDecoration: "none" }}>Đổi trả 7 ngày</a><a className="chip" href="#thanh-toan" style={{ textDecoration: "none" }}>Thanh toán</a><a className="chip" href="#faq" style={{ textDecoration: "none" }}>Câu hỏi thường gặp</a><a className="chip" href="#lien-he" style={{ textDecoration: "none" }}>Liên hệ</a></nav>
      </div>
      <div className="role-card" role="group" aria-labelledby="role-h">
      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 16px", alignItems: "center", justifyContent: "space-between" }}>
      <h2 id="role-h" style={{ margin: "0", fontSize: "20px", lineHeight: "1.25", fontWeight: "800" }}>Bạn đang muốn</h2>
      <div className="seg" role="group" aria-label="Chọn vai trò" style={{ background: "#E9EEF5" }}><button type="button" className="seg-btn" aria-pressed={role === "buyer"} onClick={() => setRole("buyer")}>Mua đồ cũ</button><button type="button" className="seg-btn" aria-pressed={role === "seller"} onClick={() => setRole("seller")}>Bán đồ cũ</button></div>
      </div>
      <div aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {role === "buyer" && (<>
      <ul className="role-facts">
      <li><span className="rf-ic" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12V7a2 2 0 0 0-2-2h-5l-9 9 7 7 9-9z"></path><circle cx="15.5" cy="8.5" r="1.5"></circle></svg></span><span><strong>Giá món và phí giao tách riêng</strong>Giá đăng là giá món; phí giao hiện thành một dòng riêng khi đặt.</span></li>
      <li><span className="rf-ic" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"></path><circle cx="7" cy="18" r="2"></circle><circle cx="17" cy="18" r="2"></circle></svg></span><span><strong>Giao theo giá Be{cart && <>, từ <span className="num">{vnd(cart.delivery_from)}</span></>}</strong>Miễn phí khi đơn có combo{cart && <> hoặc từ <span className="num">{vnd(cart.free_delivery_from)}</span></>}.</span></li>
      <li><span className="rf-ic" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></svg></span><span><strong>Đổi trả 7 ngày với lỗi ẩn</strong>ReFit giữ tiền của bạn cho đến hết 7 ngày.</span></li>
      </ul>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "center" }}><Link className="btn btn-ink btn-lg role-cta" to="/combos">Xem combo đang bán</Link><a className="btn btn-text" href="#cach-hoat-dong">4 bước mua</a><a className="btn btn-text" href="#doi-tra">Đổi trả 7 ngày</a></div>
      </>)}
      {role === "seller" && (<>
      <ul className="role-facts">
      <li><span className="rf-ic" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12V7a2 2 0 0 0-2-2h-5l-9 9 7 7 9-9z"></path><circle cx="15.5" cy="8.5" r="1.5"></circle></svg></span><span><strong>Hoa hồng 15–20%</strong>Bạn tự đặt giá; ReFit chỉ trừ hoa hồng khi món đã bán.</span></li>
      <li><span className="rf-ic" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg></span><span><strong>Cam kết bán trong 14 ngày</strong>Bán từ ngày 15, hoa hồng giảm 30% và phần giảm cộng cho bạn.</span></li>
      <li><span className="rf-ic" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"></rect><circle cx="12" cy="12" r="2.5"></circle></svg></span><span><strong>Nhận tiền trong 24 giờ</strong>Sau khi hết 7 ngày đổi trả của người mua.</span></li>
      </ul>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "center" }}><Link className="btn btn-ink btn-lg role-cta" to="/sell">Đăng bán đồ cũ</Link><a className="btn btn-text" href="#cach-hoat-dong">5 bước bán</a><a className="btn btn-text" href="#phi">Tính thử tiền nhận</a></div>
      </>)}
      </div>
      </div>
      </div>
      <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "0 24px 32px" }}>
      <ul className="facts" aria-label="Các con số chính của chính sách" style={{ listStyle: "none", margin: "0", padding: "18px 0 0", borderTop: "1px solid rgba(255,255,255,.2)", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "0 16px" }}>
      <li style={{ padding: "4px 16px 4px 0", borderRight: "1px solid rgba(255,255,255,.2)" }}><span className="num" style={{ display: "block", fontSize: "24px", fontWeight: "800", color: "#2CE69B", lineHeight: "1.2" }}>10 tiêu chí</span><span style={{ fontSize: "14px", color: "#D9E0EA" }}>Kiểm định tại nhà người bán</span></li>
      <li style={{ padding: "4px 16px 4px 0", borderRight: "1px solid rgba(255,255,255,.2)" }}><span className="num" style={{ display: "block", fontSize: "24px", fontWeight: "800", color: "#2CE69B", lineHeight: "1.2" }}>15–20%</span><span style={{ fontSize: "14px", color: "#D9E0EA" }}>Hoa hồng, không có mức tối thiểu</span></li>
      <li style={{ padding: "4px 16px 4px 0", borderRight: "1px solid rgba(255,255,255,.2)" }}><span className="num" style={{ display: "block", fontSize: "24px", fontWeight: "800", color: "#2CE69B", lineHeight: "1.2" }}>14 ngày</span><span style={{ fontSize: "14px", color: "#D9E0EA" }}>Cam kết bán, trễ hơn giảm 30% hoa hồng</span></li>
      <li style={{ padding: "4px 16px 4px 0" }}><span className="num" style={{ display: "block", fontSize: "24px", fontWeight: "800", color: "#2CE69B", lineHeight: "1.2" }}>7 ngày</span><span style={{ fontSize: "14px", color: "#D9E0EA" }}>Đổi trả miễn phí với lỗi ẩn</span></li>
      </ul>
      </div>
      </section>

      <section id="cach-hoat-dong" aria-labelledby="how-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "56px 24px 0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "18px" }}>
      <div style={{ maxWidth: "760px" }}>
      <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Người bán · Người mua</p>
      <h2 id="how-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Cách hoạt động</h2>
      <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Đồ ở tại nhà người bán từ lúc kiểm định cho đến khi có người đặt mua. Khi có đơn, đội Giao vận đến lấy trực tiếp và giao thẳng tới phòng người mua.</p>
      </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px" }}>
      <div className="panel" style={{ flex: "1 1 520px", minWidth: "0", background: "#E9EEF5", borderRadius: "20px", padding: "26px" }}>
      <h3 style={{ margin: "0 0 18px", fontSize: "20px", fontWeight: "800" }}>Quy trình 5 bước cho người bán</h3>
      <ol className="nlist" aria-label="Quy trình 5 bước cho người bán">
      <li><span className="n num" aria-hidden="true">1</span><div><strong>Đăng bán và chọn lịch hẹn</strong><p>Bạn nhập từng món với tên, mô tả, ảnh, kích thước, cân nặng và giá bạn đặt, rồi chọn khung giờ kiểm định trong 3 ngày tới. Nếu các món đủ điều kiện thành bộ, bạn có thể chọn Chỉ bán cả bộ.</p></div></li>
      <li><span className="n num" aria-hidden="true">2</span><div><strong>ReFit xác nhận lịch</strong><p>Đội vận hành liên hệ qua Zalo hoặc điện thoại để xác nhận thời gian và địa chỉ trước khi Kiểm định viên đến.</p></div></li>
      <li><span className="n num" aria-hidden="true">3</span><div><strong>Kiểm định và làm sạch tại nhà</strong><p>Kiểm định viên kiểm tra 10 tiêu chí, lau sạch bề mặt, chụp ảnh thực tế và dán Tem kiểm định QR lên các món đạt chuẩn.</p></div></li>
      <li><span className="n num" aria-hidden="true">4</span><div><strong>Duyệt kết quả và đưa lên sàn</strong><p>Bạn xem hạng, Lỗi đã ghi nhận, hoa hồng ReFit, số tiền bạn nhận và giá đăng cho từng món, rồi đồng ý hoặc điều chỉnh giá bạn đặt. Khi bạn xác nhận, tin lên sàn và đồng hồ 14 ngày bắt đầu. Món không đạt bị từ chối kèm lý do, không thu phí.</p></div></li>
      <li><span className="n num" aria-hidden="true">5</span><div><strong>Giao hàng và nhận tiền</strong><p>Khi có người mua, Giao vận đến lấy hàng. Sau khi hết 7 ngày đổi trả của người mua, ReFit chuyển tiền vào tài khoản ngân hàng của bạn trong vòng 24 giờ.</p></div></li>
      </ol>
      <Link className="btn btn-ink"  style={{ marginTop: "20px" }} to="/sell">Đăng bán đồ cũ</Link>
      </div>
      <div className="panel" style={{ flex: "1 1 440px", minWidth: "0", background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "20px", padding: "26px", display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
      <h3 style={{ margin: "0 0 18px", fontSize: "20px", fontWeight: "800" }}>Quy trình 4 bước cho người mua</h3>
      <ol className="nlist" aria-label="Quy trình 4 bước cho người mua">
      <li><span className="n num" aria-hidden="true">1</span><div><strong>Xem ảnh thật và Lỗi đã ghi nhận</strong><p>Chọn Combo góc học tập, Combo góc sửa soạn hoặc Món lẻ. Mỗi tin đăng là một món duy nhất từ một người bán.</p></div></li>
      <li><span className="n num" aria-hidden="true">2</span><div><strong>Đặt đơn và chọn khung giờ nhận</strong><p>Thêm các món vào giỏ hàng, chọn ngày và khung giờ giao. Món đồ chỉ được giữ sau khi bạn hoàn tất đặt đơn.</p></div></li>
      <li><span className="n num" aria-hidden="true">3</span><div><strong>Nhận đồ tận phòng</strong><p>Giao vận mang đồ lên phòng và lắp lại các phần đã tháo để vận chuyển. Bạn quét Tem kiểm định QR để đối chiếu tình trạng.</p></div></li>
      <li><span className="n num" aria-hidden="true">4</span><div><strong>Quyền Đổi trả 7 ngày với lỗi ẩn</strong><p>Trong 7 ngày từ khi giao, nếu phát hiện lỗi kết cấu hoặc công năng không có trên tem và trong ảnh, bạn gửi yêu cầu đổi trả trực tiếp trên website.</p></div></li>
      </ol>
      <Link className="btn btn-ghost"  style={{ marginTop: "20px" }} to="/combos">Xem combo đang bán</Link>
      <div className="pic buy-pic" style={{ flex: "1 1 auto", minHeight: "200px", width: "100%", borderRadius: "14px", marginTop: "20px" }}><img alt="Combo góc học tập C-HT01: bàn gỗ sồi, ghế gỗ tựa lưng cong, đèn bàn kẹp và kệ sách từ 3 người bán" src={imageUrl("combo-ht01")} /></div>
      </div>
      </div>
      </section>

      <section id="tieu-chi" aria-labelledby="crit-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "56px 24px 0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "18px" }}>
      <div style={{ maxWidth: "760px" }}>
      <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Trước khi đăng bán</p>
      <h2 id="crit-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Tiêu chí nhận đồ</h2>
      <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>ReFit chỉ tiếp nhận các nhóm đồ gọn nhẹ, dễ tháo lắp và phù hợp với phòng nhỏ tại 8 quận Hà Nội.</p>
      </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "16px" }}>
      <div style={{ flex: "2 1 560px", minWidth: "0", background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "22px" }}>
      <h3 style={{ margin: "0 0 14px", fontSize: "17px", fontWeight: "800", color: "#006B46" }}>ReFit tiếp nhận</h3>
      <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "14px", fontSize: "15px" }}>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#006B46" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M20 6 9 17l-5-5"></path></svg><div><strong style={{ display: "block" }}>Nhóm Combo góc học tập</strong><span style={{ color: "#2D354C" }}>Bàn học hoặc bàn làm việc, ghế, đèn bàn, kệ hoặc tủ sách tháo lắp được.</span><span style={{ display: "block", fontSize: "14px", color: "#4F5973" }}>Món chính để ghép combo: bàn học hoặc bàn làm việc + ghế.</span></div></li>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#006B46" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M20 6 9 17l-5-5"></path></svg><div><strong style={{ display: "block" }}>Nhóm Combo góc sửa soạn</strong><span style={{ color: "#2D354C" }}>Giá hoặc cây treo quần áo, gương toàn thân, gương nhỏ để bàn, kệ để giày, ghế xếp nhỏ gọn.</span><span style={{ display: "block", fontSize: "14px", color: "#4F5973" }}>Món chính để ghép combo: giá hoặc cây treo quần áo + gương toàn thân.</span></div></li>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#006B46" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M20 6 9 17l-5-5"></path></svg><div><strong style={{ display: "block" }}>Nhóm Đồ nhỏ gọn (chỉ bán Món lẻ)</strong><span style={{ color: "#2D354C" }}>Bàn gấp hoặc bàn nhỏ, tủ nhựa hoặc hộc kéo nhỏ, hộp đựng đồ, móc treo.</span></div></li>
      </ul>
      <p style={{ margin: "16px 0 0", padding: "12px 14px", borderRadius: "10px", background: "#E9EEF5", fontSize: "14px", fontWeight: "700" }}>Một combo hợp lệ gồm đủ món chính của nhóm và có tổng cộng ít nhất 3 món.</p>
      </div>
      <div style={{ flex: "1 1 340px", minWidth: "0", background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "22px" }}>
      <h3 style={{ margin: "0 0 14px", fontSize: "17px", fontWeight: "800", color: "#B91C2E" }}>ReFit chưa tiếp nhận</h3>
      <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "14px", fontSize: "15px" }}>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#B91C2E" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M6 6l12 12M18 6 6 18"></path></svg><div><strong style={{ display: "block" }}>Loại đồ ngoài danh mục</strong><span style={{ color: "#2D354C" }}>Giường, nệm, sofa, tủ quần áo lớn, bàn ăn, đồ điện gia dụng lớn và mọi món không thuộc ba nhóm trên.</span></div></li>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#B91C2E" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M6 6l12 12M18 6 6 18"></path></svg><div><strong style={{ display: "block" }}>Tình trạng hỏng cần sửa</strong><span style={{ color: "#2D354C" }}>Khung gãy, chân gãy, mối mọt đang ăn, hư hỏng kết cấu chịu lực hoặc thiết bị điện hỏng không hoạt động. ReFit chỉ làm sạch, không sửa đồ hỏng.</span></div></li>
      </ul>
      </div>
      </div>
      </section>

      <section id="kiem-dinh" aria-labelledby="qc-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "56px 24px 0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "18px" }}>
      <div style={{ maxWidth: "760px" }}>
      <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Kiểm định &amp; phân hạng</p>
      <h2 id="qc-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>10 tiêu chí kiểm định tại nhà</h2>
      <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Kiểm định viên đánh giá từng món theo bảng 10 tiêu chí cố định. Mọi vết xước hoặc khuyết điểm nhỏ đều được ghi nhận công khai.</p>
      </div>
      </div>
      <ol className="qc-grid" style={{ listStyle: "none", margin: "0", padding: "0", display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: "14px" }}>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span className="num" style={{ fontSize: "30px", fontWeight: "800", lineHeight: "1", color: "#1E3AC8" }}>01</span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#65708A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="4" rx="1"></rect><path d="M6 9v11M18 9v11M6 15h12"></path></svg></div><strong style={{ fontSize: "17px", lineHeight: "1.3" }}>Khung chịu lực</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Kiểm tra độ chắc chắn của khung gỗ, khung kim loại, mối hàn và khả năng chịu tải.</span></li>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span className="num" style={{ fontSize: "30px", fontWeight: "800", lineHeight: "1", color: "#1E3AC8" }}>02</span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#65708A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6"></circle><path d="m20 20-4.5-4.5"></path></svg></div><strong style={{ fontSize: "17px", lineHeight: "1.3" }}>Mối mọt và ẩm mốc</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Soi kỹ các khe gỗ, gầm bàn, chân kệ để loại bỏ đồ có dấu hiệu mối mọt hoặc ẩm mốc sâu.</span></li>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span className="num" style={{ fontSize: "30px", fontWeight: "800", lineHeight: "1", color: "#1E3AC8" }}>03</span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#65708A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z"></path></svg></div><strong style={{ fontSize: "17px", lineHeight: "1.3" }}>Ốc vít và mối nối</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Kiểm tra đủ ốc vít, không lỏng lẻo hay chờn ren làm mất an toàn khi dùng.</span></li>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span className="num" style={{ fontSize: "30px", fontWeight: "800", lineHeight: "1", color: "#1E3AC8" }}>04</span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#65708A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="9" width="20" height="6" rx="2"></rect><path d="M10 9v6M14 9v6"></path></svg></div><strong style={{ fontSize: "17px", lineHeight: "1.3" }}>Độ cân bằng</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Đặt món đồ trên mặt phẳng để kiểm tra độ vững, không cập kênh quá mức cho phép.</span></li>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span className="num" style={{ fontSize: "30px", fontWeight: "800", lineHeight: "1", color: "#1E3AC8" }}>05</span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#65708A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"></rect><path d="M4 12h16M10 8h4M10 16h4"></path></svg></div><strong style={{ fontSize: "17px", lineHeight: "1.3" }}>Bản lề, ray và chốt gấp</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Đóng mở ngăn kéo, kiểm tra ray trượt, bản lề và khóa chốt của bàn ghế xếp.</span></li>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span className="num" style={{ fontSize: "30px", fontWeight: "800", lineHeight: "1", color: "#1E3AC8" }}>06</span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#65708A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"></rect><path d="M7 15l5-6M12 15l3-4"></path></svg></div><strong style={{ fontSize: "17px", lineHeight: "1.3" }}>Bề mặt</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Ghi nhận vết xước, bong sơn, vết ố hoặc phồng rộp lên mục Lỗi đã ghi nhận và chụp ảnh cận.</span></li>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span className="num" style={{ fontSize: "30px", fontWeight: "800", lineHeight: "1", color: "#1E3AC8" }}>07</span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#65708A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="7" y="2" width="10" height="16" rx="5"></rect><path d="M12 18v4M8 22h8"></path></svg></div><strong style={{ fontSize: "17px", lineHeight: "1.3" }}>Gương và cạnh sắc</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Kiểm tra mặt gương không nứt vỡ, khung chắc và các góc cạnh không gây nguy hiểm.</span></li>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span className="num" style={{ fontSize: "30px", fontWeight: "800", lineHeight: "1", color: "#1E3AC8" }}>08</span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#65708A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18h6M10 22h4M12 2a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 2z"></path></svg></div><strong style={{ fontSize: "17px", lineHeight: "1.3" }}>Đèn và bộ phận điện</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Thử bật tắt đèn bàn, kiểm tra công tắc, dây nguồn và độ ổn định ánh sáng.</span></li>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span className="num" style={{ fontSize: "30px", fontWeight: "800", lineHeight: "1", color: "#1E3AC8" }}>09</span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#65708A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8z"></path><path d="M19 15l.8 1.7 1.7.8-1.7.8L19 20l-.8-1.7-1.7-.8 1.7-.8z"></path></svg></div><strong style={{ fontSize: "17px", lineHeight: "1.3" }}>Làm sạch và khử mùi</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Lau sạch bụi bẩn, vết bám bề mặt và xử lý mùi cơ bản trước khi chụp ảnh.</span></li>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span className="num" style={{ fontSize: "30px", fontWeight: "800", lineHeight: "1", color: "#1E3AC8" }}>10</span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#65708A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 6h10M10 12h10M10 18h10"></path><path d="m3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"></path></svg></div><strong style={{ fontSize: "17px", lineHeight: "1.3" }}>Đủ bộ phận</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Đối chiếu đầy đủ các tầng kệ, ngăn kéo, phụ kiện kẹp bàn hoặc thanh treo đi kèm.</span></li>
      </ol>
      </section>

      <section id="cham-hang" aria-labelledby="grade-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "72px 24px 0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "18px" }}>
      <div style={{ maxWidth: "760px" }}>
      <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Kiểm định &amp; phân hạng</p>
      <h2 id="grade-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Phân hạng tình trạng A / B / C</h2>
      <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Hạng được quyết định trực tiếp từ kết quả kiểm định 10 tiêu chí, không dựa vào cảm tính.</p>
      </div>
      <Link className="btn btn-text" to="/items">Xem món lẻ đang bán</Link>
      </div>
      <div className="grade-cards" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "16px" }}>
      <article className="gcard">
      <div className="pic" style={{ aspectRatio: "4 / 3" }}><img alt="Ghế gỗ tựa lưng cong RF-GH-0192, hạng A, ảnh ReFit chụp tại nhà người bán" src={imageUrl("listing-rf-gh-0192")} /></div>
      <div className="gcard-body">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}><span className="stamp gA stamp-lg">A</span><span className="pill st-done">Được đăng bán</span></div>
      <h3 style={{ margin: "4px 0 0", fontSize: "21px", lineHeight: "1.25", fontWeight: "800" }}>Gần như mới</h3>
      <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Đạt toàn bộ 10 tiêu chí, không có lỗi nào được ghi nhận.</p>
      <p style={{ margin: "auto 0 0", paddingTop: "12px", borderTop: "1px solid #D9E0EA", fontSize: "14px" }}><strong style={{ display: "block" }}>Ví dụ: Ghế gỗ tựa lưng cong <span className="num" style={{ whiteSpace: "nowrap" }}>· RF-GH-0192</span></strong><span style={{ color: "#006B46" }}>Không có lỗi nào được ghi nhận</span></p>
      </div>
      </article>
      <article className="gcard">
      <div className="pic" style={{ aspectRatio: "4 / 3" }}><img alt="Ảnh cận lỗi đã ghi: tróc sơn nhỏ ở góc khung gương RF-GL-0215" src={imageUrl("defect-rf-gl-0215")} /></div>
      <div className="gcard-body">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}><span className="stamp gB stamp-lg">B</span><span className="pill st-done">Được đăng bán</span></div>
      <h3 style={{ margin: "4px 0 0", fontSize: "21px", lineHeight: "1.25", fontWeight: "800" }}>Có vết dùng nhẹ</h3>
      <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Kết cấu và công năng tốt, có 1–2 vết xước hoặc ố nhẹ trên bề mặt đã ghi rõ trên tem.</p>
      <p style={{ margin: "auto 0 0", paddingTop: "12px", borderTop: "1px solid #D9E0EA", fontSize: "14px" }}><strong style={{ display: "block" }}>Ví dụ: Gương toàn thân khung gỗ <span className="num" style={{ whiteSpace: "nowrap" }}>· RF-GL-0215</span></strong><span style={{ color: "#2D354C" }}>Lỗi đã ghi nhận: tróc sơn nhỏ ở góc khung</span></p>
      </div>
      </article>
      <article className="gcard">
      <div className="pic" style={{ aspectRatio: "4 / 3" }}><img alt="Ảnh cận lỗi đã ghi: vết xước dài 12 cm trên mặt bàn RF-BH-0188" src={imageUrl("defect-rf-bh-0188")} /></div>
      <div className="gcard-body">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}><span className="stamp gC stamp-lg">C</span><span className="pill st-done">Được đăng bán</span></div>
      <h3 style={{ margin: "4px 0 0", fontSize: "21px", lineHeight: "1.25", fontWeight: "800" }}>Còn dùng tốt, có lỗi nhỏ</h3>
      <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Kết cấu an toàn, có lỗi ngoại hình hoặc lỗi chức năng nhỏ đã ghi trên Tem kiểm định QR và chụp rõ trong ảnh.</p>
      <p style={{ margin: "auto 0 0", paddingTop: "12px", borderTop: "1px solid #D9E0EA", fontSize: "14px" }}><strong style={{ display: "block" }}>Ví dụ: Bàn làm việc chân sắt <span className="num" style={{ whiteSpace: "nowrap" }}>· RF-BH-0188</span></strong><span style={{ color: "#2D354C" }}>Lỗi đã ghi nhận: vết xước dài 12 cm trên mặt bàn</span></p>
      </div>
      </article>
      <article className="gcard">
      <div className="pic" style={{ aspectRatio: "4 / 3" }}><img alt="Ghế xoay văn phòng gãy chân đế, ảnh kiểm định lịch hẹn LH-2412" src={imageUrl("seller-lh-2412-chair")} /></div>
      <div className="gcard-body">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}><span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "15px", fontWeight: "800", color: "#B91C2E", minHeight: "44px" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M5.6 5.6l12.8 12.8"></path></svg>Không đạt</span><span className="pill st-prep">Không thu phí</span></div>
      <h3 style={{ margin: "4px 0 0", fontSize: "21px", lineHeight: "1.25", fontWeight: "800" }}>Từ chối đăng bán</h3>
      <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Có ít nhất một tiêu chí không đạt về kết cấu, mối mọt hoặc an toàn. ReFit không sửa đồ và không thu phí.</p>
      <p style={{ margin: "auto 0 0", paddingTop: "12px", borderTop: "1px solid #D9E0EA", fontSize: "14px" }}><strong style={{ display: "block" }}>Ví dụ: Ghế xoay văn phòng <span className="num" style={{ whiteSpace: "nowrap" }}>· LH-2412</span></strong><span style={{ color: "#B91C2E" }}>Gãy chân đế, từ chối đăng, không thu phí</span></p>
      </div>
      </article>
      </div>
      <div className="tem-wrap" style={{ marginTop: "32px", display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "flex-start" }}>
      {tem?.grade && tem.inspected_on && (<div style={{ flex: "0 1 440px", minWidth: "0" }}><TemCard code={tem.code} name={tem.title} grade={tem.grade} listedPrice={tem.listed_price} district={tem.district_name} inspectedOn={tem.inspected_on} inspector={tem.inspector_name ?? ""} defects={tem.defects} status={LISTING_STATUS.buyer[tem.status]} caption="Mẫu Tem kiểm định QR" link={{ to: `/tem/${tem.code}`, label: "Xem trang Tem kiểm định QR" }} /></div>)}
      <div style={{ flex: "1 1 480px", minWidth: "0", background: "#E9EEF5", borderRadius: "20px", padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
      <h3 style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>Lỗi đã ghi nhận đi cùng món đồ</h3>
      <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Mọi tin đăng trên sàn đều hiển thị mục Lỗi đã ghi nhận, hoặc ghi rõ Không có lỗi nào được ghi nhận. Lỗi được in trên tem, chụp cận trong ảnh và hiện ở tin đăng.</p>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr)", gap: "12px" }}>
      <figure style={{ margin: "0", display: "flex", flexDirection: "column", gap: "6px", minWidth: "0" }}><div className="pic" style={{ aspectRatio: "4 / 3", borderRadius: "12px" }}><img alt="Kệ sách gỗ 4 tầng tháo lắp RF-KS-0170, ảnh toàn cảnh ReFit chụp" src={imageUrl("listing-rf-ks-0170")} /></div><figcaption style={{ fontSize: "13px", fontWeight: "700" }}>Ảnh toàn cảnh</figcaption></figure>
      <figure style={{ margin: "0", display: "flex", flexDirection: "column", gap: "6px", minWidth: "0" }}><div className="pic" style={{ aspectRatio: "1 / 1", borderRadius: "12px", outline: "3px solid #1E3AC8", outlineOffset: "-3px" }}><img alt="Ảnh cận lỗi đã ghi: vết ố nhẹ ở mặt kệ dưới cùng" src={imageUrl("defect-rf-ks-0170")} /></div><figcaption style={{ fontSize: "13px", fontWeight: "700" }}>Cận lỗi: ố nhẹ mặt kệ dưới</figcaption></figure>
      </div>
      <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Lỗi đã có trên tem và trong ảnh không thuộc diện đổi trả, vì bạn đã thấy trước khi mua.</p>
      </div>
      </div>
      </section>

      <section id="phi" aria-labelledby="fee-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "72px 24px 0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "18px" }}>
      <div style={{ maxWidth: "760px" }}>
      <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Dành cho người bán</p>
      <h2 id="fee-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Cách tính giá và phí trên ReFit</h2>
      <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Người bán tự đặt giá. Hoa hồng, phí duy trì sàn và phí giao đều tính theo một công thức duy nhất, kèm cam kết bán trong 14 ngày.</p>
      </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "24px 40px", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 520px", minWidth: "0", display: "flex", flexDirection: "column", gap: "20px" }}>
      <div className="panel" style={{ background: "#E9EEF5", borderRadius: "20px", padding: "24px", display: "flex", flexDirection: "column", gap: "10px" }}>
      <h3 style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}>Hoa hồng, giá đăng và phí giao</h3>
      <p style={{ margin: "0", fontSize: "16px", color: "#0E1635" }}>Người bán tự đặt giá, ReFit trừ hoa hồng 15% (giá đến 200.000 ₫) hoặc 20% (trên 200.000 ₫). Giá đăng trên web đã gồm phí duy trì sàn do người mua trả, còn phí giao tính riêng theo giá tham khảo Be. Ví dụ: bán 200.000 ₫ thì giá đăng là 210.000 ₫, người bán nhận 170.000 ₫ và ReFit thu 30.000 ₫.</p>
      <p style={{ margin: "0", fontSize: "17px", fontWeight: "700" }}>Bạn nhận được = giá bạn đặt − hoa hồng ReFit.</p>
      <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Giá đăng (người mua trả) = giá bạn đặt + 5% phí duy trì sàn. Mỗi khoản làm tròn đến 1.000 ₫, không có mức phí tối thiểu.</p>
      <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>Người mua thấy giá đăng và một dòng phí giao riêng. Người bán thấy rõ bảng tách giá ở mọi bước và không phải trả phí giao.</p>
      </div>
      <div>
      <h3 style={{ margin: "0 0 12px", fontSize: "18px", fontWeight: "800" }}>Cam kết bán trong 14 ngày cho người bán</h3>
      <div className="clock">
      <span className="clock-pin" style={{ left: "34%" }}>Ngày 9</span>
      <span className="clock-pin" style={{ left: "62%" }}>Ngày 16</span>
      <div className="clock-bar" role="img" aria-label="Ngày 1 đến 14: hoa hồng 15% hoặc 20%. Ngày 15 đến 21: hoa hồng giảm 30%. Sau ngày 21: tin vẫn đăng với hoa hồng đã giảm.">
      <span style={{ flex: "14 1 0", background: "#1E3AC8", color: "#FFFFFF" }}>Ngày 1–14</span>
      <span style={{ flex: "7 1 0", background: "#006B46", color: "#FFFFFF" }}>Ngày 15–21</span>
      <span style={{ flex: "4 1 0", background: "#E9EEF5", color: "#0E1635" }}>Sau 21</span>
      </div>
      <div className="clock-legend">
      <span style={{ flex: "14 1 0" }}><span className="key"><i style={{ background: "#1E3AC8" }}></i><strong>Hoa hồng 15–20%</strong></span>Ngày 1 là ngày tin lên sàn.</span>
      <span style={{ flex: "7 1 0" }}><span className="key"><i style={{ background: "#006B46" }}></i><strong>Hoa hồng giảm 30%</strong></span>Phần giảm cộng cho bạn.</span>
      <span style={{ flex: "4 1 0" }}><span className="key"><i style={{ background: "#E9EEF5", border: "1px solid #C3CEDF" }}></i><strong>Vẫn đăng</strong></span>Rút tin miễn phí.</span>
      </div>
      </div>
      <ul style={{ listStyle: "none", margin: "16px 0 0", padding: "0", display: "flex", flexDirection: "column", gap: "10px", fontSize: "15px" }}>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#006B46" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M20 6 9 17l-5-5"></path></svg><span>Nếu món đồ bán được từ ngày 15 trở đi, ReFit giảm 30% hoa hồng. Giá đăng giữ nguyên, phần hoa hồng được giảm cộng thêm vào số tiền chuyển cho người bán.</span></li>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#006B46" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M20 6 9 17l-5-5"></path></svg><span>Sau ngày 21, tin đăng vẫn giữ trên sàn với hoa hồng đã giảm 30%. ReFit gợi ý mức điều chỉnh giá để bán nhanh hơn, và bạn có thể rút tin miễn phí bất cứ lúc nào.</span></li>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#006B46" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M20 6 9 17l-5-5"></path></svg><span>Với bộ đồ đăng theo dạng Nguyên bộ từ 1 người bán, cả bộ dùng chung một đồng hồ 14 ngày.</span></li>
      </ul>
      <p style={{ margin: "14px 0 0", padding: "12px 14px", borderRadius: "10px", background: "#E3F9EF", color: "#005236", fontSize: "14px" }}>Ví dụ: giá bạn đặt <strong className="num">{vnd(LATE_EXAMPLE.seller)}</strong>. Bán ở ngày 9, bạn nhận <strong className="num">{vnd(LATE_EXAMPLE.receive)}</strong>. Bán ở ngày 16, hoa hồng đã giảm 30%: bạn nhận <strong className="num">{vnd(LATE_EXAMPLE.lateGets)}</strong> (thêm <span className="num">{vnd(LATE_EXAMPLE.bonus)}</span>).</p>
      </div>
      </div>
      <div className="calc" role="group" aria-labelledby="calc-h" style={{ flex: "1 1 400px", minWidth: "0" }}>
      <div><h3 id="calc-h" style={{ margin: "0", fontSize: "20px", lineHeight: "1.25", fontWeight: "800" }}>Tính thử số tiền bạn nhận</h3><p style={{ margin: "4px 0 0", fontSize: "14px", color: "#4F5973" }}>Nhập giá bạn đặt cho một món để xem hoa hồng, giá đăng và số tiền bạn nhận trong 14 ngày đầu hoặc từ ngày 15.</p></div>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      <label htmlFor="fee-price" style={{ fontSize: "14px", fontWeight: "700" }}>Giá bạn đặt (₫)</label>
      <input id="fee-price" className="field num" type="text" inputMode="numeric" autoComplete="off" placeholder="Ví dụ: 300.000" value={priceInput} onChange={(e) => setPriceInput(e.target.value.slice(0, 16))} aria-invalid={!!errorText} aria-describedby={errorText ? "fee-price-hint fee-price-err" : "fee-price-hint"} style={{ fontSize: "18px", fontWeight: "700" }} />
      <p id="fee-price-hint" style={{ margin: "0", fontSize: "13px", color: "#4F5973" }}>Nhập bội số của 1.000 ₫, từ 50.000 ₫ trở lên.</p>
      </div>
      <div role="group" aria-label="Chọn nhanh mức giá mẫu" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
      {PRESETS.map((v) => <button key={v} type="button" className="chip num" aria-pressed={valid && price === v} onClick={() => setPriceInput(digitsText(v))}>{vnd(v)}</button>)}
      </div>
      <div aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      {!!errorText && (<>
      <p id="fee-price-err" role="alert" style={{ margin: "0", display: "flex", gap: "8px", alignItems: "flex-start", fontSize: "15px", fontWeight: "700", color: "#B91C2E" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><circle cx="12" cy="12" r="9"></circle><path d="M12 8v5M12 16.5v.5"></path></svg><span>{errorText}</span></p>
      </>)}
      {isEmpty && (<>
      <p className="calc-empty">Nhập giá bạn đặt để xem bảng tính chi tiết.</p>
      </>)}
      {q && (<>
      <dl className="calc-rows">
      <div className="calc-row"><span className="calc-op" aria-hidden="true" style={{ background: "transparent" }}></span><dt>Giá bạn đặt<small>Bạn tự đặt</small></dt><dd className="num">{vnd(q.seller)}</dd></div>
      <div className="calc-row"><span className="calc-op" aria-hidden="true">−</span><dt>Hoa hồng ReFit ({q.pct}%)<small>{q.seller <= 200_000 ? "Giá đến 200.000 ₫" : "Giá trên 200.000 ₫"}</small></dt><dd className="num">{vnd(q.commission)}</dd></div>
      <div className="calc-row calc-total"><span className="calc-op" aria-hidden="true">=</span><dt>Bạn nhận được<small>Sau 7 ngày đổi trả của người mua</small></dt><dd className="num">{vnd(q.receive)}</dd></div>
      </dl>
      <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Giá đăng trên web <strong className="num">{vnd(q.listed)}</strong> = giá bạn đặt + <span className="num">{vnd(q.platform)}</span> phí duy trì sàn (5%) do người mua trả, không trừ vào tiền của bạn.</p>
      <div className="gets">
      <div className="get get-a"><small>Bạn nhận nếu bán trong 14 ngày</small><b className="num">{vnd(q.receive)}</b><span style={{ fontSize: "13px", color: "#4F5973" }}>Hoa hồng <span className="num">{vnd(q.commission)}</span></span></div>
      <div className="get get-b"><small>Bạn nhận nếu bán từ ngày 15</small><b className="num">{vnd(q.lateGets)}</b><span style={{ fontSize: "13px" }}>Hoa hồng giảm 30% còn <span className="num">{vnd(q.lateCommission)}</span>, thêm <span className="num">{vnd(q.bonus)}</span></span></div>
      </div>
      </>)}
      </div>
      <Link className="btn btn-ink"  style={{ width: "100%" }} to="/sell">Đăng bán với mức giá này</Link>
      </div>
      </div>
      <h3 style={{ margin: "32px 0 12px", fontSize: "18px", fontWeight: "800" }}>Ví dụ tính giá thực tế</h3>
      <div className="stk" style={{ overflowX: "auto" }}>
      <table className="t" aria-label="Bảng ví dụ hoa hồng, giá đăng và số tiền người bán nhận" style={{ minWidth: "860px" }}>
      <thead>
      <tr><th scope="col">Giá bạn đặt</th><th scope="col">Hoa hồng ReFit</th><th scope="col">Phí duy trì sàn (người mua trả)</th><th scope="col">Giá đăng</th><th scope="col">Người bán nhận (14 ngày đầu)</th><th scope="col">Người bán nhận từ ngày 15</th></tr>
      </thead>
      <tbody>
      {FEE_EXAMPLES.map((e) => (
      <FeeExample key={e.seller} e={e} />
      ))}
      </tbody>
      </table>
      </div>
      </section>

      <section id="giao-hang" aria-labelledby="ship-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "72px 24px 0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "18px" }}>
      <div style={{ maxWidth: "760px" }}>
      <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Dành cho người mua</p>
      <h2 id="ship-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Chính sách giao hàng</h2>
      <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Đội Giao vận của ReFit lấy đồ trực tiếp tại nhà người bán và giao thẳng tới phòng người mua trong cùng tuyến.</p>
      </div>
      </div>
      <ul className="ship-grid" style={{ listStyle: "none", margin: "0", padding: "0", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "16px" }}>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px", minWidth: "0" }}><span className="num" style={{ fontSize: "26px", fontWeight: "800", lineHeight: "1.1", color: "#0E1635" }}>{cart ? `Từ ${vnd(cart.delivery_from)}` : "Theo km"}</span><strong style={{ fontSize: "17px" }}>Phí giao theo giá Be</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Mỗi người bán là một chuyến xe máy từ quận người bán đến quận bạn, tính theo giá tham khảo Be; giao trong cùng quận tính 3 km. Món cồng kềnh (trên 20 kg hoặc cạnh trên 60 cm) cộng 15.000 ₫ mỗi món.</span></li>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px", minWidth: "0" }}><span className="pill st-done" style={{ alignSelf: "flex-start" }}>Miễn phí giao</span><strong style={{ fontSize: "17px" }}>Điều kiện Miễn phí giao</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Khi đơn hàng có ít nhất một combo (Combo góc học tập hoặc Combo góc sửa soạn) {cart ? <> hoặc tạm tính từ <span className="num">{vnd(cart.free_delivery_from)}</span> trở lên</> : null}. Khi đó ReFit trả phí giao cho cả đơn.</span></li>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px", minWidth: "0" }}><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"></path><circle cx="7" cy="18" r="2"></circle><circle cx="17" cy="18" r="2"></circle></svg><strong style={{ fontSize: "17px" }}>Phạm vi hỗ trợ khi giao</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Giao vận mang đồ lên phòng và lắp lại các bộ phận đã tháo để vận chuyển. Bạn chọn ngày giao và một trong ba khung giờ: 8:00–11:00, 13:00–16:00 hoặc 18:00–21:00.</span></li>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "8px", minWidth: "0" }}><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"></path><circle cx="12" cy="9" r="2.5"></circle></svg><strong style={{ fontSize: "17px" }}>Khu vực giao nhận</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Phục vụ tại 8 quận Hà Nội: Cầu Giấy, Đống Đa, Hai Bà Trưng, Thanh Xuân, Nam Từ Liêm, Bắc Từ Liêm, Ba Đình, Hà Đông.</span></li>
      </ul>
      </section>

      <section id="doi-tra" className="wr" aria-labelledby="ret-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "72px 24px 0" }}>
      <div className="wr-h" style={{ maxWidth: "760px" }}>
      <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Dành cho người mua</p>
      <h2 id="ret-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Đổi trả 7 ngày với lỗi ẩn</h2>
      <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Trong vòng 7 ngày kể từ ngày giao hàng, bạn có quyền yêu cầu đổi trả nếu món đồ có lỗi ẩn chưa được phát hiện khi kiểm định.</p>
      </div>
      <figure className="wr-photo" style={{ margin: "0", display: "flex", flexDirection: "column", gap: "12px", minWidth: "0" }}>
      <div className="pic wr-pic" style={{ flex: "1 1 auto", minHeight: "380px", borderRadius: "20px" }}><img alt="Người mua quét Tem kiểm định QR trên món đồ vừa nhận để đối chiếu tình trạng" src={imageUrl("site-qr-scan")} /></div>
      <figcaption style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "18px 20px", display: "flex", flexWrap: "wrap", gap: "6px 16px", alignItems: "center" }}><span className="num" style={{ fontSize: "40px", fontWeight: "800", lineHeight: "1", color: "#006B46" }}>7 ngày</span><span style={{ flex: "1 1 220px", minWidth: "0", fontSize: "15px", color: "#2D354C" }}>Tính từ ngày giao hàng. Gửi yêu cầu ngay trên trang Tem kiểm định QR, không cần đăng nhập.</span></figcaption>
      </figure>
      <div className="wr-main" style={{ minWidth: "0", display: "flex", flexDirection: "column", gap: "20px" }}>
      <div style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px" }}>
      <h3 style={{ margin: "0 0 8px", fontSize: "17px", fontWeight: "800" }}>Lỗi ẩn là gì</h3>
      <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Là lỗi về kết cấu hoặc chức năng đã có sẵn trước khi giao hàng, không được phát hiện lúc kiểm định, không ghi trong mục Lỗi đã ghi nhận trên Tem kiểm định QR và không nhìn thấy trong ảnh chụp của ReFit.</p>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "16px" }}>
      <div style={{ flex: "1 1 260px", minWidth: "0", border: "1.5px solid #D9E0EA", background: "#FFFFFF", borderRadius: "16px", padding: "20px" }}>
      <h3 style={{ margin: "0 0 12px", fontSize: "17px", fontWeight: "800", color: "#006B46" }}>Ví dụ được chấp nhận đổi trả</h3>
      <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "10px", fontSize: "15px" }}>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#006B46" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M20 6 9 17l-5-5"></path></svg>Khung bị nứt hoặc gãy bên trong</li>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#006B46" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M20 6 9 17l-5-5"></path></svg>Mối mọt xuất hiện ở kết cấu gỗ</li>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#006B46" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M20 6 9 17l-5-5"></path></svg>Ốc vít bị long hoặc chờn ren không thể siết chặt lại</li>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#006B46" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M20 6 9 17l-5-5"></path></svg>Bàn gấp hoặc ghế xếp không khóa được chân khi sử dụng</li>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#006B46" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M20 6 9 17l-5-5"></path></svg>Đèn bàn không sáng dù đã cắm đúng nguồn điện</li>
      </ul>
      </div>
      <div style={{ flex: "1 1 260px", minWidth: "0", border: "1.5px solid #D9E0EA", background: "#FFFFFF", borderRadius: "16px", padding: "20px" }}>
      <h3 style={{ margin: "0 0 12px", fontSize: "17px", fontWeight: "800", color: "#B91C2E" }}>Trường hợp không áp dụng</h3>
      <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "10px", fontSize: "15px" }}>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#B91C2E" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M6 6l12 12M18 6 6 18"></path></svg>Vết xước, ố hoặc lỗi nhỏ đã ghi trên Tem kiểm định QR và thể hiện trong ảnh tin đăng</li>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#B91C2E" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M6 6l12 12M18 6 6 18"></path></svg>Hư hỏng phát sinh sau khi đã bàn giao cho người mua</li>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#B91C2E" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M6 6l12 12M18 6 6 18"></path></svg>Hao mòn tự nhiên trong quá trình sử dụng</li>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#B91C2E" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><path d="M6 6l12 12M18 6 6 18"></path></svg>Đổi ý không muốn dùng nữa hoặc đo nhầm diện tích phòng</li>
      </ul>
      </div>
      </div>
      <div className="panel" style={{ background: "#E9EEF5", borderRadius: "16px", padding: "22px", display: "flex", flexDirection: "column", gap: "16px" }}>
      <h3 style={{ margin: "0", fontSize: "17px", fontWeight: "800" }}>Quy trình xử lý trong 3 bước</h3>
      <ol className="nlist">
      <li><span className="n num" aria-hidden="true">1</span><div><strong>Trong 7 ngày từ khi giao: gửi yêu cầu</strong><p>Kèm tối đa 3 ảnh hoặc 1 video quay rõ lỗi, từ trang Tem kiểm định QR (không cần đăng nhập) hoặc trong mục Tài khoản.</p></div></li>
      <li><span className="n num" aria-hidden="true">2</span><div><strong>Trong 48 giờ: ReFit phản hồi</strong><p>ReFit đối chiếu với hồ sơ tem và ảnh gốc lúc kiểm định, sau đó phản hồi kết quả.</p></div></li>
      <li><span className="n num" aria-hidden="true">3</span><div><strong>Nếu được chấp nhận: lấy lại miễn phí</strong><p>Đội Giao vận đến lấy lại món đồ miễn phí. Bạn chọn hoàn tiền 100% (giá món đồ kèm phần phí giao tương ứng) hoặc đổi sang món khác đang bán và bù hoặc hoàn phần chênh lệch.</p></div></li>
      </ol>
      <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>Món đồ bị đổi trả do lỗi ẩn sẽ được hoàn về cho người bán và người bán không nhận tiền cho món đó.</p>
      <Link className="btn btn-ink"  style={{ alignSelf: "flex-start" }} to="/tem">Tra cứu Tem kiểm định QR để gửi yêu cầu</Link>
      </div>
      </div>
      </section>

      <section id="thanh-toan" aria-labelledby="pay-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "72px 24px 0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "18px" }}>
      <div style={{ maxWidth: "760px" }}>
      <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Người mua · Người bán</p>
      <h2 id="pay-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Thanh toán &amp; giữ tiền an toàn</h2>
      <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>ReFit giữ khoản thanh toán của người mua cho đến khi kết thúc thời hạn 7 ngày đổi trả rồi mới chuyển tiền cho người bán.</p>
      </div>
      </div>
      <ol className="pay-steps" aria-label="Dòng tiền của một đơn hàng" style={{ listStyle: "none", margin: "0 0 16px", padding: "0", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "12px" }}>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "14px", padding: "16px", display: "flex", gap: "12px", alignItems: "flex-start", minWidth: "0" }}><span className="num" style={{ width: "30px", height: "30px", borderRadius: "999px", background: "#1E3AC8", color: "#FFFFFF", fontWeight: "800", fontSize: "14px", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>1</span><span style={{ fontSize: "15px" }}><strong style={{ display: "block" }}>Người mua thanh toán</strong>Chuyển khoản QR khi đặt đơn, hoặc COD khi nhận hàng.</span></li>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "14px", padding: "16px", display: "flex", gap: "12px", alignItems: "flex-start", minWidth: "0" }}><span className="num" style={{ width: "30px", height: "30px", borderRadius: "999px", background: "#1E3AC8", color: "#FFFFFF", fontWeight: "800", fontSize: "14px", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>2</span><span style={{ fontSize: "15px" }}><strong style={{ display: "block" }}>ReFit giữ tiền</strong>Trong suốt 7 ngày đổi trả kể từ ngày giao.</span></li>
      <li style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "14px", padding: "16px", display: "flex", gap: "12px", alignItems: "flex-start", minWidth: "0" }}><span className="num" style={{ width: "30px", height: "30px", borderRadius: "999px", background: "#1E3AC8", color: "#FFFFFF", fontWeight: "800", fontSize: "14px", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>3</span><span style={{ fontSize: "15px" }}><strong style={{ display: "block" }}>Hết hạn đổi trả</strong>Không có yêu cầu đổi trả nào đang xử lý.</span></li>
      <li style={{ background: "#E3F9EF", borderRadius: "14px", padding: "16px", display: "flex", gap: "12px", alignItems: "flex-start", minWidth: "0", color: "#005236" }}><span className="num" style={{ width: "30px", height: "30px", borderRadius: "999px", background: "#006B46", color: "#FFFFFF", fontWeight: "800", fontSize: "14px", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>4</span><span style={{ fontSize: "15px" }}><strong style={{ display: "block" }}>Chuyển cho người bán</strong>Trong vòng 24 giờ, vào tài khoản ngân hàng.</span></li>
      </ol>
      <div className="esc" style={{ margin: "0 0 16px", background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "20px 24px", display: "flex", flexWrap: "wrap", gap: "16px 28px", alignItems: "center" }}>
      <div style={{ flex: "0 1 300px", minWidth: "0", display: "flex", gap: "14px", alignItems: "center" }}>
      <div className="pic" style={{ width: "96px", height: "72px", borderRadius: "10px", flex: "none" }}><img alt="Ghế xếp gỗ nhỏ, ảnh ReFit chụp tại nhà người bán" src={imageUrl("listing-rf-gx-0236")} /></div>
      <div style={{ minWidth: "0" }}><span style={{ fontSize: "12px", fontWeight: "800", color: "#4F5973" }}>Ví dụ một món đã bán</span><strong style={{ display: "block", fontSize: "15px", lineHeight: "1.3" }}>Ghế xếp gỗ nhỏ</strong><span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>Giá bạn đặt {vnd(ESCROW_EXAMPLE.seller)} · nhận {vnd(ESCROW_EXAMPLE.receive)}</span></div>
      </div>
      <div className="pt" style={{ flex: "1 1 420px", minWidth: "0" }} role="img" aria-label={`Ngày giao, ngày 1 còn 6 ngày đổi trả, hết hạn đổi trả sau ngày 7, người bán nhận ${vnd(ESCROW_EXAMPLE.receive)} trong 24 giờ sau đó`}>
      <div className="pt-line"><span className="pt-fill" style={{ width: "12.5%" }}></span></div>
      <span className="pt-dot" style={{ left: "0" }}></span>
      <span className="pt-dot" style={{ left: "12.5%", background: "#1E3AC8" }}></span>
      <span className="pt-dot" style={{ left: "87.5%" }}></span>
      <span className="pt-dot" style={{ left: "100%", borderColor: "#006B46", background: "#2CE69B" }}></span>
      <span className="pt-lab" style={{ left: "-8px", top: "66px" }}><strong>Ngày giao</strong>Đã giao</span>
      <span className="pt-lab pt-today" style={{ left: "12.5%", top: "0", transform: "translateX(-30%)" }}><strong style={{ color: "#1E3AC8" }}>Ngày 1</strong>Còn 6 ngày đổi trả</span>
      <span className="pt-lab" style={{ left: "87.5%", top: "66px", transform: "translateX(-100%)", textAlign: "right", paddingRight: "6px" }}><strong>Ngày 7</strong>Hết hạn đổi trả</span>
      <span className="pt-lab" style={{ right: "-8px", top: "0", textAlign: "right" }}><strong style={{ color: "#006B46" }}>Trong 24 giờ</strong>Nhận <span className="num">{vnd(ESCROW_EXAMPLE.receive)}</span></span>
      </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "16px" }}>
      <div style={{ flex: "1 1 380px", minWidth: "0", background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "22px" }}>
      <h3 style={{ margin: "0 0 12px", fontSize: "17px", fontWeight: "800" }}>Phương thức thanh toán cho người mua</h3>
      <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "10px", fontSize: "15px" }}>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect><path d="M14 14h3v3h-3zM18 18h3v3h-3z"></path></svg>Chuyển khoản ngân hàng qua mã QR ngay khi đặt đơn.</li>
      <li style={{ display: "flex", gap: "10px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "3px" }}><rect x="2" y="6" width="20" height="12" rx="2"></rect><circle cx="12" cy="12" r="2.5"></circle></svg>Thanh toán khi nhận hàng (COD) cho nhân viên Giao vận.</li>
      </ul>
      </div>
      <div style={{ flex: "1 1 380px", minWidth: "0", background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "22px" }}>
      <h3 style={{ margin: "0 0 12px", fontSize: "17px", fontWeight: "800" }}>Thời điểm chuyển tiền cho người bán</h3>
      <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Sau khi người mua nhận đồ đủ 7 ngày và không có yêu cầu đổi trả nào đang xử lý, ReFit chuyển khoản vào tài khoản ngân hàng của người bán trong vòng 24 giờ. Số tiền là giá bạn đặt trừ hoa hồng ReFit, cộng phần giảm 30% hoa hồng nếu món đồ bán ra từ ngày 15 trở đi.</p>
      </div>
      </div>
      </section>

      <section id="faq" aria-labelledby="faq-h" className="faq" style={{ maxWidth: "1280px", margin: "0 auto", padding: "72px 24px 0", display: "flex", flexWrap: "wrap", gap: "24px 64px" }}>
      <div style={{ flex: "1 1 280px", minWidth: "0" }}>
      <h2 id="faq-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Câu hỏi thường gặp</h2>
      <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Giải đáp 8 thắc mắc phổ biến nhất của người mua và người bán trên ReFit.</p>
      </div>
      <div style={{ flex: "3 1 600px", minWidth: "0", borderTop: "1.5px solid #D9E0EA" }}>
      <details open style={{ borderBottom: "1.5px solid #D9E0EA" }}>
      <summary>ReFit có tự bán đồ hay sửa đồ cũ không?</summary>
      <p style={{ margin: "0 0 18px", color: "#2D354C" }}>Không. ReFit là sàn kết nối người bán và người mua đồ nội thất cũ tại Hà Nội. Mỗi tin đăng thuộc về một người bán cụ thể. ReFit chỉ kiểm định, làm sạch, chụp ảnh, dán Tem kiểm định QR và giao nhận, không nhận sửa đồ hỏng.</p>
      </details>
      <details style={{ borderBottom: "1.5px solid #D9E0EA" }}>
      <summary>Trong thời gian chờ bán, đồ của tôi được để ở đâu?</summary>
      <p style={{ margin: "0 0 18px", color: "#2D354C" }}>Đồ vẫn để tại nhà bạn từ lúc Kiểm định viên kiểm tra xong cho đến khi có người đặt mua. Khi có đơn, đội Giao vận của ReFit sẽ hẹn lịch đến lấy trực tiếp và giao thẳng cho người mua.</p>
      </details>
      <details style={{ borderBottom: "1.5px solid #D9E0EA" }}>
      <summary>Combo ReFit ghép và Nguyên bộ từ 1 người bán khác nhau thế nào?</summary>
      <p style={{ margin: "0 0 18px", color: "#2D354C" }}>Nguyên bộ từ 1 người bán là tập hợp các món do cùng một người bán đăng lên; nếu người bán chọn Chỉ bán cả bộ thì các món không tách lẻ. Combo ReFit ghép do đội ngũ ReFit kết hợp từ các Món lẻ của nhiều người bán sao cho đồng bộ và đủ ít nhất 3 món gồm các món chính. Với combo ReFit ghép, bạn có thể bấm Đổi món hoặc bỏ bớt món phụ ngay trên trang chi tiết. Cả hai loại combo đều được Miễn phí giao.</p>
      </details>
      <details style={{ borderBottom: "1.5px solid #D9E0EA" }}>
      <summary>Hoa hồng và phí của ReFit được tính như thế nào, ai trả khoản nào?</summary>
      <p style={{ margin: "0 0 18px", color: "#2D354C" }}>Người bán tự đặt giá, ReFit trừ hoa hồng 15% (giá đến 200.000 ₫) hoặc 20% (trên 200.000 ₫). Giá đăng trên web đã gồm phí duy trì sàn do người mua trả, còn phí giao tính riêng theo giá tham khảo Be. Ví dụ: bán 200.000 ₫ thì giá đăng là 210.000 ₫, người bán nhận 170.000 ₫ và ReFit thu 30.000 ₫. Mỗi khoản làm tròn đến 1.000 ₫, không có mức phí tối thiểu; người bán xem đầy đủ bảng tách giá ở Kênh người bán.</p>
      </details>
      <details style={{ borderBottom: "1.5px solid #D9E0EA" }}>
      <summary>Nếu sau 14 ngày mà đồ của tôi vẫn chưa có người mua thì sao?</summary>
      <p style={{ margin: "0 0 18px", color: "#2D354C" }}>Theo cam kết bán trong 14 ngày, nếu món đồ được bán từ ngày 15 trở đi, ReFit tự động giảm 30% hoa hồng. Giá đăng không đổi và phần hoa hồng giảm sẽ cộng thẳng vào tiền trả cho bạn. Sau ngày 21, tin vẫn hiển thị với hoa hồng đã giảm, ReFit gợi ý điều chỉnh giá và bạn luôn có quyền rút tin miễn phí bất cứ lúc nào.</p>
      </details>
      <details style={{ borderBottom: "1.5px solid #D9E0EA" }}>
      <summary>Kiểm định viên đến nhà nhưng đồ không đạt tiêu chí thì tôi có mất phí không?</summary>
      <p style={{ margin: "0 0 18px", color: "#2D354C" }}>Không. Nếu món đồ có lỗi kết cấu cần sửa hoặc không đạt tiêu chí kiểm định, Kiểm định viên sẽ thông báo rõ lý do từ chối và không thu bất kỳ khoản phí nào.</p>
      </details>
      <details style={{ borderBottom: "1.5px solid #D9E0EA" }}>
      <summary>Lỗi đã ghi nhận trên tem và lỗi ẩn khác nhau ra sao?</summary>
      <p style={{ margin: "0 0 18px", color: "#2D354C" }}>Lỗi đã ghi nhận là các vết xước, bong sơn, vết ố hoặc lỗi nhỏ đã được Kiểm định viên phát hiện, ghi lên Tem kiểm định QR và chụp rõ trong ảnh để bạn cân nhắc trước khi mua, nên không thuộc diện đổi trả. Lỗi ẩn là lỗi kết cấu hoặc chức năng có sẵn trước khi giao nhưng chưa có trên tem và ảnh, được áp dụng Đổi trả 7 ngày với lỗi ẩn miễn phí lấy lại.</p>
      </details>
      <details style={{ borderBottom: "1.5px solid #D9E0EA" }}>
      <summary>Người mua và người bán có liên hệ trực tiếp với nhau không?</summary>
      <p style={{ margin: "0 0 18px", color: "#2D354C" }}>Không. Trên tin đăng, người mua chỉ thấy quận của người bán (ví dụ: Người bán ở Cầu Giấy) để đảm bảo riêng tư. Mọi khâu kiểm tra, giao nhận, thanh toán và đổi trả đều do ReFit điều phối trực tiếp.</p>
      </details>
      </div>
      </section>

      <section id="lien-he" aria-labelledby="ct-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "72px 24px 72px" }}>
      <div className="panel" style={{ background: "#E9EEF5", borderRadius: "20px", padding: "32px", display: "flex", flexWrap: "wrap", gap: "24px 40px", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 360px", minWidth: "0", display: "flex", flexDirection: "column", gap: "10px", alignItems: "flex-start" }}>
      <h2 id="ct-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Cần hỗ trợ thêm?</h2>
      <p style={{ margin: "0", fontSize: "16px", color: "#2D354C" }}>Đội ngũ hỗ trợ của ReFit làm việc từ 8:00 đến 21:00 mỗi ngày, kể cả cuối tuần.</p>
      <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "8px" }}><Link className="btn btn-ink btn-lg" to="/sell">Đăng bán đồ cũ</Link><Link className="btn btn-ghost btn-lg" to="/combos">Xem combo đang bán</Link></div>
      </div>
      <dl style={{ flex: "1.4 1 480px", minWidth: "0", margin: "0", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px 24px", fontSize: "15px" }}>
      <div><dt style={{ fontSize: "13px", fontWeight: "700", color: "#4F5973" }}>Hotline / Zalo</dt><dd style={{ margin: "2px 0 0" }}><a className="num" href={HOTLINE_TEL} style={{ fontSize: "20px", fontWeight: "800", color: "#1E3AC8" }}>{HOTLINE}</a></dd></div>
      <div><dt style={{ fontSize: "13px", fontWeight: "700", color: "#4F5973" }}>Email</dt><dd style={{ margin: "2px 0 0" }}><a href={`mailto:${EMAIL}`} style={{ fontSize: "20px", fontWeight: "800", color: "#1E3AC8" }}>{EMAIL}</a></dd></div>
      <div><dt style={{ fontSize: "13px", fontWeight: "700", color: "#4F5973" }}>Giờ làm việc</dt><dd style={{ margin: "2px 0 0", fontWeight: "700" }}>{HOURS}</dd></div>
      <div><dt style={{ fontSize: "13px", fontWeight: "700", color: "#4F5973" }}>Văn phòng điều phối</dt><dd style={{ margin: "2px 0 0", fontWeight: "700" }}>{OFFICE}<span style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#4F5973" }}>Văn phòng không trưng bày sản phẩm và không nhận giao dịch trực tiếp tại quầy.</span></dd></div>
      <div style={{ gridColumn: "1 / -1" }}><dt style={{ fontSize: "13px", fontWeight: "700", color: "#4F5973" }}>8 quận phục vụ</dt><dd style={{ margin: "2px 0 0", fontWeight: "700" }}>{DISTRICTS.join(", ")}</dd></div>
      </dl>
      </div>
      </section>
      </main>
    </StoreLayout>
  );
}
