import { Link } from "react-router";
import { StoreLayout } from "../components/StoreLayout";

/** Where people who hit a dead link most often meant to go: an old QR link, a sold item, the sell form. */
const RECOVERY = [
  { to: "/tem", title: "Tem kiểm định QR", text: "Nhập mã trên tem để xem kết quả kiểm định và gửi yêu cầu đổi trả." },
  { to: "/items", title: "Món lẻ đang bán", text: "Món bạn tìm có thể đã bán. Xem các món đang có." },
  { to: "/sell", title: "Đăng bán đồ cũ", text: "Đặt lịch để ReFit đến kiểm định, chụp ảnh và đăng bán giúp bạn." },
];

const ARROW = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d="M5 12h14M13 6l6 6-6 6"></path></svg>;

export default function NotFound() {
  return (
    <StoreLayout page="not-found" title="Pre-loved ReFit · Không tìm thấy trang">
      <main id="noi-dung" style={{ maxWidth: "1280px", margin: "0 auto", padding: "96px 24px 112px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 400px), 1fr))", gap: "40px 64px", alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "16px" }}>
          <p style={{ margin: "0", fontSize: "14px", fontWeight: "800", letterSpacing: "0", color: "#1E3AC8" }}>Lỗi 404</p>
          <h1 style={{ margin: "0", fontSize: "clamp(30px, 3.4vw, 46px)", lineHeight: "1.12", fontWeight: "800" }}>Không tìm thấy trang</h1>
          <p style={{ margin: "0", fontSize: "17px", color: "#2D354C", maxWidth: "560px" }}>Trang này không còn hoặc đã chuyển sang địa chỉ khác. Quay về trang chủ hoặc xem các combo đang có.</p>
          <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "8px", alignSelf: "stretch" }}>
            <Link className="btn btn-ink btn-lg" to="/">Về trang chủ</Link>
            <Link className="btn btn-ghost btn-lg" to="/combos">Xem combo</Link>
          </div>
        </div>
        <nav aria-labelledby="nf-more" style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "20px", padding: "24px" }}>
          <h2 id="nf-more" style={{ margin: "0 0 8px", fontSize: "17px", fontWeight: "800" }}>Có thể bạn đang tìm</h2>
          <ul style={{ listStyle: "none", margin: "0", padding: "0" }}>
            {RECOVERY.map((r) => (
              <li key={r.to} style={{ borderTop: "1px solid #E9EEF5" }}>
                <Link to={r.to} style={{ display: "flex", alignItems: "center", gap: "16px", padding: "14px 0", textDecoration: "none", color: "#0E1635" }}>
                  <span style={{ flex: "1", minWidth: "0" }}>
                    <strong style={{ display: "block", fontSize: "16px" }}>{r.title}</strong>
                    <span style={{ display: "block", fontSize: "14px", color: "#2D354C" }}>{r.text}</span>
                  </span>
                  <span style={{ color: "#1E3AC8", display: "flex" }}>{ARROW}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </main>
    </StoreLayout>
  );
}
