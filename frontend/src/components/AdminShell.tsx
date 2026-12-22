import { useQueryClient } from "@tanstack/react-query";
import type { ChangeEvent, MouseEvent, ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { login, logout, ME_KEY, useMe } from "../api/auth";
import { asRole, can, canSection, roleHome, type Role, type Section } from "../lib/roles";
import { DEMO_PASSWORD, DEMO_STAFF, HOTLINE, OFFICE } from "../lib/site";
import { ROLE_LABEL } from "../lib/status";
import "./AdminShell.css";
import { Logo } from "./Logo";
import { MobileMenu, navLinks, PERSON, SkipLink, under, type NavItem } from "./SiteHeader";
import { ROOT_STYLE } from "./StoreLayout";
import { Toast, useToast } from "./Toast";

const SECTIONS: readonly (NavItem & { section: Section })[] = [
  { section: "dispatch", label: "Điều phối", to: "/admin/listings", active: under("/admin/listings", "/admin/orders", "/admin/appointments", "/admin/returns") },
  { section: "qc", label: "Kiểm định và tem QR", to: "/admin/qc", active: under("/admin/qc") },
  { section: "users", label: "Tài khoản và phân quyền", to: "/admin/users", active: under("/admin/users") },
];
const STOREFRONT: NavItem = { label: "Xem trang bán hàng", to: "/", active: () => false };

/** The tabs a role may open. Without the listings permission (Giao vận), Điều phối opens on orders. */
export function adminTabs(role: Role | null): NavItem[] {
  if (!role) return [STOREFRONT];
  const tabs = SECTIONS.filter((s) => canSection(role, s.section));
  return [...tabs.map((t) => (t.section === "dispatch" && !can(role, "listings") ? { ...t, to: "/admin/orders" } : t)), STOREFRONT];
}

const LOGOUT_ICON = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 4h4v16h-4M10 16l-4-4 4-4M6 12h10"></path></svg>;

/**
 * Staff page (Admin.dc.html): dark top bar with the NỘI BỘ badge, the tabs the signed-in role may
 * open, the demo staff switcher and Đăng xuất; a centred `<main id="noi-dung">` holds the page; a
 * one-line footer. Pages render only their content inside.
 */
export function AdminShell({ page, title, children }: { page: string; title: string; children: ReactNode }) {
  const me = useMe().data;
  const role = asRole(me?.role);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const tabs = adminTabs(role);
  const who = me && role ? `${me.name} · ${ROLE_LABEL[role]}` : "";

  // Signs in as another demo staff member, then stays on this page if the new role may open it.
  const onSwitch = async (e: ChangeEvent<HTMLSelectElement>) => {
    try {
      const next = await login({ login: e.target.value, password: DEMO_PASSWORD, remember: false });
      queryClient.setQueryData(ME_KEY, next);
      await queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== ME_KEY[0] });
      const nextRole = asRole(next.role);
      const here = SECTIONS.find((s) => s.active(pathname));
      if (!nextRole || !here || !canSection(nextRole, here.section)) navigate(nextRole ? roleHome(nextRole) : "/login", { replace: true });
      toast(`Đã chuyển sang ${next.name}${nextRole ? ` · ${ROLE_LABEL[nextRole]}` : ""}`);
    } catch (error) {
      toast((error as Error).message);
    }
  };

  const onLogout = async (e: MouseEvent) => {
    e.preventDefault();
    await logout().catch(() => undefined);
    queryClient.setQueryData(ME_KEY, null);
    navigate("/login");
  };

  const current = DEMO_STAFF.find((s) => s.name === me?.name);

  return (
    <div className="rf" data-page={page} data-shell="admin" style={{ ...ROOT_STYLE, fontSize: "15px" }}>
      <title>{title}</title>
      <SkipLink />
      <header className="site-hdr on-red" style={{ background: "#070B1C", color: "#FFFFFF", position: "relative", zIndex: "2" }}>
        <div style={{ maxWidth: "1360px", margin: "0 auto", padding: "10px 24px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 28px" }}>
          <Link to={role ? roleHome(role) : "/admin"} aria-label="ReFit Nội bộ, về Bảng điều phối" style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "44px", textDecoration: "none", color: "#FFFFFF" }}>
            <Logo variant="admin" />
            <span style={{ fontSize: "12px", fontWeight: "800", letterSpacing: "0.06em", padding: "2px 8px", border: "1.5px solid #FFFFFF", borderRadius: "6px" }}>NỘI BỘ</span>
          </Link>
          <nav className="main-nav" aria-label="Điều hướng hệ thống nội bộ" style={{ display: "flex", flexWrap: "wrap", gap: "0 22px", flex: "1 1 auto" }}>
            {navLinks(tabs, "nav-link", pathname)}
          </nav>
          <div className="hdr-icons" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {me && (
              <label className="hdr-staff" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span className="sr">Chuyển tài khoản nhân viên mẫu</span>
                {PERSON}
                <select className="staff-sel" value={current?.login ?? ""} onChange={onSwitch}>
                  {!current && <option value="">{who}</option>}
                  {DEMO_STAFF.map((s) => <option key={s.login} value={s.login}>{`${s.name} · ${ROLE_LABEL[s.role]}`}</option>)}
                </select>
              </label>
            )}
            <a className="icon-link" href="/login" aria-label="Đăng xuất" onClick={onLogout}>{LOGOUT_ICON}<span className="m-hide">Đăng xuất</span></a>
          </div>
          <MobileMenu label="Menu nội bộ">
            {navLinks(tabs, "m-link", pathname)}
            <a className="m-link" href="/login" onClick={onLogout}>{who ? `Đăng xuất · ${who}` : "Đăng xuất"}</a>
          </MobileMenu>
        </div>
      </header>
      <main id="noi-dung" style={{ maxWidth: "1360px", margin: "0 auto", padding: "28px 24px 80px" }}>{children}</main>
      <footer className="admin-foot">
        <div className="admin-foot-in">
          <span>{page === "admin-qc" ? "Pre-loved ReFit · Khu vận hành nội bộ" : `Pre-loved ReFit · Khu điều phối nội bộ · ${OFFICE.replace(", Hà Nội", "")} · Hotline ${HOTLINE}`}</span>
          <Link to="/">Xem trang bán hàng</Link>
        </div>
      </footer>
      <Toast />
    </div>
  );
}
