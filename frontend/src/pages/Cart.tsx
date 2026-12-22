import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { api, ApiError, imageUrl } from "../api/client";
import { useAddresses } from "../api/account";
import { CART_KEY, useCart } from "../api/cart";
import type { components } from "../api/schema";
import { QrCode } from "../components/QrCode";
import { StoreLayout } from "../components/StoreLayout";
import { useToast } from "../components/Toast";
import { date as fullDate, dayMonth, isoDate, phone as fmtPhone, vnd } from "../lib/format";
import { DISTRICT_KEY, DISTRICTS, type DistrictKey } from "../lib/site";
import { GRADE, ORDER_STATUS, ORDER_STEPS, SLOTS } from "../lib/status";
import { freeText, shipHint, shipLabel, SHIP_SOURCE, TripList } from "./cart/ship";
import { addDays } from "./partner/shared";
import "./Cart.css";

type CartOut = components["schemas"]["CartOut"];
type Line = CartOut["lines"][number];
type Listing = components["schemas"]["ListingCard"];
type OrderOut = components["schemas"]["OrderOut"];
type CheckoutIn = components["schemas"]["CheckoutIn"];
type Slot = components["schemas"]["Slot"];
type Payment = components["schemas"]["PaymentMethod"];

const TITLE = "Giỏ hàng và thanh toán | Pre-loved ReFit";
const SLOT_KEYS: readonly Slot[] = ["morning", "afternoon", "evening"];
const SLOT_PART: Record<Slot, string> = { morning: "Sáng", afternoon: "Chiều", evening: "Tối" };
const DOW = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

const OK = "M20 6 9 17l-5-5";
const NO = "M12 8v5M12 16.5v.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z";
const TODO = "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z";

const message = (e: unknown) => (e instanceof ApiError ? e.detail : "Có lỗi xảy ra, thử lại sau.");
const dow = (iso: string) => DOW[new Date(`${iso}T00:00:00`).getDay()];
const photoAlt = (l: Listing) => `${l.title} ${l.code}, ảnh ReFit chụp tại nhà người bán`;

/** The next three days, tomorrow first: the delivery days the buyer can pick. */
function nextDays() {
  return [1, 2, 3].map((n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return isoDate(d);
  });
}

/** What a cart line shows, whatever its kind. */
function lineName(l: Line) {
  return l.combo ? l.combo.name : (l.listing?.title ?? "");
}

function Pic({ id, alt, className, style }: { id: string | null | undefined; alt: string; className?: string; style?: CSSProperties }) {
  const src = imageUrl(id);
  return <div className={`pic ${className ?? ""}`} style={style}>{src && <img alt={alt} src={src} />}</div>;
}

function Stamp({ grade }: { grade: Listing["grade"] }) {
  return grade ? <span className={`stamp g-sm ${GRADE[grade].stamp}`}>Hạng {grade}</span> : null;
}

function Check() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={OK}></path></svg>;
}

type StepState = "done" | "bad" | "todo";

function StepHead({ n, state, id, children }: { n: number; state: StepState; id: string; children: ReactNode }) {
  const sr = state === "done" ? ", đã xong" : state === "bad" ? ", cần xử lý" : ", chưa xong";
  return (
    <div className="step-h">
      <span className="step-n" data-state={state}>{state === "done" ? <Check /> : <span aria-hidden="true">{n}</span>}<span className="sr">Bước {n}{sr}</span></span>
      <h2 id={id}>{children}</h2>
    </div>
  );
}

const Req = () => <span aria-hidden="true" style={{ color: "#B91C2E" }}>*</span>;

