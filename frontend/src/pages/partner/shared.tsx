// Queries, mutations and small helpers shared by the seller pages (Sell, Partner, Quote, Payout).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../api/client";
import type { components } from "../../api/schema";
import { useToast } from "../../components/Toast";

type S = components["schemas"];
export type Overview = S["PartnerOverview"];
export type Listing = S["SellerListing"];
export type Appointment = S["AppointmentOut"];
export type PayoutList = S["PayoutList"];
export type PayoutRow = S["PayoutRow"];
export type PayoutAccount = S["PayoutAccountOut"];
export type BankCode = S["BankCode"];
export type Slot = S["Slot"];
export type District = S["District"];

const SELLER = ["seller"] as const;
const OVERVIEW_KEY = [...SELLER, "overview"] as const;
const APPOINTMENTS_KEY = [...SELLER, "appointments"] as const;
const PAYOUTS_KEY = [...SELLER, "payouts"] as const;

export const useOverview = () => useQuery({ queryKey: OVERVIEW_KEY, queryFn: () => api.get<Overview>("/partner/overview") });
export const useAppointments = () => useQuery({ queryKey: APPOINTMENTS_KEY, queryFn: () => api.get<Appointment[]>("/me/appointments") });
export const useAppointment = (code: string) =>
  useQuery({ queryKey: [...APPOINTMENTS_KEY, code], queryFn: () => api.get<Appointment>(`/me/appointments/${code}`), retry: false });
export const usePayouts = () => useQuery({ queryKey: PAYOUTS_KEY, queryFn: () => api.get<PayoutList>("/me/payouts") });

export const errorText = (error: unknown) => (error instanceof ApiError ? error.detail : String(error));

/**
 * A seller action against the API. On success every seller query refetches (a listing change moves the
 * overview, the appointment and the payouts alike); on failure the error goes to the toast.
 */
export function useSellerAction<T, R>(fn: (vars: T) => Promise<R>, onSuccess?: (result: R, vars: T) => void, onError?: (e: Error) => void) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (result, vars) => {
      await queryClient.invalidateQueries({ queryKey: SELLER });
      onSuccess?.(result, vars);
    },
    onError: onError ?? ((e) => toast(errorText(e))),
  });
}

export const acceptFee = (code: string) => api.post<Listing[]>(`/me/listings/${code}/accept`);
export const reprice = ({ code, price }: { code: string; price: number }) => api.post<Listing>(`/me/listings/${code}/reprice`, { seller_price: price });
export const withdraw = (code: string) => api.post<Listing[]>(`/me/listings/${code}/withdraw`);

export const BANK: Record<BankCode, string> = { VCB: "Vietcombank", TCB: "Techcombank", MB: "MB Bank", BIDV: "BIDV", AGR: "Agribank", CTG: "VietinBank" };

const WEEKDAY = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const WEEKDAY_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** A local calendar date from an ISO date (`2026-12-13`) without shifting time zones. */
export function localDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
}
/** "2026-12-15" → "Thứ Ba". */
export const weekday = (iso: string) => WEEKDAY[localDate(iso).getDay()]!;
/** "2026-12-15" → "T3". */
export const weekdayShort = (iso: string) => WEEKDAY_SHORT[localDate(iso).getDay()]!;
/** Whole days from `a` to `b`, both ISO dates. */
export const daysBetween = (a: string, b: string) => Math.round((localDate(b).getTime() - localDate(a).getTime()) / 86_400_000);
/** ISO date `n` days after `iso`. */
export function addDays(iso: string, n: number) {
  const d = localDate(iso);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const SLOT_ORDER: readonly Slot[] = ["morning", "afternoon", "evening"];
