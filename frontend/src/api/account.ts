// The signed-in user's profile, password and address book (/api/me/*).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMe, type Me } from "./auth";
import { api } from "./client";
import type { components } from "./schema";

export type Address = components["schemas"]["AddressOut"];
export type AddressIn = components["schemas"]["AddressIn"];

export const saveProfile = (body: components["schemas"]["ProfileIn"]) => api.put<Me>("/me/profile", body);
export const changePassword = (body: components["schemas"]["PasswordIn"]) => api.post<void>("/me/password", body);

export const addAddress = (body: AddressIn) => api.post<Address[]>("/me/addresses", body);
export const setDefaultAddress = (id: number) => api.post<Address[]>(`/me/addresses/${id}/default`);
export const deleteAddress = (id: number) => api.delete<Address[]>(`/me/addresses/${id}`);

/** The address book, the default first; idle for a guest. */
export function useAddresses() {
  const { data: me } = useMe();
  return useQuery({ queryKey: ["account", "addresses", me?.id], queryFn: () => api.get<Address[]>("/me/addresses"), enabled: !!me });
}

/** Runs one of the address calls above; each answers with the whole new book. */
export function useAddressChange<T>(change: (arg: T) => Promise<Address[]>) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  return useMutation({ mutationFn: change, onSuccess: (book) => qc.setQueryData(["account", "addresses", me?.id], book) });
}
