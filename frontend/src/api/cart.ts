// The header only needs the line count. The cart page owns the full cart type and its mutations;
// every cart route returns the whole cart, so a mutation should write its response into CART_KEY
// with queryClient.setQueryData(CART_KEY, cart) to keep the header badge in sync.
import { useQuery } from "@tanstack/react-query";
import { api } from "./client";

export const CART_KEY = ["cart"] as const;

export interface CartSummary {
  count: number;
}

export function useCart<T extends CartSummary = CartSummary>() {
  return useQuery({ queryKey: CART_KEY, queryFn: () => api.get<T>("/cart") });
}
