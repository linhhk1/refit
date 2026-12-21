import { useEffect } from "react";
import { createBrowserRouter, Navigate, Outlet, ScrollRestoration, useLocation, useParams, type RouteObject } from "react-router";
import { RequireRole } from "./components/RequireRole";
import { useMe } from "./api/auth";
import { asRole, roleHome, rolesWith, SECTION_PERMS, STAFF_ROLES } from "./lib/roles";
import NotFound from "./pages/NotFound";

/** One lazily loaded file in src/pages/ per page. */
const page = (load: () => Promise<{ default: React.ComponentType }>): Pick<RouteObject, "lazy"> => ({
  lazy: async () => ({ Component: (await load()).default }),
});

function Root() {
  return (
    <>
      {/* Keyed by URL: every full page load starts with the key "default", which would restore another page's offset. */}
      <ScrollRestoration getKey={(location) => location.pathname + location.search} />
      <HashScroll />
      <Outlet />
    </>
  );
}

/** A redirect that keeps the `:code` segment: /passport/RF-KS-0170 → /tem/RF-KS-0170. */
function RedirectCode({ to }: { to: (code: string) => string }) {
  const { code = "" } = useParams();
  return <Navigate to={to(code)} replace />;
}

function StaffHome() {
  const role = asRole(useMe().data?.role);
  return <Navigate to={role ? roleHome(role) : "/login"} replace />;
}

const Auth = page(() => import("./pages/Auth"));
const Admin = page(() => import("./pages/Admin"));
const Detail = page(() => import("./pages/Detail"));
const Passport = page(() => import("./pages/Passport"));

export const routes: RouteObject[] = [
  {
    element: <Root />,
    children: [
      { path: "/", ...page(() => import("./pages/Home")) },
      { path: "/combos", ...page(() => import("./pages/Catalog")) },
      { path: "/combos/:code", ...Detail },
      { path: "/items", ...page(() => import("./pages/Items")) },
      // The same Detail page; it reads the kind (combo or item) from the path.
      { path: "/items/:code", ...Detail },
      { path: "/cart", ...page(() => import("./pages/Cart")) },
      // Tem kiểm định QR: the lookup page, and the page a tem's QR opens.
      { path: "/tem", ...Passport },
      { path: "/tem/:code", ...Passport },
      { path: "/passport", element: <Navigate to="/tem" replace /> },
      { path: "/passport/:code", element: <RedirectCode to={(code) => `/tem/${code}`} /> },
      { path: "/sell", ...page(() => import("./pages/Sell")) },
      { path: "/about", ...page(() => import("./pages/About")) },
      { path: "/login", ...Auth },
      { path: "/register", ...Auth },
      {
        element: <RequireRole />,
        children: [{ path: "/account", ...page(() => import("./pages/Account")) }],
      },
      {
        element: <RequireRole roles={["seller"]} refusal="Trang này dành cho tài khoản người bán. Muốn bán đồ, vào mục Đăng bán." />,
        children: [
          { path: "/partner", ...page(() => import("./pages/Partner")) },
          // The inspection result of one appointment: grades, defects, fee, accept.
          { path: "/partner/appointments/:code", ...page(() => import("./pages/Quote")) },
          { path: "/partner/quotes/:code", element: <RedirectCode to={(code) => `/partner/appointments/${code}`} /> },
          { path: "/partner/payouts", ...page(() => import("./pages/Payout")) },
        ],
      },
      {
        // /admin/listings for Quản trị and Vận hành; Kiểm định viên and Giao vận land on their own section.
        element: <RequireRole roles={STAFF_ROLES} />,
        children: [{ path: "/admin", element: <StaffHome /> }],
      },
      {
        element: <RequireRole roles={rolesWith(SECTION_PERMS.dispatch)} />,
        children: [
          // Điều phối: the tab is the last path segment.
          { path: "/admin/listings", ...Admin },
          { path: "/admin/orders", ...Admin },
          { path: "/admin/appointments", ...Admin },
          { path: "/admin/returns", ...Admin },
        ],
      },
      {
        element: <RequireRole roles={rolesWith(SECTION_PERMS.qc)} />,
        children: [{ path: "/admin/qc", ...page(() => import("./pages/AdminQC")) }],
      },
      {
        element: <RequireRole roles={rolesWith(SECTION_PERMS.users)} />,
        children: [{ path: "/admin/users", ...page(() => import("./pages/AdminUsers")) }],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
];

/** ScrollRestoration scrolls to a #hash only if the target exists on arrival. Pages that render after a query (/tem/RF-GX-0236#doi-tra) get a second try once the target appears. */
function HashScroll() {
  const { hash, key } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const id = decodeURIComponent(hash.slice(1));
    const target = () => document.getElementById(id);
    if (target()) return;
    const watch = new MutationObserver(() => {
      const el = target();
      if (!el) return;
      watch.disconnect();
      el.scrollIntoView();
    });
    watch.observe(document.body, { childList: true, subtree: true });
    const stop = setTimeout(() => watch.disconnect(), 5000);
    return () => {
      watch.disconnect();
      clearTimeout(stop);
    };
  }, [hash, key]);
  return null;
}

export const router = createBrowserRouter(routes);
