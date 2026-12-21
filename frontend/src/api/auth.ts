// Session routes (/api/auth/*).
import { useQuery } from "@tanstack/react-query";
import { api } from "./client";
import type { components } from "./schema";

export type Role = components["schemas"]["Role"];

export type Me = components["schemas"]["UserOut"];

export type RegisterBody = components["schemas"]["RegisterIn"];

export const login = (body: { login: string; password: string; remember: boolean }) => api.post<Me>("/auth/login", body);
export const register = (body: RegisterBody) => api.post<{ phone: string }>("/auth/register", body);
export const verifyOtp = (body: { phone: string; code: string }) => api.post<Me>("/auth/otp/verify", body);
export const resendOtp = (body: { phone: string }) => api.post<void>("/auth/otp/resend", body);
export const resetPassword = (body: { login: string }) => api.post<{ channel: "sms" | "email" }>("/auth/password-reset", body);
export const logout = () => api.post<void>("/auth/logout");

export const ME_KEY = ["me"] as const;

/** The signed-in user, or null for a guest. `data` is undefined while the first request runs. */
export function useMe() {
  return useQuery({ queryKey: ME_KEY, queryFn: () => api.get<Me | null>("/auth/me"), staleTime: 60_000 });
}
