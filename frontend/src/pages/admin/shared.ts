// Helpers the staff pages share: generated API types, query keys, the signed-in staff member's
// permissions and error toasts.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { useSearchParams } from "react-router";
import { api, ApiError } from "../../api/client";
import { useMe } from "../../api/auth";
import type { components } from "../../api/schema";
import { useToast } from "../../components/Toast";
import { asRole, can, type Perm, type Role } from "../../lib/roles";

export type S = components["schemas"];

/** Every admin query key starts with "admin", so one invalidation refreshes tiles, counts and lists. */
export const ADMIN_KEY = ["admin"] as const;
export const adminKey = (name: string) => [...ADMIN_KEY, name] as const;

/** KPI tiles and the server's today (ISO date). */
export const useSummary = () =>
  useQuery({ queryKey: adminKey("summary"), queryFn: () => api.get<S["AdminSummary"]>("/admin/summary") });

/** The signed-in staff member's role, parsed. */
export function useRole(): Role | null {
  return asRole(useMe().data?.role);
}

/** Whether the signed-in staff member holds a permission. */
export function useCan(perm: Perm) {
  const role = useRole();
  return role ? can(role, perm) : false;
}

/**
 * Ref for a scrolling tab bar: keeps the selected tab in view. Below 640px the bar scrolls sideways, and
 * a deep link or a reload would otherwise open on a tab that sits off-screen.
 */
export function useSelectedTabInView(selected: string) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = ref.current;
    const on = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!list || !on) return;
    const box = list.getBoundingClientRect();
    const tab = on.getBoundingClientRect();
    list.scrollLeft += tab.left - box.left - (box.width - tab.width) / 2;
  }, [selected]);
  return ref;
}

/** After a write: refetch every admin query. */
export function useRefreshAdmin() {
  const client = useQueryClient();
  return useCallback(() => client.invalidateQueries({ queryKey: ADMIN_KEY }), [client]);
}

/** Shows the API's `detail` in a toast. */
export function useFail() {
  const toast = useToast();
  return useCallback((error: unknown) => toast(error instanceof ApiError ? error.detail : String(error)), [toast]);
}

/** "#RF2425": codes are stored without the hash the design prints. */
export const hash = (code: string) => `#${code}`;

const WEEKDAYS = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** 2026-12-13 → Chủ Nhật, 13/12/2026 */
export function longDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const day = WEEKDAYS[new Date(y, m - 1, d).getDay()];
  return `${day}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
}

// ---------- Lists the dispatch tabs read (every GET is open to all staff; actions come per row) ----------

export const useAdminListings = (enabled = true) =>
  useQuery({ queryKey: adminKey("listings"), queryFn: () => api.get<S["AdminListing"][]>("/admin/listings"), enabled });
export const useAdminOrders = (enabled = true) =>
  useQuery({ queryKey: adminKey("orders"), queryFn: () => api.get<S["OrderList"]>("/admin/orders"), enabled });
export const useAdminAppointments = (enabled = true) =>
  useQuery({ queryKey: adminKey("appointments"), queryFn: () => api.get<S["AppointmentOut"][]>("/admin/appointments"), enabled });
export const useAdminReturns = (enabled = true) =>
  useQuery({ queryKey: adminKey("returns"), queryFn: () => api.get<S["ReturnList"]>("/admin/returns"), enabled });
/** The inspection board: its active inspectors fill the "Phân công Kiểm định viên" select. */
export const useInspectionBoard = (enabled = true) =>
  useQuery({ queryKey: adminKey("inspection"), queryFn: () => api.get<S["InspectionBoard"]>("/admin/inspection"), enabled });

/** Active Giao vận staff for the "Phân công Giao vận" selects. Admin and ops may read it (the `orders` permission); others get 403. */
export function useCouriers() {
  const enabled = useCan("orders");
  return useQuery({ queryKey: adminKey("couriers"), queryFn: () => api.get<S["Person"][]>("/admin/couriers"), enabled, staleTime: 60_000 });
}

/** The dispatch table shows items from inspection on; submitted and refused items live on /admin/qc. */
export const onDispatchBoard = (l: S["AdminListing"]) => l.status !== "submitted" && l.status !== "refused";

/** One URL search param as state; the fallback value keeps the URL clean. */
export function useParam(name: string, fallback: string): [string, (value: string) => void] {
  const [params, setParams] = useSearchParams();
  const set = useCallback(
    (value: string) =>
      setParams((p) => {
        if (value === fallback) p.delete(name);
        else p.set(name, value);
        return p;
      }, { replace: true }),
    [name, fallback, setParams],
  );
  return [params.get(name) ?? fallback, set];
}

/** The three visit, delivery and pickup slots. */
export const SLOTS: readonly { key: S["Slot"]; label: string }[] = [
  { key: "morning", label: "8:00–11:00" },
  { key: "afternoon", label: "13:00–16:00" },
  { key: "evening", label: "18:00–21:00" },
];

/** ReFit's photo of one kind, "Cận lỗi đã ghi" for example, or none when it was not taken. */
export const photoIn = (l: S["SellerListing"], slot: S["PhotoSlot"]) => l.refit_photo_ids[l.refit_photo_slots.indexOf(slot)];

/** "Phố Dịch Vọng" + "Cầu Giấy" → "Phố Dịch Vọng, Cầu Giấy"; an address that already names its district stays as is. */
export const withDistrict = (address: string, district: string) => (address.includes(district) ? address : `${address}, ${district}`);
