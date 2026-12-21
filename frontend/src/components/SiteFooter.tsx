import { Link } from "react-router";
import { DISTRICTS, EMAIL, HOTLINE, HOTLINE_TEL, HOURS, OFFICE } from "../lib/site";
import { Logo } from "./Logo";

const COLUMNS = [
  {
    id: "ft-shop",
    className: "rf-foot-col rf-foot-shop",
    title: "Mua sắm",
    links: [
      ["Combo góc học tập", "/combos"],
      ["Combo góc sửa soạn", "/combos"],
      ["Món lẻ", "/items"],
      ["Giỏ hàng", "/cart"],
    ],
  },
  {
    id: "ft-seller",
    className: "rf-foot-col",
    title: "Người bán",
    links: [
      ["Đăng bán", "/sell"],
      ["Kênh người bán", "/partner"],
      ["Phí & cam kết 14 ngày", "/about#phi"],
      ["Tiền bán hàng", "/partner/payouts"],
    ],
  },
  {
    id: "ft-help",
    className: "rf-foot-col rf-foot-help",
    title: "Hỗ trợ",
    links: [
      ["Đổi trả 7 ngày với lỗi ẩn", "/about#doi-tra"],
      ["Tiêu chí nhận đồ", "/about#tieu-chi"],
      ["Tem kiểm định QR", "/tem"],
      ["Câu hỏi thường gặp", "/about#faq"],
    ],
  },
] as const;

/** The footer of every storefront and seller page (arena/chrome/footer.html). Admin pages use a one-line footer. */
export function SiteFooter() {
  return (
    <footer className="rf-foot" aria-label="Thông tin ReFit">
      <div className="rf-foot-band" aria-hidden="true"></div>
      <div className="rf-foot-grid">
        <div className="rf-foot-col rf-foot-brand" style={{ gridColumn: "1 / -1", borderRight: "0", borderBottom: "1px solid #D9E0EA", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px 40px" }}>
          <Link to="/" aria-label="Pre-loved ReFit — về trang chủ" style={{ display: "inline-flex", alignItems: "center", gap: "10px", textDecoration: "none", color: "#0E1635" }}>
            <Logo variant="footer" />
          </Link>
          <p className="rf-foot-tag" style={{ margin: "0", maxWidth: "420px", flex: "1 1 280px" }}>Sàn kết nối mua bán đồ nội thất cũ tại Hà Nội, có kiểm định tại nhà và minh bạch từng vết xước.</p>
          <ul className="rf-foot-contact" style={{ margin: "0" }}>
            <li>Hotline / Zalo: <a className="num" href={HOTLINE_TEL}>{HOTLINE}</a></li>
            <li>Email: <a href={`mailto:${EMAIL}`}>{EMAIL}</a></li>
            <li>Giờ hỗ trợ: {HOURS}</li>
          </ul>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.id} className={col.className} aria-labelledby={col.id}>
            <h2 id={col.id} className="rf-foot-h">{col.title}</h2>
            <ul className="rf-foot-list">
              {col.links.map(([label, to]) => <li key={label}><Link className="rf-foot-link" to={to}>{label}</Link></li>)}
            </ul>
          </nav>
        ))}
        <div className="rf-foot-col rf-foot-where">
          <h2 className="rf-foot-h">Văn phòng &amp; khu vực phục vụ</h2>
          <ul className="rf-foot-addrs">
            <li className="rf-foot-addr"><span>Văn phòng điều phối</span>{OFFICE}</li>
            <li className="rf-foot-addr"><span>Khu vực phục vụ</span>{DISTRICTS.join(", ")}</li>
          </ul>
          <p style={{ margin: "14px 0 0", fontSize: "13px", color: "#4F5973" }}>Văn phòng điều phối, không trưng bày đồ. Đồ ở tại nhà người bán đến khi có đơn.</p>
        </div>
      </div>
      <div style={{ borderTop: "1px solid #D9E0EA" }}>
        <p style={{ maxWidth: "1280px", margin: "0 auto", padding: "16px 24px", fontSize: "13px", color: "#4F5973" }}>© 2026 Pre-loved ReFit. Phục vụ tại {DISTRICTS.length} quận Hà Nội.</p>
      </div>
    </footer>
  );
}
