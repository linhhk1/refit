import { useEffect, type ReactNode } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router";
import { useMe } from "../api/auth";
import { asRole, roleHome, type Role } from "../lib/roles";
import { useToast } from "./Toast";

/**
 * Renders its children (or the child routes) only for a signed-in user whose role is listed.
 * A guest goes to /login?next=<here>; a signed-in user with another role goes to their own landing,
 * with `refusal` as a toast so they know why. A role the frontend does not know counts as no role.
 */
export function RequireRole({ roles, refusal, children }: { roles?: readonly Role[]; refusal?: string; children?: ReactNode }) {
  const { data: me, isPending } = useMe();
  const location = useLocation();
  if (isPending) return null;
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  const role = asRole(me.role);
  if (roles && (!role || !roles.includes(role))) return <Refuse to={role ? roleHome(role) : "/"} text={refusal ?? "Tài khoản của bạn không mở được trang này."} />;
  return children ?? <Outlet />;
}

function Refuse({ to, text }: { to: string; text: string }) {
  const toast = useToast();
  const navigate = useNavigate();
  useEffect(() => {
    toast(text);
    navigate(to, { replace: true });
  }, [to, text, toast, navigate]);
  return null;
}
