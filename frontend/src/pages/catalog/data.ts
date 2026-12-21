// Data for the buyer browse pages (Home, Combo, Món lẻ, Detail): API types, queries and the cart writes.
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/client";
import { CART_KEY, useCart } from "../../api/cart";
import type { components } from "../../api/schema";
import { useToast } from "../../components/Toast";

type S = components["schemas"];
export type Listing = S["ListingCard"];
export type ListingDetail = S["ListingDetail"];
export type Combo = S["ComboCard"];
export type ComboDetail = S["ComboDetail"];
export type ComboSlot = S["ComboSlot"];
export type Cart = S["CartOut"];
export type CartLine = S["CartLineOut"];
export type Group = S["Group"];
export type ItemType = S["ItemType"];
export type Grade = S["Grade"];
export type Tem = S["TemOut"];

/** The three item groups, with the words the chips use. */
export const GROUPS: readonly (readonly [Group, string])[] = [
  ["hoc_tap", "Góc học tập"],
  ["sua_soan", "Góc sửa soạn"],
  ["compact", "Đồ nhỏ gọn"],
];

/** Per item type: the Món lẻ filter chip and the short name a combo slot shows. */
export const ITEM_TYPES: Record<ItemType, { filter: string; short: string }> = {
  BH: { filter: "Bàn học, bàn làm việc", short: "Bàn học" },
  GH: { filter: "Ghế ngồi", short: "Ghế" },
  DB: { filter: "Đèn bàn", short: "Đèn bàn" },
  KS: { filter: "Kệ, tủ sách", short: "Kệ sách" },
  GT: { filter: "Giá, cây treo", short: "Giá treo" },
  GL: { filter: "Gương toàn thân", short: "Gương toàn thân" },
  GB: { filter: "Gương để bàn", short: "Gương để bàn" },
  KG: { filter: "Kệ để giày", short: "Kệ giày" },
  GX: { filter: "Ghế xếp", short: "Ghế xếp" },
  BG: { filter: "Bàn gấp, bàn nhỏ", short: "Bàn gấp" },
  TN: { filter: "Tủ nhựa, hộc kéo", short: "Tủ nhựa" },
  HD: { filter: "Hộp đựng, móc treo", short: "Hộp đựng" },
};

/** The listing's day on the market, the go-live day being day 1. */
export function marketDay(liveOn: string | null, today = new Date()) {
  if (!liveOn) return Infinity;
  const [y, m, d] = liveOn.split("-").map(Number);
  const start = Date.UTC(y!, m! - 1, d!);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.floor((now - start) / 86_400_000) + 1;
}

/** "Mới lên sàn" shows up to day 3. */
export const isNew = (l: Listing) => marketDay(l.live_on) <= 3;

/** Newest first: a later go-live date sorts earlier. */
export const byNewest = (a: Listing, b: Listing) => (b.live_on ?? "").localeCompare(a.live_on ?? "");

export const photoAlt = (l: { title: string; code: string }) => `${l.title} ${l.code}, ảnh ReFit chụp tại nhà người bán`;

export const useListings = () => useQuery({ queryKey: ["listings"], queryFn: () => api.get<Listing[]>("/listings") });
export const useCombos = () => useQuery({ queryKey: ["combos"], queryFn: () => api.get<Combo[]>("/combos") });
export const useListing = (code: string | undefined) =>
  useQuery({ queryKey: ["listing", code], queryFn: () => api.get<ListingDetail>(`/listings/${code}`), enabled: !!code });
export const useCombo = (code: string | undefined) =>
  useQuery({ queryKey: ["combo", code], queryFn: () => api.get<ComboDetail>(`/combos/${code}`), enabled: !!code });

/** The detail of each combo, keyed by code; cards need the items inside. */
export function useComboDetails(codes: readonly string[]) {
  return useQueries({
    queries: codes.map((code) => ({ queryKey: ["combo", code], queryFn: () => api.get<ComboDetail>(`/combos/${code}`) })),
    combine: (results) => ({
      byCode: new Map(results.flatMap((r) => (r.data ? [[r.data.code, r.data] as const] : []))),
      error: results.find((r) => r.error)?.error ?? null,
    }),
  });
}

/** The live items of a combo, in slot order. */
export const comboItems = (c: ComboDetail) => c.slots.map((s) => s.listing);

/** "ReFit ghép · 3 người bán" or "Nguyên bộ · Nam Từ Liêm", and its pill tone. */
export function comboSource(c: Combo, long = false) {
  if (c.source === "refit") return { text: `ReFit ghép · ${c.seller_count} người bán`, tone: "st-wait" };
  return { text: long ? "Nguyên bộ từ 1 người bán" : `Nguyên bộ · ${c.districts.join(", ")}`, tone: "st-prep" };
}

export const useCartData = () => useCart<Cart>();

/** What the cart holds, so cards can say "Đã có trong giỏ". */
export function cartIndex(cart: Cart | undefined) {
  const listings = new Set<string>();
  const combos = new Map<string, CartLine>();
  for (const line of cart?.lines ?? []) {
    if (line.kind === "listing" && line.listing) listings.add(line.listing.code);
    if (line.kind === "combo" && line.combo) combos.set(line.combo.code, line);
  }
  return { listings, combos };
}

type CartWrite =
  | { kind: "listing"; code: string }
  | { kind: "combo"; code: string; chosen?: string[] }
  | { kind: "patch"; lineId: number; chosen: string[] };

/**
 * Adds a listing or a combo to the cart, or changes a combo line's items, then writes the returned
 * cart into CART_KEY so the header count follows. `message`, if any, is the toast on success.
 */
export function useCartWrite() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ write }: { write: CartWrite; message?: string }) =>
      write.kind === "patch"
        ? api.patch<Cart>(`/cart/lines/${write.lineId}`, { chosen: write.chosen })
        : api.post<Cart>("/cart/lines", write),
    onSuccess: (cart, { message }) => {
      queryClient.setQueryData(CART_KEY, cart);
      if (message) toast(message, { cartLink: true });
    },
    onError: (error) => toast(error.message),
  });
}
