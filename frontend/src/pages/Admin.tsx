// Bảng điều phối (design Admin.dc.html): title, KPI tiles, the sub-tabs the role may open and the open tab.
// The tab is the last path segment: /admin/listings|orders|appointments|returns. A tab's filter is ?f=.
import type { ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { useMe } from "../api/auth";
import { AdminShell } from "../components/AdminShell";
import { canAny, canSection, type Perm } from "../lib/roles";
import { ROLE_LABEL } from "../lib/status";
import AppointmentsTab from "./admin/AppointmentsTab";
import ListingsTab from "./admin/ListingsTab";
import OrdersTab from "./admin/OrdersTab";
import ReturnsTab from "./admin/ReturnsTab";
import { longDate, onDispatchBoard, useAdminAppointments, useAdminListings, useAdminOrders, useAdminReturns, useRole, useSummary } from "./admin/shared";
import { I } from "./admin/ui";
import "./admin/admin.css";

type TabId = "listings" | "orders" | "appointments" | "returns";

const TABS: readonly { id: TabId; label: string; icon: ReactNode; perms: readonly Perm[]; title: string }[] = [
  { id: "listings", label: "Tin đăng và combo", icon: I.tag, perms: ["listings"], title: "Điều phối vận hành · Pre-loved ReFit" },
  { id: "orders", label: "Đơn hàng", icon: I.truck, perms: ["orders", "delivery"], title: "Đơn hàng và giao vận · Pre-loved ReFit" },
  { id: "appointments", label: "Lịch hẹn kiểm định", icon: I.calendarSm, perms: ["appointments"], title: "Lịch hẹn kiểm định · Pre-loved ReFit" },
  { id: "returns", label: "Đổi trả 7 ngày", icon: I.undoSm, perms: ["returns", "delivery"], title: "Đổi trả 7 ngày · Pre-loved ReFit" },
];

export default function Admin() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const me = useMe().data;
  const role = useRole();
  const open = TABS.filter((t) => role && canAny(role, t.perms));
  const may = (id: TabId) => open.some((t) => t.id === id);
  const tab = open.find((t) => pathname.endsWith(`/${t.id}`));

  const summary = useSummary().data;
  const listings = useAdminListings(may("listings")).data;
  const orders = useAdminOrders(may("orders")).data;
  const appts = useAdminAppointments(may("appointments")).data;
  const returns = useAdminReturns(may("returns")).data;

  if (!role) return null;
  const first = open[0];
  if (!tab) return <Navigate to={first ? `/admin/${first.id}` : "/"} replace />;

  const go = (id: TabId, filter?: string) => navigate(`/admin/${id}${filter ? `?f=${filter}` : ""}`);
  const count: Record<TabId, number | undefined> = {
    listings: listings?.filter(onDispatchBoard).length,
    orders: orders?.orders.length,
    appointments: appts?.length,
    returns: returns?.returns.length,
  };

  const n = (v: number | undefined) => v ?? 0;
  const kpis = [
    { tab: "orders" as const, icon: I.box, label: "Đơn chờ xác nhận", n: summary?.orders_pending, hot: n(summary?.orders_pending) > 0, filter: "pending",
      hint: n(summary?.orders_pending) ? "Gọi xác nhận và phân công Giao vận" : "Không có đơn mới cần gọi", hs: n(summary?.orders_pending) ? "Cần gọi xác nhận" : "Không có đơn mới" },
    { tab: "appointments" as const, icon: I.calendar, label: "Lịch hẹn chờ xác nhận", n: summary?.appointments_new, hot: n(summary?.appointments_new) > 0, filter: "new",
      hint: n(summary?.appointments_new) ? "Xác nhận khung giờ qua điện thoại hoặc Zalo" : "Không có lịch hẹn mới", hs: n(summary?.appointments_new) ? "Gọi hoặc Zalo" : "Không có lịch mới" },
    { tab: "listings" as const, icon: I.timer, label: "Tin quá 14 ngày", n: summary?.listings_late, hot: n(summary?.listings_late) > 0, filter: "over",
      hint: "Đã áp dụng giảm 30% hoa hồng từ ngày 15", hs: "Hoa hồng đã giảm 30%" },
    { tab: "returns" as const, icon: I.undo, label: "Yêu cầu đổi trả mới", n: summary?.returns_new, hot: n(summary?.returns_new) > 0, filter: "new",
      hint: n(summary?.returns_new) ? "Cần phản hồi người mua trong 48 giờ" : "Không có yêu cầu mới", hs: n(summary?.returns_new) ? "Trả lời trong 48 giờ" : "Không có yêu cầu mới" },
  ].filter((k) => may(k.tab));

  return (
    <AdminShell page="admin" title={tab.title}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "16px 32px", alignItems: "flex-end", justifyContent: "space-between" }}>
        <div style={{ maxWidth: "760px" }}>
          <p className="eyebrow">{me ? `${me.name} · ${ROLE_LABEL[role]}` : ""}{summary ? ` · ${longDate(summary.today)}` : ""}</p>
          <h1 style={{ margin: "0", fontSize: "32px", lineHeight: "1.12", fontWeight: "800" }}>Bảng điều phối</h1>
          <p style={{ margin: "6px 0 0", color: "#4F5973" }}>Theo dõi tin đăng, đơn hàng, lịch hẹn kiểm định tại nhà và yêu cầu Đổi trả 7 ngày với lỗi ẩn tại Hà Nội.</p>
        </div>
        <div className="m-stack" style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          {may("listings") && <button type="button" className="btn btn-ink" onClick={() => navigate("/admin/listings?ghep=1")}>{I.plus}Ghép combo mới</button>}
          {canSection(role, "qc") && <Link className="btn btn-ghost" to="/admin/qc">Mở màn hình kiểm định</Link>}
        </div>
      </div>

      <section className="kpis" aria-label="Việc cần xử lý" style={{ marginTop: "20px", display: "grid", gridTemplateColumns: `repeat(${Math.max(kpis.length, 2)}, minmax(0, 1fr))`, gap: "12px" }}>
        {kpis.map((k) => (
          <button key={k.label} type="button" className="kpi" data-hot={k.hot} onClick={() => go(k.tab, k.n ? k.filter : undefined)} aria-label={`${k.label}: ${k.n ?? "đang tải"}. Mở danh sách`}>
            <span className="kpi-ic">{k.icon}</span>
            <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: "0" }}>
              <span style={{ fontSize: "13px", fontWeight: "700", color: "#2D354C" }}>{k.label}</span>
              <span className="num kv" style={{ fontSize: "30px", lineHeight: "1.1", fontWeight: "800" }}>{k.n ?? "–"}</span>
              <span className="kh" style={{ fontSize: "13px", color: "#4F5973" }}>{k.hint}</span>
              <span className="khs" style={{ fontSize: "12px", color: "#4F5973" }}>{k.hs}</span>
            </span>
          </button>
        ))}
      </section>

      <div role="tablist" aria-label="Các nhóm công việc điều phối" className="a-tabs" style={{ marginTop: "24px" }}>
        {open.map((t) => (
          <button key={t.id} type="button" role="tab" className="a-tab" aria-selected={t.id === tab.id} aria-controls="a-panel" onClick={() => go(t.id)}>
            {t.icon}{t.label} <span className="cnt num">{count[t.id] ?? "–"}</span>
          </button>
        ))}
      </div>

      <div id="a-panel" role="tabpanel" aria-label={tab.label}>
        {tab.id === "listings" && <ListingsTab />}
        {tab.id === "orders" && <OrdersTab />}
        {tab.id === "appointments" && <AppointmentsTab />}
        {tab.id === "returns" && <ReturnsTab />}
      </div>
    </AdminShell>
  );
}
