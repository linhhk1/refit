import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { useMe } from "../api/auth";
import { useCart } from "../api/cart";
import { asRole } from "../lib/roles";
import { Logo } from "./Logo";

/** One header link: where it goes and the paths on which it carries aria-current="page". */
export interface NavItem {
  label: string;
  to: string;
  active: (path: string) => boolean;
}

export const exact = (...paths: string[]) => (path: string) => paths.includes(path);
export const under = (...prefixes: string[]) => (path: string) => prefixes.some((p) => path === p || path.startsWith(p + "/"));

const current = (on: boolean) => (on ? ("page" as const) : undefined);

export function navLinks(items: readonly NavItem[], className: string, path: string): ReactNode {
  return items.map((item) => (
    <Link key={item.label} className={className} to={item.to} aria-current={current(item.active(path))}>{item.label}</Link>
  ));
}

const BURGER = <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"></path></svg>;
export const PERSON = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path></svg>;
const CART = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.5"></circle><circle cx="18" cy="20" r="1.5"></circle><path d="M2 3h3l2.6 12.4a1 1 0 0 0 1 .8h9.7a1 1 0 0 0 1-.8L21 7H6"></path></svg>;

/**
 * The phone menu: a `<details>` that closes on navigation, on a tap outside, on a link tap and on
 * Escape (focus goes back to the burger). refit.css shows it below 900 px and hides `.main-nav`.
 */
export function MobileMenu({ label, children }: { label: string; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const { key } = useLocation();
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [key]);
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  const onKey = (e: KeyboardEvent<HTMLDetailsElement>) => {
    if (e.key !== "Escape" || !e.currentTarget.open) return;
    e.currentTarget.open = false;
    e.currentTarget.querySelector("summary")?.focus();
  };
  return (
    <details className="m-menu" ref={menu} onKeyDown={onKey}>
      <summary aria-label="Mở menu điều hướng">{BURGER}</summary>
      <nav className="m-menu-panel" aria-label={label} onClick={() => menu.current && (menu.current.open = false)}>{children}</nav>
    </details>
  );
}

/** The skip link every page puts first; its target is `<main id="noi-dung">`. */
export const SkipLink = () => <a className="rf-skip" href="#noi-dung">Chuyển đến nội dung chính</a>;

const NAV: readonly NavItem[] = [
  { label: "Trang chủ", to: "/", active: exact("/") },
  { label: "Combo", to: "/combos", active: under("/combos") },
  { label: "Món lẻ", to: "/items", active: under("/items") },
  // The appointment result page (Quote) belongs to the selling flow.
  { label: "Đăng bán", to: "/sell", active: under("/sell", "/partner/appointments") },
  { label: "Tem kiểm định QR", to: "/tem", active: under("/tem", "/passport") },
  { label: "Chính sách & FAQ", to: "/about", active: under("/about") },
];

/** Seller pages: the account icon opens Kênh người bán and is current on its own pages. */
const SELLER_PAGES = exact("/partner", "/partner/payouts");

/**
 * The midnight-navy storefront header (arena/chrome/header.html). A signed-in seller, or any visitor
 * on a /partner page, gets the seller variant: Tài khoản opens /partner as "Mở Kênh người bán".
 */
export function SiteHeader() {
  const { pathname } = useLocation();
  const me = useMe().data;
  const count = useCart().data?.count ?? 0;
  const seller = asRole(me?.role) === "seller" || under("/partner")(pathname);
  const buyerAccount = me ? "/account" : "/login";
  const mobile: readonly NavItem[] = [
    ...NAV.map((item) => (item.to === "/sell" ? { ...item, active: under("/sell") } : item)),
    { label: "Tài khoản", to: buyerAccount, active: exact("/account") },
    { label: "Kênh người bán", to: "/partner", active: under("/partner") },
  ];

  return (
    <header className="on-red site-hdr" style={{ background: "#0E1635", color: "#FFFFFF", lineHeight: "1.5", position: "relative", zIndex: "2" }}>
      <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "12px 24px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 28px" }}>
        <Link to="/" aria-label="Pre-loved ReFit — về trang chủ" style={{ display: "flex", alignItems: "center", gap: "10px", textDecoration: "none", color: "#FFFFFF", minHeight: "44px" }}>
          <Logo variant="header" />
        </Link>
        <nav className="main-nav" aria-label="Điều hướng chính" style={{ display: "flex", flexWrap: "wrap", gap: "0 22px", flex: "1 1 auto" }}>
          {navLinks(NAV, "nav-link", pathname)}
        </nav>
        <div className="hdr-icons" style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          {seller
            ? <Link className="icon-link" to="/partner" aria-label="Mở Kênh người bán" aria-current={current(SELLER_PAGES(pathname))}>{PERSON}Tài khoản</Link>
            : <Link className="icon-link" to={buyerAccount} aria-label="Mở tài khoản người mua" aria-current={current(pathname === "/account")}>{PERSON}Tài khoản</Link>}
          <Link className="icon-link" to="/cart" aria-label={count > 0 ? `Mở giỏ hàng, ${count} món` : "Mở giỏ hàng"} aria-current={current(pathname === "/cart")}>
            {CART}Giỏ hàng
            {count > 0 && <span className="num hdr-count">{count}</span>}
          </Link>
        </div>
        <MobileMenu label="Menu điều hướng">{navLinks(mobile, "m-link", pathname)}</MobileMenu>
      </div>
    </header>
  );
}