export default function Cart() {
  const toast = useToast();
  const qc = useQueryClient();
  const { data: cart, isError } = useCart<CartOut>();
  const [armed, setArmed] = useState<number | null>(null);
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const foldedByDefault = typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches;
  const [day, setDay] = useState("");
  const [slot, setSlot] = useState<Slot | "">("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [district, setDistrict] = useState<DistrictKey | "">("");
  const [addr, setAddr] = useState("");
  const [note, setNote] = useState("");
  const [pay, setPay] = useState<Payment>("qr");
  const [tried, setTried] = useState(false);
  const [order, setOrder] = useState<OrderOut | null>(null);
  const [sumInView, setSumInView] = useState(false);
  const sumRef = useRef<HTMLElement>(null);

  // A signed-in buyer starts from the default address; what they already typed stays.
  const saved = useAddresses().data?.find((a) => a.is_default);
  useEffect(() => {
    if (!saved) return;
    setName((v) => v || saved.name);
    setPhone((v) => v || fmtPhone(saved.phone));
    setDistrict((v) => v || saved.district);
    setAddr((v) => v || saved.detail);
  }, [saved]);

  // The cart is priced for the account's district; a different district picked at checkout is priced here.
  const chosen = district || cart?.buyer_district || "";
  const repriced = !!district && district !== cart?.buyer_district;
  const byDistrict = useQuery({
    queryKey: [...CART_KEY, "district", district],
    queryFn: () => api.get<CartOut>(`/cart?district=${district}`),
    enabled: repriced,
  });
  const priced = repriced ? byDistrict.data : cart;

  const remove = useMutation({
    mutationFn: (id: number) => api.delete<CartOut>(`/cart/lines/${id}`),
    onSuccess: (c) => {
      qc.setQueryData(CART_KEY, c);
      void qc.invalidateQueries({ queryKey: [...CART_KEY, "district"] });
      setArmed(null);
    },
    onError: (e) => { toast(message(e)); void qc.invalidateQueries({ queryKey: CART_KEY }); },
  });
  const checkout = useMutation({
    mutationFn: (body: CheckoutIn) => api.post<OrderOut>("/orders", body),
    onSuccess: (o) => {
      setOrder(o);
      void qc.invalidateQueries({ queryKey: CART_KEY });
      void qc.invalidateQueries({ queryKey: ["account"] });
      window.scrollTo({ top: 0 });
    },
    onError: (e) => {
      toast(message(e));
      // 409: an item sold while the buyer filled the form. The fresh cart shows which one.
      if (e instanceof ApiError && e.status === 409) void qc.invalidateQueries({ queryKey: CART_KEY }).then(() => goTo("sold-x"));
    },
  });

  const lines = cart?.lines ?? [];
  const hasItems = lines.length > 0;
  useEffect(() => {
    const el = sumRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => setSumInView(entries.some((en) => en.isIntersecting)));
    io.observe(el);
    return () => io.disconnect();
  }, [hasItems, order]);

  if (order) return <Done order={order} freeFrom={cart?.free_delivery_from ?? 0} />;

  const sold = lines.filter((l) => l.state !== "ok");
  const combos = lines.filter((l) => l.state === "ok" && l.kind === "combo");
  const singles = lines.filter((l) => l.state === "ok" && l.kind === "listing");
  const comboPieces = combos.reduce((n, l) => n + l.items.length, 0);
  const pieces = comboPieces + singles.length;
  const hasSold = sold.length > 0;
  const freeFrom = cart?.free_delivery_from ?? 0;
  const subtotal = cart?.subtotal ?? 0;
  const freeReason = cart?.free_reason ?? null;
  const trips = pieces > 0 ? (priced?.trips ?? []) : [];
  // null until the delivery district is known and priced; 0 when the order ships free.
  const fee = freeReason ? 0 : (priced?.delivery_fee ?? null);
  const total = subtotal + (fee ?? 0);

  const countParts = [
    ...(combos.length ? [`${combos.length} combo (${comboPieces} món)`] : []),
    ...(singles.length ? [`${singles.length} món lẻ`] : []),
  ];
  const countText = combos.length ? `${pieces} món: ${countParts.join(" + ")}` : singles.length ? `${singles.length} món lẻ` : "0 món";
  const soldWord = sold.some((l) => l.state === "paused") ? "không còn bán" : "đã bán";
  const soldNote = hasSold ? `Không tính ${sold.map(lineName).join(", ")} (${soldWord}).` : "";
  const pieceNote = [countParts.join(" + "), soldNote].filter(Boolean).join(". ");
  const shipNote = pieces === 0 ? "Chưa có món nào được tính vào đơn."
    : freeReason ? freeText(freeReason, freeFrom)
      : `Mua thêm ${vnd(freeFrom - subtotal)} nữa để được miễn phí giao.`;
  const feeText = pieces === 0 ? vnd(0) : fee === 0 ? "Miễn phí giao" : fee !== null ? vnd(fee) : chosen ? "Đang tính" : "Chưa tính";

  const days = nextDays();
  const phoneDigits = phone.replace(/[\s.]/g, "");
  const ok = { date: !!day, slot: !!slot, name: !!name.trim(), phone: /^0\d{9}$/.test(phoneDigits), district: !!chosen, addr: !!addr.trim() };
  const stepOk = [pieces > 0 && !hasSold, ok.date && ok.slot, ok.name && ok.phone && ok.district && ok.addr, true];
  const stepBad = [hasSold || pieces === 0, tried && !stepOk[1], tried && !stepOk[2], false];
  // A step shows its check only when it and every step before it are complete.
  let chain = true;
  const steps: StepState[] = stepOk.map((v, i) => {
    chain = chain && !!v;
    return chain ? "done" : stepBad[i] ? "bad" : "todo";
  });

  const goTo = (id: string) => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.focus({ preventScroll: true });
  };
  const missing = (pairs: [string, boolean, string][]) => pairs.filter(([, v]) => !v);
  const schedMiss = missing([["ngày", ok.date, "d-date-0"], ["khung giờ", ok.slot, "d-slot-0"]]);
  const infoMiss = missing([["họ tên", ok.name, "f-name"], ["số điện thoại", ok.phone, "f-phone"], ["quận", ok.district, "f-district"], ["địa chỉ", ok.addr, "f-addr"]]);
  const todo = (label: string, detail: string, field: string, urgent: boolean) => ({
    label, detail, field, icon: tried || urgent ? NO : TODO, color: tried || urgent ? "#B91C2E" : "#1E3AC8",
  });
  const todos = [
    ...(hasSold ? [todo(`Xóa món ${soldWord}`, sold.map(lineName).join(", "), "sold-x", true)] : []),
    ...(schedMiss.length ? [todo("Chọn lịch nhận hàng", `(${schedMiss.map((m) => m[0]).join(", ")})`, schedMiss[0]![2], false)] : []),
    ...(infoMiss.length ? [todo("Điền thông tin nhận hàng", `(${infoMiss.map((m) => m[0]).join(", ")})`, infoMiss[0]![2], false)] : []),
  ];
  const firstBad = [...schedMiss, ...infoMiss][0];

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (hasSold) return goTo("sold-x");
    if (checkout.isPending || pieces === 0) return;
    if (firstBad || !slot || !chosen) { setTried(true); return goTo(firstBad?.[2] ?? "f-district"); }
    checkout.mutate({ delivery_date: day, delivery_slot: slot, name: name.trim(), phone: phoneDigits, address: addr.trim(), district: chosen, payment: pay, note: note.trim() });
  };

  const removeBtn = (l: Line, label: string) => {
    const isArmed = armed === l.id;
    const n = l.kind === "combo" ? `combo ${lineName(l)}` : lineName(l);
    return (
      <button
        type="button" className="btn btn-text cl-x" disabled={remove.isPending && remove.variables === l.id}
        aria-label={isArmed ? `Xác nhận xóa ${n} khỏi giỏ hàng` : `Xóa ${n} khỏi giỏ hàng`}
        onClick={() => (isArmed ? remove.mutate(l.id) : setArmed(l.id))}
        style={{ minHeight: "44px", color: isArmed ? "#B91C2E" : "#0E1635" }}
      >{isArmed ? "Bấm lần nữa để xóa" : label}</button>
    );
  };

  return (
    <StoreLayout page="cart" title={TITLE}>
      <main id="noi-dung" style={{ maxWidth: "1280px", margin: "0 auto", padding: "40px 24px 72px" }}>
        <div style={{ maxWidth: "760px" }}>
          <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Giỏ hàng &amp; thanh toán</p>
          <h1 style={{ margin: "0", fontSize: "clamp(34px, 4vw, 54px)", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.03em" }}>Giỏ hàng của bạn</h1>
          <p style={{ margin: "8px 0 0", fontSize: "16px", color: "#4F5973" }}>Kiểm tra danh sách đồ, chọn lịch giao tận phòng và phương thức thanh toán.</p>
        </div>

        {isError && <p role="alert" className="err" style={{ marginTop: "24px" }}>Không tải được giỏ hàng. Tải lại trang để thử lại.</p>}

        {cart && !hasItems && (
          <div style={{ marginTop: "32px", border: "1.5px dashed #65708A", borderRadius: "20px", padding: "56px 24px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
            <span style={{ width: "56px", height: "56px", borderRadius: "16px", background: "#E9EEF5", color: "#1E3AC8", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.5"></circle><circle cx="18" cy="20" r="1.5"></circle><path d="M2 3h3l2.6 12.4a1 1 0 0 0 1 .8h9.7a1 1 0 0 0 1-.8L21 7H6"></path></svg></span>
            <h2 style={{ margin: "0", fontSize: "22px", fontWeight: "800" }}>Giỏ hàng của bạn đang trống</h2>
            <p style={{ margin: "0", color: "#2D354C", maxWidth: "520px" }}>Hãy chọn một combo được Miễn phí giao hoặc tìm món lẻ đã kiểm định phù hợp với góc phòng của bạn.</p>
            <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "12px", justifyContent: "center", marginTop: "4px" }}>
              <Link className="btn btn-ink" to="/combos">Xem Combo</Link>
              <Link className="btn btn-ghost" to="/items">Xem Món lẻ</Link>
            </div>
          </div>
        )}

        {cart && hasItems && (
          <>
            <p className="reserve" style={{ margin: "20px 0 0", display: "flex", gap: "10px", alignItems: "flex-start", background: "#E6F6FD", borderRadius: "12px", padding: "12px 16px", fontSize: "14px", maxWidth: "760px" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0A6A90" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "1px" }}><circle cx="12" cy="12" r="9"></circle><path d="M12 11v5M12 8v.01"></path></svg><span>Mỗi món trên ReFit là món độc nhất, số lượng 1. Món chỉ được giữ cho bạn khi bạn bấm <strong>Đặt đơn hàng</strong>.</span></p>
            <form onSubmit={submit} noValidate style={{ display: "flex", flexWrap: "wrap", gap: "32px 40px", alignItems: "flex-start", marginTop: "28px" }}>
              <div style={{ flex: "999 1 560px", minWidth: "0", display: "flex", flexDirection: "column", gap: "44px" }}>

                <section aria-labelledby="s1">
                  <StepHead n={1} state={steps[0]!} id="s1">Đồ bạn đã chọn <span className="step-sub num">· {countText}</span></StepHead>

                  {hasSold && (
                    <div role="alert" className="sold-alert" id="sold-box">
                      {sold.map((l, i) => {
                        const item = l.listing;
                        const n = lineName(l);
                        const paused = l.state === "paused";
                        const tag = paused ? "Tạm ngừng bán" : "Đã bán";
                        return (
                          <div key={l.id} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                            <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#B91C2E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "1px" }}><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"></path><path d="M12 9v4M12 17v.01"></path></svg><div><strong style={{ display: "block", color: "#8C1222" }}>{n} {paused ? "đang tạm ngừng bán" : "vừa được bán"}</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>{paused ? "ReFit đã tạm gỡ combo này khỏi sàn, nên combo không được tính vào đơn." : l.kind === "combo" ? "Người khác đã đặt mua một món trong combo này trước bạn, nên combo không được tính vào đơn." : "Người khác đã đặt mua món này trước bạn, nên món không được tính vào đơn."} Hãy xóa khỏi giỏ hàng để đặt các món còn lại.</span></div></div>
                            <div className="sold-row">
                              <Pic id={item?.image_id ?? l.combo?.image_id} alt={item ? `${photoAlt(item)}, ${tag.toLowerCase()}` : `Combo ${n}, ${tag.toLowerCase()}`} />
                              <div style={{ flex: "1 1 200px", minWidth: "0" }}>
                                <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", alignItems: "center" }}><strong style={{ fontSize: "15px", color: "#4F5973" }}>{n}</strong><span className="tag-sold">{tag}</span></div>
                                <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", alignItems: "center", fontSize: "13px", color: "#4F5973", marginTop: "2px" }}>
                                  <span className="num">{item?.code ?? l.combo?.code}</span>
                                  {item && <><Stamp grade={item.grade} /><span>Người bán ở {item.district_name}</span></>}
                                  <s className="num nw">{vnd(l.price)}</s>
                                </div>
                              </div>
                              <button type="button" id={i === 0 ? "sold-x" : undefined} className="btn btn-ghost btn-sm" disabled={remove.isPending} onClick={() => remove.mutate(l.id)} aria-label={`Xóa ${n} (${tag.toLowerCase()}) khỏi giỏ hàng`} style={{ minHeight: "44px", background: "#FFFFFF" }}>{paused ? "Xóa combo" : "Xóa món đã bán"}</button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {pieces > 0 && (
                    <div style={{ border: "1.5px solid #D9E0EA", borderRadius: "16px", background: "#FFFFFF", overflow: "hidden" }}>
                      {combos.length > 0 && <>
                        <div className="grp-h" style={{ padding: "10px 20px", background: "#E9EEF5", fontSize: "13px", fontWeight: "800", color: "#2D354C" }}>Combo</div>
                        <ul style={{ listStyle: "none", margin: "0", padding: "0" }}>
                          {combos.map((l) => {
                            const c = l.combo!;
                            const isOpen = open[l.id] ?? !foldedByDefault;
                            const source = c.source === "seller_set" ? "Bộ của 1 người bán" : `ReFit ghép · ${c.seller_count} người bán`;
                            return (
                              <li key={l.id} style={{ borderBottom: "1px solid #E9EEF5" }}>
                                <div className="cart-line" style={{ display: "flex", flexWrap: "wrap", gap: "16px", alignItems: "center", padding: "18px 20px" }}>
                                  <Pic id={c.image_id} alt={`Combo ${c.name} ${c.code}, các món đặt cạnh nhau`} className="cl-img" style={{ width: "112px", height: "84px", borderRadius: "12px", flex: "none" }} />
                                  <div className="cl-info" style={{ flex: "1 1 240px", minWidth: "0", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "4px" }}>
                                    <span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{c.code}</span>
                                    <Link className="cl-name" to={`/combos/${c.code}`} style={{ fontSize: "17px", lineHeight: "1.3", fontWeight: "800", color: "#0E1635", textDecoration: "none" }}>{c.name}</Link>
                                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", margin: "2px 0" }}><span className="pill st-wait">{source}</span></div>
                                    <div style={{ fontSize: "14px", color: "#2D354C" }}>Người bán ở {c.districts.join(", ")}</div>
                                  </div>
                                  <div className="cl-total" style={{ minWidth: "130px", textAlign: "right" }}>
                                    <div className="num nw" style={{ fontWeight: "800", fontSize: "20px", color: "#1E3AC8" }}>{vnd(l.price)}</div>
                                    <div style={{ fontSize: "13px", color: "#006B46", fontWeight: "700" }}>Miễn phí giao</div>
                                  </div>
                                  {removeBtn(l, "Xóa combo")}
                                </div>
                                <div className="sub-wrap" style={{ padding: "0 20px 14px" }}>
                                  <button type="button" className="combo-tog" aria-expanded={isOpen} aria-controls={`combo-items-${l.id}`} onClick={() => setOpen({ ...open, [l.id]: !isOpen })}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg><span>{isOpen ? "Ẩn" : "Xem"} {l.items.length} món trong combo</span></button>
                                  {isOpen && (
                                    <ul id={`combo-items-${l.id}`} className="sub-list" style={{ listStyle: "none", margin: "8px 0 0", padding: "4px 14px", background: "#FAFBFA", border: "1px solid #E9EEF5", borderRadius: "12px" }}>
                                      {l.items.map((s) => (
                                        <li key={s.code} className="sub-line" style={{ display: "flex", gap: "12px", alignItems: "center", padding: "10px 0", borderBottom: "1px solid #E9EEF5" }}>
                                          <Pic id={s.image_id} alt={photoAlt(s)} style={{ width: "56px", height: "42px", borderRadius: "8px", flex: "none" }} />
                                          <div style={{ flex: "1 1 auto", minWidth: "0" }}>
                                            <div style={{ fontSize: "14px", fontWeight: "700", lineHeight: "1.3" }}>{s.title}</div>
                                            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", alignItems: "center", fontSize: "13px", color: "#4F5973" }}><Stamp grade={s.grade} /><span>Người bán ở {s.district_name}</span><span style={{ color: s.defects.length ? "#2D354C" : "#006B46" }}>{s.defects.length ? `Lỗi đã ghi nhận: ${s.defects.join("; ")}` : "Không lỗi"}</span></div>
                                          </div>
                                          <span className="num nw" style={{ fontSize: "14px", fontWeight: "700" }}>{vnd(s.listed_price)}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </>}

                      {singles.length > 0 && <>
                        <div className="grp-h" style={{ padding: "10px 20px", background: "#E9EEF5", fontSize: "13px", fontWeight: "800", color: "#2D354C" }}>Món lẻ</div>
                        <ul style={{ listStyle: "none", margin: "0", padding: "0" }}>
                          {singles.map((l) => {
                            const it = l.listing!;
                            return (
                              <li key={l.id} className="cart-line" style={{ display: "flex", flexWrap: "wrap", gap: "16px", alignItems: "center", padding: "18px 20px", borderBottom: "1px solid #E9EEF5" }}>
                                <Pic id={it.image_id} alt={photoAlt(it)} className="cl-img" style={{ width: "112px", height: "84px", borderRadius: "12px", flex: "none", alignSelf: "flex-start" }} />
                                <div className="cl-info" style={{ flex: "1 1 240px", minWidth: "0", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "4px" }}>
                                  <span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{it.code}</span>
                                  <Link className="cl-name" to={`/items/${it.code}`} style={{ fontSize: "17px", lineHeight: "1.3", fontWeight: "800", color: "#0E1635", textDecoration: "none" }}>{it.title}</Link>
                                  <div style={{ display: "flex", gap: "4px 10px", alignItems: "center", flexWrap: "wrap", margin: "2px 0", fontSize: "14px", color: "#2D354C" }}><Stamp grade={it.grade} /><span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d="M12 21s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"></path><circle cx="12" cy="9" r="2.5"></circle></svg>Người bán ở {it.district_name}</span></div>
                                  {it.defect_image_id
                                    ? <div className="defect"><Pic id={it.defect_image_id} alt={`Ảnh cận lỗi đã ghi nhận của ${it.title} ${it.code}`} /><div style={{ fontSize: "14px", minWidth: "0" }}><span style={{ display: "block", fontSize: "12px", fontWeight: "800", color: "#4F5973" }}>Ảnh cận lỗi đã ghi trên tem</span><span style={{ color: "#2D354C" }}>Lỗi đã ghi nhận: {it.defects.join("; ")}</span></div></div>
                                    : <div style={{ fontSize: "14px", color: it.defects.length ? "#2D354C" : "#006B46" }}>{it.defects.length ? `Lỗi đã ghi nhận: ${it.defects.join("; ")}` : "Không có lỗi nào được ghi nhận"}</div>}
                                  <Link className="temlink" to={`/tem/${it.code}`} aria-label={`Xem Tem kiểm định QR ${it.code}`}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><path d="M14 14h3v3M21 14v.01M14 21h7v-4"></path></svg>Tem kiểm định QR</Link>
                                </div>
                                <div className="cl-total" style={{ minWidth: "130px", textAlign: "right" }}>
                                  <div className="num nw" style={{ fontWeight: "800", fontSize: "20px" }}>{vnd(l.price)}</div>
                                </div>
                                {removeBtn(l, "Xóa")}
                              </li>
                            );
                          })}
                        </ul>
                      </>}
                    </div>
                  )}
                </section>

                <section aria-labelledby="s2">
                  <StepHead n={2} state={steps[1]!} id="s2">Chọn lịch nhận hàng</StepHead>
                  <div style={{ border: "1.5px solid #D9E0EA", background: "#FFFFFF", borderRadius: "16px", padding: "18px 20px", display: "flex", flexDirection: "column", gap: "18px" }}>
                    <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}><span style={{ width: "40px", height: "40px", borderRadius: "12px", background: "#E9EEF5", color: "#1E3AC8", display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 6h13v10H1z"></path><path d="M14 9h4l3 3v4h-7z"></path><circle cx="5.5" cy="18" r="2"></circle><circle cx="17.5" cy="18" r="2"></circle></svg></span><div><strong>Giao tận phòng</strong><div style={{ fontSize: "14px", color: "#2D354C" }}>Giao vận ReFit lấy hàng trực tiếp từ nhà người bán, khiêng lên tận phòng và lắp lại phần đã tháo khi vận chuyển. {shipHint(cart.delivery_from, freeFrom)}</div></div></div>
                    <p style={{ margin: "0", fontSize: "13px", color: "#4F5973" }}>Ô có dấu <span style={{ color: "#B91C2E", fontWeight: "700" }}>*</span> là bắt buộc.</p>
                    <fieldset><legend className="label">Ngày nhận hàng <Req /></legend>
                      <div className="pick-row">{days.map((d, i) => <button key={d} type="button" id={`d-date-${i}`} className="pick" aria-pressed={day === d} data-bad={tried && !ok.date} onClick={() => setDay(d)}><small>{dow(d)}</small><strong className="num">{dayMonth(d)}</strong></button>)}</div>
                      {tried && !ok.date && <div className="err">Vui lòng chọn ngày nhận hàng.</div>}
                    </fieldset>
                    <fieldset><legend className="label">Khung giờ nhận hàng <Req /></legend>
                      <div className="pick-row">{SLOT_KEYS.map((k, i) => <button key={k} type="button" id={`d-slot-${i}`} className="pick slot" aria-pressed={slot === k} data-bad={tried && !ok.slot} onClick={() => setSlot(k)}><small>{SLOT_PART[k]}</small><strong className="num">{SLOTS[i]}</strong></button>)}</div>
                      {tried && !ok.slot && <div className="err">Vui lòng chọn khung giờ nhận hàng.</div>}
                    </fieldset>
                  </div>
                </section>

                <section aria-labelledby="s3">
                  <StepHead n={3} state={steps[2]!} id="s3">Thông tin nhận hàng</StepHead>
                  <div className="contact-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "16px" }}>
                    <div><label className="label" htmlFor="f-name">Họ và tên người nhận <Req /></label><input id="f-name" className="field" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !ok.name} aria-required="true" autoComplete="name" placeholder="Ví dụ: Nguyễn Minh Anh" />{tried && !ok.name && <div className="err">Vui lòng nhập họ và tên người nhận.</div>}</div>
                    <div><label className="label" htmlFor="f-phone">Số điện thoại liên hệ <Req /></label><input id="f-phone" className="field num" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={tried && !ok.phone} aria-required="true" aria-describedby="f-phone-hint" autoComplete="tel" placeholder="Ví dụ: 0912 345 678" /><div id="f-phone-hint" style={{ fontSize: "13px", color: "#4F5973", marginTop: "6px" }}>Giao vận ReFit sẽ gọi trước khi đến.</div>{tried && !ok.phone && <div className="err">{phoneDigits ? "Số điện thoại chưa đúng định dạng 10 chữ số tại Việt Nam." : "Vui lòng nhập số điện thoại."}</div>}</div>
                    <div><label className="label" htmlFor="f-district">Quận tại Hà Nội <Req /></label><select id="f-district" className="field" value={chosen} onChange={(e) => setDistrict(DISTRICTS.find((n) => DISTRICT_KEY[n] === e.target.value) ? (e.target.value as DistrictKey) : "")} aria-invalid={tried && !ok.district} aria-required="true" aria-describedby="f-district-hint"><option value="">Chọn quận nhận hàng</option>{DISTRICTS.map((n) => <option key={n} value={DISTRICT_KEY[n]}>{n}</option>)}</select>{tried && !ok.district && <div className="err">Vui lòng chọn quận nhận hàng trong khu vực phục vụ.</div>}</div>
                    <div><label className="label" htmlFor="f-addr">Địa chỉ cụ thể <Req /></label><input id="f-addr" className="field" value={addr} onChange={(e) => setAddr(e.target.value)} aria-invalid={tried && !ok.addr} aria-required="true" autoComplete="street-address" placeholder="Số nhà, ngõ, tên tòa nhà và số phòng" />{tried && !ok.addr && <div className="err">Vui lòng nhập địa chỉ cụ thể để Giao vận tìm đúng nơi.</div>}</div>
                    <p id="f-district-hint" style={{ gridColumn: "1 / -1", margin: "-6px 0 0", fontSize: "13px", color: "#4F5973" }}>ReFit hiện giao tại {DISTRICTS.slice(0, -1).join(", ")} và {DISTRICTS[DISTRICTS.length - 1]}.</p>
                  </div>
                  <details className="note-more" style={{ marginTop: "8px" }}>
                    <summary><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>Ghi chú cho Giao vận (không bắt buộc)</summary>
                    <label className="sr" htmlFor="f-note">Ghi chú cho Giao vận</label>
                    <textarea id="f-note" className="field" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: Tầng 4 có thang máy, ngõ rộng xe máy vào được, gọi trước 15 phút" style={{ marginTop: "4px" }}></textarea>
                  </details>
                </section>

                <section aria-labelledby="s4">
                  <StepHead n={4} state={steps[3]!} id="s4">Phương thức thanh toán</StepHead>
                  <div role="radiogroup" aria-labelledby="s4" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "12px" }}>
                    <label className={`check ${pay === "qr" ? "on" : ""}`}><input type="radio" name="pay" checked={pay === "qr"} onChange={() => setPay("qr")} /><span><strong style={{ display: "block" }}>Chuyển khoản QR</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Hiển thị mã QR và nội dung chuyển khoản ngay sau khi đặt đơn.</span></span></label>
                    <label className={`check ${pay === "cod" ? "on" : ""}`}><input type="radio" name="pay" checked={pay === "cod"} onChange={() => setPay("cod")} /><span><strong style={{ display: "block" }}>Thanh toán khi nhận hàng (COD)</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Trả tiền mặt hoặc chuyển khoản cho nhân viên Giao vận sau khi kiểm tra đồ tại chỗ.</span></span></label>
                  </div>
                  <div style={{ marginTop: "14px", background: "#E3F9EF", borderRadius: "16px", padding: "16px 14px 14px", display: "flex", flexDirection: "column", gap: "12px" }}>
                    <ol className="flow" aria-label="Đường đi của tiền thanh toán">
                      <li><span className="flow-ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path></svg></span><strong>Bạn thanh toán</strong><span className="num nw" style={{ color: "#005236" }}>{vnd(total)}</span></li>
                      <li><span className="flow-ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"></path><path d="m9 12 2 2 4-4"></path></svg></span><strong>ReFit giữ tiền</strong><span style={{ color: "#005236" }}>đến hết 7 ngày đổi trả</span></li>
                      <li><span className="flow-ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10 12 3l9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"></path><path d="M9 21v-6h6v6"></path></svg></span><strong>Người bán nhận tiền</strong><span style={{ color: "#005236" }}>sau khi hết hạn</span></li>
                    </ol>
                    <p style={{ margin: "0", fontSize: "14px", color: "#005236", fontWeight: "600", textAlign: "center" }}>ReFit giữ số tiền thanh toán của bạn đến hết hạn 7 ngày đổi trả với lỗi ẩn rồi mới chuyển cho người bán.</p>
                  </div>
                </section>
              </div>

              <aside ref={sumRef} id="tom-tat" aria-labelledby="sum-h" className="sum" style={{ flex: "1 1 360px", minWidth: "0", background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "20px", padding: "24px", display: "flex", flexDirection: "column", gap: "14px" }}>
                <h2 id="sum-h" style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>Tóm tắt đơn hàng</h2>
                <dl style={{ margin: "0", display: "flex", flexDirection: "column", gap: "10px", fontSize: "15px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}><dt>Tạm tính (<span className="num">{pieces}</span> món)</dt><dd className="num nw" style={{ margin: "0", fontWeight: "700" }}>{vnd(subtotal)}</dd>{pieceNote && <dd style={{ margin: "0", flex: "1 1 100%", fontSize: "13px", color: "#4F5973" }}>{pieceNote}</dd>}</div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
                    <dt>{shipLabel(trips.length)}</dt>
                    <dd className="num nw" style={{ margin: "0", fontWeight: "700", color: fee === 0 ? "#006B46" : "#0E1635" }}>{feeText}</dd>
                    {trips.length > 0 && <dd style={{ margin: "0", flex: "1 1 100%" }}><TripList trips={trips} free={fee === 0} /></dd>}
                    {pieces > 0 && !freeReason && !chosen
                      ? <dd style={{ margin: "0", flex: "1 1 100%", fontSize: "13px", fontWeight: "600" }}><button type="button" className="shop-link" onClick={() => goTo("f-district")} style={{ padding: "0", border: "0", background: "none", font: "inherit", textAlign: "left", cursor: "pointer" }}>Chọn quận nhận hàng để xem phí giao chính xác.</button></dd>
                      : null}
                    <dd style={{ margin: "0", flex: "1 1 100%", fontSize: "13px", color: freeReason ? "#006B46" : "#1E3AC8", fontWeight: "600" }}>{shipNote}</dd>
                    {trips.length > 0 && <dd style={{ margin: "0", flex: "1 1 100%", fontSize: "12px", color: "#4F5973" }}>{SHIP_SOURCE}</dd>}
                  </div>
                </dl>
                {!cart.has_combo && pieces > 0 && (
                  <div style={{ marginTop: "-4px", display: "flex", flexDirection: "column", gap: "6px" }}>
                    <div className="meter" role="progressbar" aria-label={`Tạm tính so với mức Miễn phí giao ${vnd(freeFrom)}`} aria-valuemin={0} aria-valuemax={freeFrom} aria-valuenow={Math.min(subtotal, freeFrom)} aria-valuetext={`${vnd(subtotal)} trên ${vnd(freeFrom)}`}><span style={{ width: `${Math.min(100, Math.round((subtotal / freeFrom) * 100))}%` }}></span></div>
                    <div className="num" style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "#4F5973" }}><span>{vnd(0)}</span><span>{vnd(freeFrom)} · Miễn phí giao</span></div>
                  </div>
                )}
                <div style={{ borderTop: "1.5px solid #0E1635", paddingTop: "14px", display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}>
                  <span className="nw" style={{ fontWeight: "800" }}>Tổng cộng</span>
                  <span className="num nw" aria-live="polite" style={{ fontSize: "26px", fontWeight: "800", color: "#1E3AC8" }}>{vnd(total)}</span>
                </div>
                <p style={{ margin: "-6px 0 0", fontSize: "13px", color: "#4F5973" }}>Giá niêm yết đã gồm phí kiểm định, làm sạch và chụp ảnh của ReFit.</p>
                {todos.length > 0 ? (
                  <div style={{ background: "#FAFBFA", border: "1px solid #E9EEF5", borderRadius: "12px", padding: "10px 14px" }}>
                    <strong style={{ display: "block", fontSize: "14px" }}>Còn {todos.length} việc trước khi đặt đơn</strong>
                    <ul style={{ listStyle: "none", margin: "2px 0 0", padding: "0" }}>
                      {todos.map((k) => (
                        <li key={k.label}><button type="button" className="todo" onClick={() => goTo(k.field)} style={{ color: k.color }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={k.icon}></path></svg><span>{k.label} <small>{k.detail}</small></span></button></li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p style={{ margin: "0", display: "flex", gap: "8px", alignItems: "center", fontSize: "14px", fontWeight: "700", color: "#006B46" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d={OK}></path></svg>Đã đủ thông tin để đặt đơn.</p>
                )}
                {hasSold
                  ? <button type="button" className="btn btn-lg btn-off" aria-disabled="true" aria-describedby="sold-box" onClick={() => goTo("sold-x")} style={{ width: "100%", whiteSpace: "normal", lineHeight: "1.3", textAlign: "center" }}>Hãy xóa món {soldWord} trước khi đặt đơn</button>
                  : <button type="submit" className="btn btn-ink btn-lg" disabled={checkout.isPending} style={{ width: "100%" }}>{checkout.isPending ? "Đang tạo đơn hàng..." : <>Đặt đơn hàng · <span className="num nw">{vnd(total)}</span></>}</button>}
                <details className="policy" style={{ borderTop: "1px solid #E9EEF5", paddingTop: "4px" }}>
                  <summary><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></svg><span>Đổi trả 7 ngày với lỗi ẩn · ReFit giữ tiền đến hết hạn</span><svg className="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg></summary>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "14px", color: "#2D354C", padding: "2px 0 6px 28px" }}>
                    <p style={{ margin: "0" }}>Trong 7 ngày từ ngày giao, bạn có thể trả món có lỗi ẩn: lỗi kết cấu hoặc chức năng không ghi trên tem và không thấy trong ảnh, ví dụ khung nứt, mối mọt, đèn không sáng.</p>
                    <p style={{ margin: "0" }}>ReFit giữ số tiền thanh toán của bạn đến hết hạn 7 ngày đổi trả rồi mới chuyển cho người bán.</p>
                    <Link className="shop-link" to="/about#doi-tra" style={{ fontWeight: "700", alignSelf: "flex-start" }}>Xem chính sách đổi trả</Link>
                  </div>
                </details>
              </aside>
            </form>
            <div className="m-bar" data-show={!sumInView}>
              <div style={{ display: "flex", flexDirection: "column", lineHeight: "1.2", minWidth: "0" }}><span style={{ fontSize: "13px", color: "#4F5973" }}>Tổng cộng · <span className="num">{pieces}</span> món</span><strong className="num nw" style={{ fontSize: "20px", color: "#1E3AC8" }}>{vnd(total)}</strong></div>
              <button type="button" className={`btn ${hasSold ? "btn-ghost" : "btn-ink"}`} onClick={() => (hasSold ? goTo("sold-x") : submit())} style={{ flex: "none", minHeight: "48px" }}>{hasSold ? `Xem món ${soldWord}` : checkout.isPending ? "Đang tạo đơn..." : "Đặt đơn hàng"}</button>
            </div>
          </>
        )}
      </main>
    </StoreLayout>
  );
}

/** The confirmation after POST /orders: schedule, tracker, then how to pay. */
function Done({ order, freeFrom }: { order: OrderOut; freeFrom: number }) {
  const toast = useToast();
  const t = order.transfer;
  const copyMemo = () => {
    if (!t) return;
    void navigator.clipboard?.writeText(t.memo).catch(() => undefined);
    toast("Đã sao chép nội dung.");
  };
  const recipient = [order.name, fmtPhone(order.phone), `${order.address}, ${order.district_name}`].join(" · ");
  return (
    <StoreLayout page="cart" title={TITLE}>
      <main id="noi-dung" style={{ maxWidth: "1280px", margin: "0 auto", padding: "40px 24px 72px" }}>
        <section className="rise" aria-labelledby="ok-h" style={{ maxWidth: "820px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "24px" }}>
          <div style={{ display: "flex", gap: "16px", alignItems: "flex-start" }}>
            <span style={{ width: "56px", height: "56px", borderRadius: "999px", background: "#0E1635", color: "#2CE69B", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={OK}></path></svg></span>
            <div style={{ minWidth: "0", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "8px" }}>
              <span className="pill st-done">Đã tiếp nhận đơn hàng</span>
              <h1 id="ok-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Đặt đơn thành công · Mã đơn <span className="num nw">{order.code}</span></h1>
              <p style={{ margin: "0", color: "#2D354C" }}>ReFit sẽ xác nhận lịch lấy hàng từ người bán và nhắn thời gian giao cụ thể qua số điện thoại của bạn.</p>
            </div>
          </div>
          <dl className="ok-meta" style={{ margin: "0", background: "#E9EEF5", borderRadius: "20px", padding: "18px 22px", display: "flex", flexDirection: "column", gap: "10px", fontSize: "15px" }}>
            <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}><dt style={{ display: "flex", flex: "none", color: "#1E3AC8", paddingTop: "2px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M3 10h18M8 3v4M16 3v4"></path></svg><span className="sr">Lịch giao</span></dt><dd style={{ margin: "0" }}>Lịch giao dự kiến: <strong>{dow(order.delivery_date)}, {fullDate(order.delivery_date)} · {order.slot_hours}</strong></dd></div>
            <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}><dt style={{ display: "flex", flex: "none", color: "#1E3AC8", paddingTop: "2px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path></svg><span className="sr">Người nhận</span></dt><dd style={{ margin: "0" }}>Người nhận: <strong>{recipient}</strong></dd></div>
          </dl>
          <dl aria-label={`Thanh toán đơn ${order.code}`} style={{ margin: "0", background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "20px", padding: "18px 22px", display: "flex", flexDirection: "column", gap: "10px", fontSize: "15px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}><dt>Tạm tính</dt><dd className="num nw" style={{ margin: "0", fontWeight: "700" }}>{vnd(order.subtotal)}</dd></div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
              <dt>{shipLabel(order.trips.length)}</dt>
              <dd className="num nw" style={{ margin: "0", fontWeight: "700", color: order.delivery_fee ? "#0E1635" : "#006B46" }}>{order.delivery_fee ? vnd(order.delivery_fee) : "Miễn phí giao"}</dd>
              {order.trips.length > 0 && <dd style={{ margin: "0", flex: "1 1 100%" }}><TripList trips={order.trips} free={!order.delivery_fee} /></dd>}
              {order.free_reason && <dd style={{ margin: "0", flex: "1 1 100%", fontSize: "13px", color: "#006B46", fontWeight: "600" }}>{freeText(order.free_reason, freeFrom)}</dd>}
            </div>
            <div style={{ borderTop: "1.5px solid #0E1635", paddingTop: "10px", display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}><dt style={{ fontWeight: "800" }}>Tổng cộng</dt><dd className="num nw" style={{ margin: "0", fontSize: "22px", fontWeight: "800", color: "#1E3AC8" }}>{vnd(order.total)}</dd></div>
          </dl>
          <ol className="tracker" aria-label="Tiến trình xử lý đơn hàng" style={{ listStyle: "none", margin: "0", padding: "0", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "8px", fontSize: "14px", fontWeight: "700" }}>
            {ORDER_STEPS.map((s, i) => (
              <li key={s} aria-current={i === 0 ? "step" : undefined} style={{ borderTop: `4px solid ${i === 0 ? "#1E3AC8" : "#D9E0EA"}`, paddingTop: "8px", color: i === 0 ? undefined : "#4F5973" }}>{ORDER_STATUS[s].label}{s === "delivered" && <> · đổi trả đến <span className="num nw">{dayMonth(addDays(order.delivery_date, 7))}</span></>}</li>
            ))}
          </ol>
          {order.payment === "qr" && t && (
            <section aria-labelledby="qr-h" style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "20px", padding: "24px", display: "flex", flexDirection: "column", gap: "18px" }}>
              <div>
                <h2 id="qr-h" style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>Thông tin chuyển khoản QR</h2>
                <p style={{ margin: "4px 0 0", fontSize: "14px", color: "#4F5973" }}>Vui lòng chuyển đúng số tiền và nội dung để ReFit xác nhận đơn tự động.</p>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "center" }}>
                <QrCode value={`${t.bank}|${t.account_no}|${t.amount}|${t.memo}`} size={168} label={`Mã QR chuyển khoản cho đơn hàng ${order.code}`} style={{ flex: "none", border: "1.5px solid #D9E0EA", borderRadius: "8px" }} />
                <dl className="qr-dl" style={{ margin: "0", display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px 20px", fontSize: "15px", flex: "1 1 300px", minWidth: "0" }}>
                  <div><dt style={{ color: "#4F5973" }}>Ngân hàng</dt><dd style={{ margin: "0", fontWeight: "700" }}>{t.bank}</dd></div>
                  <div><dt style={{ color: "#4F5973" }}>Chủ tài khoản</dt><dd style={{ margin: "0", fontWeight: "700" }}>{t.account_name}</dd></div>
                  <div><dt style={{ color: "#4F5973" }}>Số tài khoản</dt><dd className="num nw" style={{ margin: "0", fontWeight: "700" }}>{t.account_no}</dd></div>
                  <div><dt style={{ color: "#4F5973" }}>Số tiền</dt><dd className="num nw" style={{ margin: "0", fontSize: "24px", fontWeight: "800", color: "#1E3AC8" }}>{vnd(t.amount)}</dd></div>
                  <div style={{ gridColumn: "1 / -1", paddingTop: "12px", borderTop: "1.5px solid #D9E0EA", display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "center", justifyContent: "space-between" }}><div><dt style={{ color: "#4F5973" }}>Nội dung chuyển khoản</dt><dd className="num" style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>{t.memo}</dd></div><button type="button" className="btn btn-ghost btn-sm" onClick={copyMemo} aria-label={`Sao chép nội dung chuyển khoản ${t.memo}`} style={{ minHeight: "44px" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"></rect><path d="M5 15V5a2 2 0 0 1 2-2h10"></path></svg>Sao chép</button></div>
                </dl>
              </div>
            </section>
          )}
          {order.payment === "cod" && (
            <section aria-labelledby="cod-h" style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "20px", padding: "20px 24px" }}>
              <h2 id="cod-h" style={{ margin: "0 0 4px", fontSize: "20px", fontWeight: "800" }}>Thanh toán khi nhận hàng (COD)</h2>
              <p style={{ margin: "0", color: "#2D354C" }}>Bạn thanh toán <strong className="num nw">{vnd(order.total)}</strong> cho nhân viên Giao vận khi nhận và kiểm tra đủ số lượng món.</p>
            </section>
          )}
          <p className="escrow" style={{ margin: "0", display: "flex", gap: "10px", alignItems: "flex-start", background: "#E6F6FD", color: "#0E1635", borderRadius: "12px", padding: "14px 16px", fontSize: "14px" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0A6A90" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "1px" }}><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"></path><path d="m9 12 2 2 4-4"></path></svg><span>ReFit giữ số tiền thanh toán của bạn đến hết hạn 7 ngày đổi trả với lỗi ẩn rồi mới chuyển cho người bán. <Link className="shop-link" to="/about#doi-tra" style={{ fontWeight: "700" }}>Xem chính sách đổi trả</Link></span></p>
          <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
            <Link className="btn btn-ink btn-lg" to="/account">Theo dõi đơn trong Tài khoản</Link>
            <Link className="btn btn-ghost btn-lg" to="/combos">Xem thêm combo</Link>
            <Link className="btn btn-text" to="/">Về Trang chủ</Link>
          </div>
        </section>
      </main>
    </StoreLayout>
  );
}
