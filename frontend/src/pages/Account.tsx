import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { api, ApiError, imageUrl, uploadImage } from "../api/client";
import { logout, ME_KEY, useMe } from "../api/auth";
import { useCart } from "../api/cart";
import type { components } from "../api/schema";
import { StatusPill } from "../components/StatusPill";
import { StoreLayout } from "../components/StoreLayout";
import { useToast } from "../components/Toast";
import { date, dayMonth, isoDate, phone as fmtPhone, vnd } from "../lib/format";
import { HOTLINE, HOTLINE_TEL, HOURS } from "../lib/site";
import {
  ORDER_COMPLETED, ORDER_STATUS, ORDER_STEPS, RETURN_ISSUE, RETURN_REJECT_REASON, RETURN_RESOLUTION, RETURN_STATUS, returnView as returnPill,
  type StatusView,
} from "../lib/status";
import { freeText, shipLabel, TripList, tripName } from "./cart/ship";
import "./Account.css";

type Order = components["schemas"]["OrderOut"];
type OrderLine = Order["lines"][number];
type Return = components["schemas"]["ReturnOut"];
type Issue = components["schemas"]["ReturnIssue"];
type MyReturnIn = components["schemas"]["MyReturnIn"];
type Resolution = components["schemas"]["Resolution"];

const RESOLUTION_TEXT: Record<Resolution, string> = {
  refund: "Hoàn tiền 100% giá món (gồm phần phí giao tương ứng)",
  swap: "Đổi sang món khác trên sàn (bù hoặc hoàn phần chênh lệch)",
};

type Tab = "orders" | "returns" | "profile";
const TABS: readonly Tab[] = ["orders", "returns", "profile"];
const isTab = (t: string | null): t is Tab => TABS.some((x) => x === t);

const KEY = { orders: ["account", "orders"], returns: ["account", "returns"] } as const;

const ISSUE = RETURN_ISSUE;
const ISSUES: readonly Issue[] = ["khung_nut", "moi_mot", "oc_long", "chan_gap", "den_dien", "ngan_keo", "khac"];
const MAX_PHOTOS = 3;

const DOW = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const SR = { done: "đã xong", current: "đang ở bước này", todo: "chưa tới" } as const;

const today = () => isoDate(new Date());
const dayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`);
const plusDays = (iso: string, n: number) => { const d = dayOf(iso); d.setDate(d.getDate() + n); return isoDate(d); };
const fail = (e: unknown) => (e instanceof ApiError ? e.detail : "Có lỗi xảy ra, vui lòng thử lại.");
const photoAlt = (l: OrderLine["listing"]) => `${l.title} ${l.code}, ảnh ReFit chụp tại nhà người bán`;

/** One pill for a return. `refunded` is the courier's "done" for either resolution. */
const returnView = (r: Pick<Return, "status" | "resolution">): StatusView => returnPill(r.status, r.resolution);

const hasOpenReturn = (l: OrderLine) => l.return_status === "new" || l.return_status === "accepted";
/** An item can be returned once: a rejected request leaves it open for a new one. */
const canReturn = (l: OrderLine) => l.return_status === null || l.return_status === "rejected";

/** "Combo C-HT03 · Góc học tập tối giản", or the items' names. */
function orderTitle(o: Order) {
  const combos = [...new Map(o.lines.filter((l) => l.combo_code).map((l) => [l.combo_code, l.combo_name])).entries()];
  const singles = o.lines.filter((l) => !l.combo_code);
  if (!singles.length) return combos.map(([c, n]) => `Combo ${c} · ${n}`).join(", ");
  if (!combos.length) return singles.map((l) => l.listing.title).join(", ");
  return `${combos.map(([c, n]) => `Combo ${c} · ${n}`).join(", ")} + ${singles.length} món lẻ`;
}

function countText(o: Order) {
  const combos = new Set(o.lines.flatMap((l) => (l.combo_code ? [l.combo_code] : [])));
  const inCombos = o.lines.filter((l) => l.combo_code).length;
  const singles = o.lines.length - inCombos;
  return [...(combos.size ? [`${combos.size} combo (${inCombos} món)`] : []), ...(singles ? [`${singles} món lẻ`] : [])].join(" + ");
}

function Tracker({ order }: { order: Order }) {
  const at = order.status === "delivered" ? ORDER_STEPS.length : ORDER_STEPS.indexOf(order.status);
  const stamps = [order.created_at, order.confirmed_at, order.dispatched_at, order.delivered_on];
  return (
    <ol className="prog" aria-label={`Tiến độ đơn ${order.code}`}>
      {ORDER_STEPS.map((s, i) => {
        const state = i < at ? "done" : i === at ? "current" : "todo";
        const stamp = stamps[i];
        const when = stamp ? (state === "current" && stamp.slice(0, 10) === today() ? "Hôm nay" : dayMonth(stamp)) : s === "delivered" ? `Dự kiến ${dayMonth(order.delivery_date)}` : "";
        return (
          <li key={s} className={`prog-step is-${state}`} aria-current={state === "current" ? "step" : undefined}>
            <span className="prog-bar" aria-hidden="true"></span>
            <span className="prog-label">{ORDER_STATUS[s].label}<span className="sr">, {SR[state]}</span></span>
            <span className="prog-when num">{when}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Pic({ id, alt, className, style }: { id: string | null | undefined; alt: string; className?: string; style?: CSSProperties }) {
  const src = imageUrl(id);
  return <div className={`pic ${className ?? ""}`} style={style}>{src && <img alt={alt} src={src} />}</div>;
}

const Escrow = () => (
  <p className="escrow"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6z"></path></svg><span>ReFit giữ tiền đến khi hết 7 ngày đổi trả rồi mới chuyển cho người bán.</span></p>
);

const Chevron = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>;

/** "Giao vận", named once ReFit has assigned the courier. */
const courier = (name: string | null) => (name ? `Giao vận ${name}` : "Giao vận");

const ACTIVE_NOTE: Partial<Record<Order["status"], (o: Order) => string>> = {
  pending: (o) => `ReFit sẽ gọi xác nhận và hẹn lấy hàng từ người bán trong hôm nay.${o.courier_name ? ` ${courier(o.courier_name)} phụ trách đơn này.` : ""}`,
  picking: (o) => `${courier(o.courier_name)} đang thu gom các món từ người bán và sẽ gọi cho bạn 30 phút trước khi giao.`,
  delivering: (o) => `${courier(o.courier_name)} đang trên đường giao và sẽ gọi cho bạn 30 phút trước khi đến.`,
};

function payLine(o: Order) {
  const fee = o.delivery_fee ? `${shipLabel(o.trips.length)} ${vnd(o.delivery_fee)}` : o.free_reason === "combo" ? "Miễn phí giao (đơn có combo)" : "Miễn phí giao";
  const how = o.payment === "cod" ? "Thanh toán khi nhận (COD)" : `Chuyển khoản QR (${o.paid_at ? "Đã thanh toán" : "Chưa thanh toán"})`;
  return { how, fee };
}

/** An order on its way: picture, delivery estimate, tracker. */
function ActiveCard({ order, freeFrom, confirming, busy, onCancel }: { order: Order; freeFrom: number | undefined; confirming: boolean; busy: boolean; onCancel: () => void }) {
  const first = order.lines[0]?.listing;
  const { how, fee } = payLine(order);
  const h = `o-${order.code}-h`;
  return (
    <article className="card" aria-labelledby={h} style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
      <div className="ord-top">
        <Pic id={first?.image_id} alt={first ? photoAlt(first) : ""} style={{ aspectRatio: "4 / 3", borderRadius: "12px" }} />
        <div className="o1-txt" style={{ minWidth: "0", display: "flex", flexDirection: "column", gap: "6px" }}>
          <div className="row-between ord-head o1-head" style={{ alignItems: "center" }}><h3 id={h} style={{ margin: "0", fontSize: "16px", fontWeight: "700" }}><span className="num">Đơn {order.code}</span> <span className="muted" style={{ fontWeight: "500" }}>· Đặt ngày {date(order.created_at)}</span></h3><StatusPill view={ORDER_STATUS[order.status]} /></div>
          <p className="eta o1-eta">Giao dự kiến: {DOW[dayOf(order.delivery_date).getDay()]}, {date(order.delivery_date)} · <span className="num" style={{ whiteSpace: "nowrap" }}>{order.slot_hours}</span></p>
          <p className="o1-name" style={{ margin: "0", fontWeight: "700" }}>{orderTitle(order)}</p>
          <p className="muted" style={{ margin: "0", fontSize: "15px" }}>{how}: <strong className="num" style={{ color: "#1E3AC8", whiteSpace: "nowrap" }}>{vnd(order.total)}</strong> · {fee}</p>
          <Escrow />
        </div>
      </div>
      <Tracker order={order} />
      <details className="fold">
        <summary>Chi tiết thanh toán và phí giao<Chevron /></summary>
        <div style={{ display: "flex", padding: "8px 0 4px" }}><Receipt order={order} freeFrom={freeFrom} /></div>
      </details>
      <div className="row-between" style={{ alignItems: "center", paddingTop: "16px", borderTop: "1px solid #E9EEF5" }}>
        <p className="muted" style={{ margin: "0", fontSize: "15px", maxWidth: "560px" }}>{ACTIVE_NOTE[order.status]?.(order)}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {order.actions.includes("cancel") && <button type="button" className="btn btn-text" disabled={busy} onClick={onCancel} style={{ minHeight: "44px", color: confirming ? "#B91C2E" : undefined }}>{confirming ? "Bấm lần nữa để hủy đơn" : "Hủy đơn"}</button>}
          <a className="btn btn-ghost btn-sm" href={HOTLINE_TEL} style={{ minHeight: "44px" }}>Gọi ReFit đổi lịch giao</a>
        </div>
      </div>
    </article>
  );
}

/** The 7-day return window as one segment per day, today filled. */
function ReturnWindow({ order }: { order: Order }) {
  if (!order.delivered_on || !order.return_until) return null;
  const now = today();
  if (!order.return_open) {
    return <p className="rw" style={{ margin: "0", fontWeight: "700" }}>Đã hết hạn đổi trả ngày {date(order.return_until)}</p>;
  }
  const days = Array.from({ length: 7 }, (_, i) => plusDays(order.delivered_on!, i + 1));
  return (
    <div className="rw" role="group" aria-label={`Thời hạn đổi trả đơn ${order.code}: còn ${order.return_days_left} ngày, đến ${date(order.return_until)}`}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 16px", justifyContent: "space-between", alignItems: "baseline" }}>
        <strong style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "16px" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></svg><span>Còn {order.return_days_left} ngày đổi trả · đến <span className="num">{date(order.return_until)}</span></span></strong>
        <span className="num" style={{ fontSize: "13px" }}>Nhận hàng {dayMonth(order.delivered_on)} · hôm nay {dayMonth(now)}</span>
      </div>
      <ol className="rw-days" aria-hidden="true">
        {days.map((d) => <li key={d} className={d === now ? "is-today" : ""}><span className="rw-seg"></span><span className="num">{dayMonth(d)}</span></li>)}
      </ol>
    </div>
  );
}

/** "Đang có yêu cầu đổi trả DT-1052", or how a finished one ended. */
function lineReturn(l: OrderLine): { text: string; view: StatusView } | null {
  if (!l.return_code || !l.return_status) return null;
  if (hasOpenReturn(l)) return { text: `Đang có yêu cầu đổi trả ${l.return_code}`, view: RETURN_STATUS.new };
  if (l.return_status === "refunded") return { text: `Đã xử lý đổi trả ${l.return_code}`, view: RETURN_RESOLUTION.refund };
  return { text: `Yêu cầu đổi trả ${l.return_code} bị từ chối`, view: RETURN_STATUS.rejected };
}

/** The order's lines under their trip when more than one seller shipped; one flat group otherwise. */
function tripGroups(o: Order) {
  if (o.trips.length < 2) return [{ head: "", lines: o.lines }];
  return o.trips.map((t, i) => ({ head: tripName(t), lines: o.lines.filter((l) => l.trip === i) }));
}

const TripHead = ({ text }: { text: string }) => (text ? <li style={{ padding: "12px 0 0", fontSize: "13px", fontWeight: "800", color: "#4F5973", borderTop: "0" }}>{text}</li> : null);

function Receipt({ order, freeFrom }: { order: Order; freeFrom: number | undefined }) {
  const reason = order.free_reason;
  const feeNote = reason && (reason === "combo" || freeFrom) ? freeText(reason, freeFrom ?? 0) : "";
  const { how } = payLine(order);
  return (
    <div className="rcpt">
      <span style={{ fontSize: "13px", fontWeight: "800", color: "#4F5973" }}>Thanh toán</span>
      <dl>
        <div className="rcpt-row"><span className="rcpt-op" aria-hidden="true" style={{ background: "transparent" }}></span><dt>Tạm tính<small>{countText(order)}</small></dt><dd className="num">{vnd(order.subtotal)}</dd></div>
        <div className="rcpt-row" style={{ flexWrap: "wrap" }}><span className="rcpt-op" aria-hidden="true">+</span><dt>{shipLabel(order.trips.length)}{feeNote && <small>{feeNote}</small>}</dt><dd className="num">{order.delivery_fee ? vnd(order.delivery_fee) : "Miễn phí"}</dd>
          {order.trips.length > 0 && <dd style={{ flex: "1 1 100%", margin: "0", paddingLeft: "32px", textAlign: "left", fontSize: "13px", fontWeight: "500", whiteSpace: "normal" }}><TripList trips={order.trips} free={!order.delivery_fee} /></dd>}</div>
        <div className="rcpt-row rcpt-total"><span className="rcpt-op" aria-hidden="true">=</span><dt>Tổng cộng</dt><dd className="num">{vnd(order.total)}</dd></div>
      </dl>
      <div className="rcpt-pay"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ flex: "none" }}><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"></path></svg><span>{how}</span></div>
      <Escrow />
    </div>
  );
}

interface FormErrors { item?: true; issue?: true; files?: true; desc?: true; confirm?: true }

/** The 7-day hidden-defect return for one item of a delivered order. */
function ReturnForm({ order, onSent, onClose }: { order: Order; onSent: (r: Return) => void; onClose: () => void }) {
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const eligible = order.lines.filter(canReturn);
  const [item, setItem] = useState(eligible[0]?.listing.code ?? "");
  const [issue, setIssue] = useState<Issue | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [desc, setDesc] = useState("");
  const [preferred, setPreferred] = useState<Resolution>("refund");
  const [confirm, setConfirm] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  const send = useMutation({
    mutationFn: async (body: Omit<MyReturnIn, "photo_ids">) => {
      const photo_ids = await Promise.all(files.map(uploadImage));
      return api.post<Return>(`/me/orders/${order.code}/returns`, { ...body, photo_ids });
    },
    onSuccess: onSent,
    onError: (e) => toast(fail(e)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs: FormErrors = {
      ...(!eligible.some((l) => l.listing.code === item) && { item: true }),
      ...(!issue && { issue: true }),
      ...(!files.length && { files: true }),
      ...(!desc.trim() && { desc: true }),
      ...(!confirm && { confirm: true }),
    };
    setErrors(errs);
    const first = ([["item", 'input[name="rt-item"]:not([disabled])'], ["issue", '[data-f="issue"] button'], ["files", "#rt-files"], ["desc", "#rt-desc"], ["confirm", "#rt-confirm"]] as const).find(([k]) => errs[k]);
    if (first || !issue) return formRef.current?.querySelector<HTMLElement>(first?.[1] ?? "button")?.focus();
    send.mutate({ listing_code: item, issue, description: desc.trim(), not_on_tem_confirmed: true, preferred });
  };

  const daysLeft = order.return_days_left ?? 0;
  return (
    <form ref={formRef} id="rform" className="rform rise" aria-labelledby="rform-h" noValidate onSubmit={submit}>
      <div className="row-between" style={{ alignItems: "flex-start" }}>
        <div style={{ maxWidth: "620px" }}>
          <h4 id="rform-h" style={{ margin: "0", fontSize: "22px", lineHeight: "1.2", fontWeight: "800" }}>Gửi yêu cầu Đổi trả 7 ngày với lỗi ẩn</h4>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: "15px" }}>Áp dụng cho lỗi kết cấu hoặc chức năng có từ trước khi giao nhưng không có trong Lỗi đã ghi nhận trên Tem kiểm định QR và ảnh đăng bán.</p>
        </div>
        <button type="button" className="btn btn-text" onClick={onClose} aria-label="Đóng biểu mẫu">Đóng</button>
      </div>

      <fieldset>
        <legend><span className="q-n" aria-hidden="true">1</span>Chọn món gặp lỗi trong đơn {order.code}</legend>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {order.lines.map((l) => {
            const open = !canReturn(l);
            return (
              <label key={l.listing.code} className="opt">
                <input type="radio" name="rt-item" value={l.listing.code} checked={!open && item === l.listing.code} disabled={open} onChange={() => setItem(l.listing.code)} />
                <Pic id={l.listing.image_id} alt="" style={{ width: "44px", height: "44px", borderRadius: "8px", flex: "none" }} />
                <span style={{ flex: "1 1 auto", minWidth: "0" }}><strong style={{ display: "block", fontSize: "15px" }}>{l.listing.title} <span className="num muted" style={{ fontWeight: "500" }}>· {l.listing.code}</span></strong><span style={{ fontSize: "13px", color: open ? "#4F5973" : "#005236" }}>{open ? lineReturn(l)?.text : `Đã giao ${order.delivered_on ? dayMonth(order.delivered_on) : ""} · còn ${daysLeft} ngày đổi trả`}</span></span>
              </label>
            );
          })}
        </div>
        {errors.item && <p className="err" role="alert">Vui lòng chọn món gặp lỗi.</p>}
      </fieldset>

      <fieldset>
        <legend><span className="q-n" aria-hidden="true">2</span>Nhóm lỗi bạn gặp phải</legend>
        <div className="chips" data-f="issue">
          {ISSUES.map((k) => <button key={k} type="button" className="chip" aria-pressed={issue === k} onClick={() => setIssue(k)}>{ISSUE[k]}</button>)}
        </div>
        {errors.issue && <p className="err" role="alert">Vui lòng chọn một nhóm lỗi.</p>}
      </fieldset>

      <div>
        <p className="q"><span className="q-n" aria-hidden="true">3</span>Ảnh minh họa</p>
        <div className="upl">
          <input id="rt-files" className="sr" type="file" accept="image/*" multiple onChange={(e) => { setFiles([...files, ...Array.from(e.target.files ?? [])].slice(0, MAX_PHOTOS)); e.target.value = ""; }} />
          <label htmlFor="rt-files" className="btn btn-ghost" style={{ minHeight: "44px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v12H4z"></path><circle cx="12" cy="13" r="3.5"></circle></svg>Tải ảnh lên</label>
          <span className="muted" style={{ fontSize: "14px", flex: "1 1 260px" }}>Tối đa {MAX_PHOTOS} ảnh. Chụp rõ vị trí lỗi để ReFit đối chiếu nhanh với ảnh kiểm định gốc.</span>
        </div>
        {files.length > 0 && (
          <ul className="files" aria-label="Tệp đã chọn">
            {files.map((f, i) => <li key={`${f.name}-${i}`}><span>{f.name}</span><button type="button" aria-label={`Bỏ tệp ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"></path></svg></button></li>)}
          </ul>
        )}
        {errors.files && <p className="err" role="alert">Vui lòng tải lên ít nhất 1 ảnh chụp rõ lỗi.</p>}
      </div>

      <div>
        <label className="q" htmlFor="rt-desc"><span className="q-n" aria-hidden="true">4</span>Mô tả chi tiết lỗi</label>
        <textarea id="rt-desc" className="field" rows={3} placeholder="Ví dụ: Ngăn kéo bị kẹt cứng ở ray bên phải, không thể kéo ra khi đặt đồ." value={desc} onChange={(e) => setDesc(e.target.value)} aria-invalid={!!errors.desc}></textarea>
        {errors.desc && <p className="err" role="alert">Vui lòng mô tả ngắn gọn tình trạng lỗi.</p>}
      </div>

      <fieldset>
        <legend><span className="q-n" aria-hidden="true">5</span>Nếu được chấp nhận, bạn muốn</legend>
        <div className="grid2">
          {(["refund", "swap"] as const).map((k) => (
            <label key={k} className="opt"><input type="radio" name="rt-res" value={k} checked={preferred === k} onChange={() => setPreferred(k)} /><span style={{ fontSize: "15px" }}>{RESOLUTION_TEXT[k]}</span></label>
          ))}
        </div>
      </fieldset>

      <div>
        <label className="opt" style={{ alignItems: "flex-start", background: "#FAFBFA" }}><input id="rt-confirm" type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} aria-invalid={!!errors.confirm} style={{ marginTop: "2px" }} /><span style={{ fontSize: "15px" }}>Tôi xác nhận lỗi này không nằm trong mục Lỗi đã ghi nhận trên Tem kiểm định QR và ảnh sản phẩm.</span></label>
        {errors.confirm && <p className="err" role="alert">Vui lòng xác nhận lỗi này chưa có trên Tem kiểm định QR và ảnh đăng bán.</p>}
      </div>

      <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <button type="submit" className="btn btn-ink btn-lg" disabled={send.isPending}>{send.isPending ? "Đang gửi yêu cầu..." : "Gửi yêu cầu đổi trả"}</button>
        <button type="button" className="btn btn-text" onClick={onClose}>Đóng biểu mẫu</button>
      </div>
    </form>
  );
}

/** A delivered order still in (or just past) its return window. */
function DeliveredCard({ order, freeFrom, formOpen, sent, onOpenForm, onCloseForm, onSent, onReturns }: {
  order: Order; freeFrom: number | undefined; formOpen: boolean; sent: Return | null;
  onOpenForm: () => void; onCloseForm: () => void; onSent: (r: Return) => void; onReturns: () => void;
}) {
  const h = `o-${order.code}-h`;
  const showCta = order.return_open && !formOpen && !sent && order.lines.some(canReturn);
  return (
    <article className="card" aria-labelledby={h} style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      <div className="row-between ord-head" style={{ alignItems: "center" }}>
        <h3 id={h} style={{ margin: "0", fontSize: "16px", fontWeight: "700" }}><span className="num">Đơn {order.code}</span> <span className="muted" style={{ fontWeight: "500" }}>· Đặt ngày {date(order.created_at)}{order.delivered_on && ` · Đã giao ${date(order.delivered_on)}`}</span></h3>
        <StatusPill view={ORDER_STATUS.delivered} />
      </div>
      <ReturnWindow order={order} />
      <div className="o2-body">
        <ul className="items" aria-label={`Các món trong đơn ${order.code}`}>
          {tripGroups(order).map((g, gi) => <Fragment key={gi}><TripHead text={g.head} />{g.lines.map((l) => {
            const ret = lineReturn(l);
            return (
              <li key={l.listing.code} style={{ alignItems: "flex-start" }}>
                <Pic id={l.listing.image_id} alt={photoAlt(l.listing)} className="thumb" />
                <div style={{ flex: "1 1 auto", minWidth: "0" }}>
                  <div style={{ display: "flex", gap: "12px", justifyContent: "space-between", alignItems: "baseline" }}><strong style={{ minWidth: "0" }}>{l.listing.title}</strong><span className="num" style={{ fontWeight: "800", whiteSpace: "nowrap" }}>{vnd(l.listed_price)}</span></div>
                  <span className="num muted" style={{ fontSize: "13px" }}>{l.listing.code}</span>
                  {ret && <span style={{ display: "block", marginTop: "4px" }}><StatusPill tone={ret.view.tone} style={{ whiteSpace: "normal" }}>{ret.text}</StatusPill></span>}
                  <div className="item-acts">
                    <Link className="lnk" to={`/tem/${l.listing.code}`} aria-label={`Xem Tem kiểm định QR của ${l.listing.title} ${l.listing.code}`}>Xem Tem kiểm định QR</Link>
                    {ret && <button type="button" className="lnk" onClick={onReturns}>Xem tiến độ đổi trả</button>}
                  </div>
                </div>
              </li>
            );
          })}</Fragment>)}
        </ul>
        <Receipt order={order} freeFrom={freeFrom} />
      </div>

      {showCta && (
        <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px" }}>
          <button type="button" className="btn btn-ink" onClick={onOpenForm} aria-expanded="false" aria-controls="rform">Yêu cầu đổi trả lỗi ẩn</button>
          <span className="muted" style={{ fontSize: "14px" }}>Chỉ áp dụng cho lỗi ẩn, không ghi trên tem và không thấy trong ảnh.</span>
        </div>
      )}
      {sent && (
        <div className="done-box rise" role="status">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "2px" }}><path d="M20 6 9 17l-5-5"></path></svg>
          <div style={{ minWidth: "0" }}>
            <strong style={{ display: "block", fontSize: "17px", color: "#0E1635" }}>Đã tiếp nhận yêu cầu đổi trả <span className="num">{sent.code}</span></strong>
            <p style={{ margin: "4px 0 12px", fontSize: "15px" }}>ReFit sẽ đối chiếu với Tem kiểm định QR và phản hồi cho bạn trước {date(sent.answer_by)} (trong vòng 48 giờ). Bạn có thể theo dõi tại mục Đổi trả.</p>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onReturns} style={{ minHeight: "44px" }}>Xem tiến độ đổi trả</button>
          </div>
        </div>
      )}
      {formOpen && <ReturnForm order={order} onSent={onSent} onClose={onCloseForm} />}

      <details className="fold">
        <summary>Tiến độ giao đơn {order.code}<Chevron /></summary>
        <div style={{ padding: "8px 0 4px" }}><Tracker order={order} /></div>
      </details>
    </article>
  );
}

/** A completed or cancelled order inside the fold: items, how its returns ended, total. */
function ClosedOrder({ order, returns, onReturns }: { order: Order; returns: Return[]; onReturns: () => void }) {
  const h = `o-${order.code}-h`;
  const cancelled = order.status === "cancelled";
  const handled = order.lines.flatMap((l) => {
    const r = returns.find((x) => x.code === l.return_code);
    if (!r || r.status !== "refunded") return [];
    return [`Đã xử lý đổi trả ${r.code} (${r.resolution === "swap" ? "đã đổi món" : `hoàn ${vnd(r.refund_amount ?? 0)}`}).`];
  });
  return (
    <article aria-labelledby={h} style={{ display: "flex", flexDirection: "column", gap: "14px", padding: "14px 0 18px", borderTop: "1px solid #E9EEF5" }}>
      <div className="row-between ord-head" style={{ alignItems: "center" }}>
        <h3 id={h} style={{ margin: "0", fontSize: "16px", fontWeight: "700" }}><span className="num">Đơn {order.code}</span> <span className="muted" style={{ fontWeight: "500" }}>· {cancelled ? `Đã hủy ${order.cancelled_at ? date(order.cancelled_at) : ""}` : `Đã giao ${order.delivered_on ? date(order.delivered_on) : ""}`}</span></h3>
        <StatusPill view={cancelled ? ORDER_STATUS.cancelled : ORDER_COMPLETED} />
      </div>
      <ul className="items" aria-label={`Các món trong đơn ${order.code}`}>
        {tripGroups(order).map((g, gi) => <Fragment key={gi}><TripHead text={g.head} />{g.lines.map((l) => (
          <li key={l.listing.code} style={{ alignItems: "flex-start" }}>
            <Pic id={l.listing.image_id} alt={photoAlt(l.listing)} className="thumb" />
            <div style={{ flex: "1 1 auto", minWidth: "0" }}>
              <div style={{ display: "flex", gap: "12px", justifyContent: "space-between", alignItems: "baseline" }}><strong style={{ minWidth: "0" }}>{l.listing.title}</strong><span className="num" style={{ fontWeight: "800", whiteSpace: "nowrap" }}>{vnd(l.listed_price)}</span></div>
              <span className="num muted" style={{ fontSize: "13px" }}>{l.listing.code}</span>
              {!cancelled && (
                <div className="item-acts">
                  <Link className="lnk" to={`/tem/${l.listing.code}`} aria-label={`Xem Tem kiểm định QR của ${l.listing.title} ${l.listing.code}`}>Xem Tem kiểm định QR</Link>
                  {l.return_code && <button type="button" className="lnk" onClick={onReturns}>Xem tiến độ đổi trả</button>}
                </div>
              )}
            </div>
          </li>
        ))}</Fragment>)}
      </ul>
      {handled.map((t) => <div key={t} className="done-row"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "2px" }}><path d="M20 6 9 17l-5-5"></path></svg><span>{t}</span></div>)}
      <p style={{ margin: "0", fontSize: "15px", textAlign: "right" }}><span className="muted">Tổng thanh toán</span> <strong className="num" style={{ color: "#1E3AC8", fontSize: "18px", whiteSpace: "nowrap" }}>{vnd(order.total)}</strong></p>
    </article>
  );
}

function ReturnCard({ r }: { r: Return }) {
  const view = returnView(r);
  const final = r.status !== "new";
  const outcome = r.status === "new" ? `ReFit đang đối chiếu ảnh bạn gửi với ảnh và Tem kiểm định QR. Phản hồi dự kiến trước ${date(r.answer_by)} (trong 48 giờ).`
    : r.status === "accepted" ? `ReFit đã chấp nhận yêu cầu. ${courier(r.courier_name)} sẽ gọi hẹn lấy lại món miễn phí tại nhà bạn.`
      : r.status === "rejected" ? `Lý do: ${r.reject_reason ? RETURN_REJECT_REASON[r.reject_reason] : "ReFit sẽ gọi giải thích chi tiết."}`
        : r.resolution === "swap" ? "Đã lấy lại món miễn phí và đổi sang món khác cho bạn." : `Đã lấy lại món miễn phí và hoàn ${vnd(r.refund_amount ?? 0)} về tài khoản của bạn.`;
  const photo = r.photo_ids[0];
  return (
    <li className="card rcard">
      <Pic id={photo ?? r.listing.image_id} alt={photo ? `Ảnh bạn gửi: ${r.listing.title} ${r.listing.code}` : photoAlt(r.listing)} style={{ aspectRatio: "1 / 1", borderRadius: "12px" }} />
      <div style={{ minWidth: "0" }}>
        <div className="row-between ord-head" style={{ alignItems: "center" }}><h3 style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}><span className="num">{r.code}</span> <span className="muted" style={{ fontSize: "14px", fontWeight: "500" }}>· Gửi ngày {date(r.created_at)} · Đơn {r.order_code}</span></h3><StatusPill view={view} /></div>
        <p style={{ margin: "6px 0 0", fontWeight: "700" }}>{r.listing.code} · {r.listing.title}</p>
        <p className="muted" style={{ margin: "2px 0 0", fontSize: "15px" }}>Lỗi: {ISSUE[r.issue]}{r.description && !r.description.startsWith(ISSUE[r.issue]) && ` · ${r.description}`}</p>
        {(r.status === "new" || r.status === "accepted") && <p className="muted" style={{ margin: "2px 0 0", fontSize: "15px" }}>Nếu được chấp nhận, bạn muốn: {r.preferred === "swap" ? "đổi sang món khác" : "hoàn tiền 100% giá món"}</p>}
        <ol className="rsteps" aria-label={`Tiến độ ${r.code}`}>
          <li className="on"><span className="dot" aria-hidden="true"></span>Đã gửi</li>
          <li className="on"><span className="dot" aria-hidden="true"></span>ReFit xem xét (48 giờ)</li>
          <li className={final ? "on" : ""}><span className="dot" aria-hidden="true"></span>{final ? view.label : "Kết quả"}</li>
        </ol>
        {r.status === "refunded" && r.resolution !== "swap"
          ? <div className="out out-done"><span className="out-amt num">{vnd(r.refund_amount ?? 0)}</span><span style={{ flex: "1 1 220px", minWidth: "0" }}>{outcome}</span></div>
          : <p className="out out-wait" style={{ marginBottom: "0" }}>{outcome}</p>}
      </div>
    </li>
  );
}

function Panel({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div className="panel" style={style}>{children}</div>;
}

export default function Account() {
  const { data: me } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab");
  const tab: Tab = isTab(asked) ? asked : "orders";
  const [formFor, setFormFor] = useState<string | null>(null);
  const [sent, setSent] = useState<Return | null>(null);
  const [cancelArm, setCancelArm] = useState<string | null>(null);

  const orders = useQuery({ queryKey: KEY.orders, queryFn: () => api.get<Order[]>("/me/orders") });
  const returns = useQuery({ queryKey: KEY.returns, queryFn: () => api.get<Return[]>("/me/returns") });
  const freeFrom = useCart<{ count: number; free_delivery_from?: number }>().data?.free_delivery_from;

  const cancel = useMutation({
    mutationFn: (code: string) => api.post<Order>(`/me/orders/${code}/cancel`),
    onSuccess: (o) => { setCancelArm(null); toast(`Đã hủy đơn ${o.code}`); void qc.invalidateQueries({ queryKey: KEY.orders }); },
    onError: (e) => toast(fail(e)),
  });

  const pick = (t: Tab) => { setFormFor(null); setParams(t === "orders" ? {} : { tab: t }); };
  const orderList = orders.data ?? [];
  const returnList = returns.data ?? [];
  const active = orderList.filter((o) => o.status === "pending" || o.status === "picking" || o.status === "delivering");
  const delivered = orderList.filter((o) => o.status === "delivered" && !o.completed);
  const closed = orderList.filter((o) => o.completed || o.status === "cancelled");
  const windowOpen = delivered.filter((o) => o.return_open);
  const returnable = windowOpen.find((o) => o.lines.some(canReturn));
  const latest = orderList[0];

  const startReturn = (code: string) => { setSent(null); setFormFor(code); setParams({}); };
  const onSent = (r: Return) => {
    setFormFor(null);
    setSent(r);
    void qc.invalidateQueries({ queryKey: ["account"] });
  };

  const onLogout = async () => {
    try {
      await logout();
    } catch (e) {
      return toast(fail(e));
    }
    qc.removeQueries({ queryKey: ["account"] });
    qc.setQueryData(ME_KEY, null);
    navigate("/login", { replace: true });
  };

  const given = me ? me.name.trim().split(/\s+/).slice(-2).join(" ") : "";
  const sub = [me?.name, me?.phone ? fmtPhone(me.phone) : me?.email, latest ? `${latest.address}, ${latest.district_name}` : ""].filter(Boolean);
  const addresses = [...new Map(orderList.map((o) => [`${o.address}|${o.district_name}`, o])).values()];
  const intro = [
    ...(active.length ? [<strong key="a">{active.length} đơn đang trên đường</strong>] : []),
    ...(windowOpen.length ? [<strong key="w">{windowOpen.length} đơn còn hạn đổi trả</strong>] : []),
  ];

  return (
    <StoreLayout page="account" title="Pre-loved ReFit · Tài khoản">
      <main id="noi-dung">
        <div className="acc-wrap">
          <p className="eyebrow">Tài khoản người mua</p>
          <div style={{ display: "flex", gap: "12px", alignItems: "center", justifyContent: "space-between" }}>
            <h1 style={{ flex: "1 1 auto", minWidth: "0", margin: "0", fontSize: "clamp(34px, 4vw, 54px)", lineHeight: "1.08", fontWeight: "800" }}>Chào {given}</h1>
            <button type="button" className="btn btn-text" onClick={onLogout} style={{ flex: "none", minHeight: "44px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 4h4v16h-4"></path><path d="M10 8l-4 4 4 4"></path><path d="M6 12h10"></path></svg>Đăng xuất</button>
          </div>
          {sub.length > 0 && <p className="muted" style={{ margin: "8px 0 0", fontSize: "15px" }}>{sub.join(" · ")}</p>}

          <div className="seg acc-tabs" role="tablist" aria-label="Điều hướng mục tài khoản người mua" style={{ marginTop: "28px" }}>
            <button type="button" role="tab" className="seg-btn" aria-selected={tab === "orders"} aria-controls="acc-panel" onClick={() => pick("orders")}>Đơn hàng <span className="num" style={{ fontWeight: "500" }}>({orderList.length})</span></button>
            <button type="button" role="tab" className="seg-btn" aria-selected={tab === "returns"} aria-controls="acc-panel" onClick={() => pick("returns")}>Đổi trả <span className="num" style={{ fontWeight: "500" }}>({returnList.length})</span></button>
            <button type="button" role="tab" className="seg-btn" aria-selected={tab === "profile"} aria-controls="acc-panel" onClick={() => pick("profile")}>Hồ sơ</button>
          </div>

          <div className="acc-cols">
            <div className="acc-main" id="acc-panel" role="tabpanel">
              {tab === "orders" && <>
                <h2 className="sr">Đơn hàng của bạn</h2>
                {orders.isPending && <p className="muted" style={{ margin: "0" }}>Đang tải đơn hàng...</p>}
                {orders.isError && <p className="err" role="alert" style={{ margin: "0" }}>Không tải được đơn hàng. Tải lại trang để thử lại.</p>}
                {intro.length > 0 && <p style={{ margin: "0", fontSize: "17px", color: "#2D354C" }}>Bạn có {intro.length === 2 ? <>{intro[0]} và {intro[1]}</> : intro[0]}.</p>}
                {active.map((o) => (
                  <ActiveCard key={o.code} order={o} freeFrom={freeFrom} confirming={cancelArm === o.code} busy={cancel.isPending}
                    onCancel={() => (cancelArm === o.code ? cancel.mutate(o.code) : setCancelArm(o.code))} />
                ))}
                {delivered.map((o) => (
                  <DeliveredCard key={o.code} order={o} freeFrom={freeFrom} formOpen={formFor === o.code} sent={sent?.order_code === o.code ? sent : null}
                    onOpenForm={() => startReturn(o.code)} onCloseForm={() => setFormFor(null)} onSent={onSent} onReturns={() => pick("returns")} />
                ))}
                {closed.length > 0 && (
                  <details className="fold card" style={{ padding: "8px 24px" }}>
                    <summary>Đơn đã hoàn tất ({closed.length})<Chevron /></summary>
                    {closed.map((o) => <ClosedOrder key={o.code} order={o} returns={returnList} onReturns={() => pick("returns")} />)}
                  </details>
                )}
                {orders.isSuccess && orderList.length === 0 && (
                  <div className="empty">
                    <div className="empty-txt">
                      <h3 style={{ margin: "0", fontSize: "24px", lineHeight: "1.2", fontWeight: "800" }}>Bạn chưa có đơn hàng nào</h3>
                      <p className="muted" style={{ margin: "0", fontSize: "16px" }}>Xem các Combo góc học tập, Combo góc sửa soạn hoặc Món lẻ đã được kiểm định và làm sạch tại Hà Nội.</p>
                      <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "4px" }}><Link className="btn btn-ink" to="/combos">Xem combo ngay</Link><Link className="btn btn-ghost" to="/items">Xem món lẻ</Link></div>
                    </div>
                  </div>
                )}
              </>}

              {tab === "returns" && <>
                <div className="row-between" style={{ alignItems: "flex-end" }}>
                  <div style={{ maxWidth: "620px" }}>
                    <h2 style={{ margin: "0", fontSize: "clamp(24px, 2.4vw, 30px)", lineHeight: "1.15", fontWeight: "800" }}>Yêu cầu Đổi trả 7 ngày với lỗi ẩn</h2>
                    <p className="muted" style={{ margin: "6px 0 0", fontSize: "15px" }}>ReFit phản hồi trong vòng 48 giờ. Nếu được chấp nhận, Giao vận đến lấy lại món miễn phí tại nhà bạn.</p>
                  </div>
                  {returnable && <button type="button" className="btn btn-ink" onClick={() => startReturn(returnable.code)}>Gửi yêu cầu mới</button>}
                </div>
                {returns.isError && <p className="err" role="alert" style={{ margin: "0" }}>Không tải được yêu cầu đổi trả. Tải lại trang để thử lại.</p>}
                {returnList.length > 0 && (
                  <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "16px" }}>
                    {returnList.map((r) => <ReturnCard key={r.code} r={r} />)}
                  </ul>
                )}
                {returns.isSuccess && returnList.length === 0 && (
                  <div className="empty">
                    <div className="empty-txt">
                      <h3 style={{ margin: "0", fontSize: "24px", lineHeight: "1.2", fontWeight: "800" }}>Chưa có yêu cầu đổi trả nào</h3>
                      <p className="muted" style={{ margin: "0", fontSize: "16px" }}>Nếu phát hiện lỗi ẩn trong vòng 7 ngày từ lúc nhận hàng, bạn có thể gửi yêu cầu tại mục Đơn hàng hoặc quét Tem kiểm định QR dán trên món đồ.</p>
                      <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "4px" }}><button type="button" className="btn btn-ink" onClick={() => pick("orders")}>Xem đơn hàng</button><Link className="btn btn-ghost" to="/tem">Tra Tem kiểm định QR</Link></div>
                    </div>
                  </div>
                )}
              </>}

              {tab === "profile" && me && <>
                <section className="card" aria-labelledby="pf-info-h" style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                  <h2 id="pf-info-h" style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>Thông tin cá nhân</h2>
                  <dl className="pf-dl">
                    <div><dt>Họ và tên</dt><dd>{me.name}</dd></div>
                    <div><dt>Số điện thoại</dt><dd className="num">{me.phone ? fmtPhone(me.phone) : "Chưa thêm"}</dd></div>
                    <div><dt>Email nhận thông báo</dt><dd style={me.email ? undefined : { fontWeight: "500", color: "#4F5973" }}>{me.email ?? "Chưa thêm"}</dd></div>
                  </dl>
                  <p className="hint" style={{ margin: "0" }}>Cần đổi thông tin? Gọi hoặc Zalo <a className="num" href={HOTLINE_TEL} style={{ fontWeight: "700", color: "#1E3AC8" }}>{HOTLINE}</a>.</p>
                </section>
                <section className="card" aria-labelledby="pf-addr-h" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  <h2 id="pf-addr-h" style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>Địa chỉ nhận hàng</h2>
                  {addresses.length > 0 ? (
                    <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "10px" }}>
                      {addresses.map((o, i) => (
                        <li key={`${o.address}|${o.district_name}`} style={{ padding: "14px 16px", borderRadius: "12px", background: "#FAFBFA", border: "1.5px solid #D9E0EA" }}>
                          <strong style={{ display: "block" }}>{o.name} · <span className="num">{fmtPhone(o.phone)}</span>{i === 0 && <StatusPill tone="st-done" style={{ marginLeft: "8px" }}>Dùng gần nhất</StatusPill>}</strong>
                          <span className="muted" style={{ fontSize: "15px" }}>{o.address}, {o.district_name}, Hà Nội</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="muted" style={{ margin: "0" }}>Địa chỉ bạn nhập khi đặt đơn sẽ hiện ở đây.</p>}
                </section>
              </>}
            </div>

            <aside className="acc-side" aria-label="Hỗ trợ">
              {tab === "profile" ? (
                <Panel style={{ background: "#F3ECE1" }}>
                  <h2 style={{ margin: "0", fontSize: "18px", lineHeight: "1.3", fontWeight: "800" }}>Bạn có đồ cũ muốn bán lại tại Hà Nội</h2>
                  <p style={{ margin: "6px 0 14px", fontSize: "15px", color: "#2D354C" }}>Bạn có thể đặt lịch Đăng bán ngay mà không cần tạo tài khoản mới.</p>
                  <Link className="btn btn-ghost" to="/sell" style={{ width: "100%" }}>Đăng bán đồ cũ</Link>
                </Panel>
              ) : (
                <Panel>
                  <h2 style={{ margin: "0 0 10px", fontSize: "18px", fontWeight: "800" }}>Khi nào được đổi trả?</h2>
                  <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Trong 7 ngày từ lúc nhận, với lỗi kết cấu hoặc chức năng có từ trước khi giao, không ghi trên tem và không thấy trong ảnh đăng bán.</p>
                  <details className="fold" style={{ marginTop: "6px" }}>
                    <summary>Ví dụ và trường hợp không áp dụng<Chevron /></summary>
                    <p style={{ margin: "4px 0 0", fontSize: "14px", color: "#2D354C" }}><strong>Ví dụ:</strong> khung nứt, gãy; mối mọt; ốc long không siết lại được; bàn gấp không khóa được chân; đèn không sáng.</p>
                    <p style={{ margin: "8px 0 0", fontSize: "14px", color: "#2D354C" }}><strong>Không áp dụng:</strong> lỗi đã ghi trên tem hoặc có trong ảnh, hư hỏng sau khi giao, hao mòn bình thường, đổi ý.</p>
                    <p style={{ margin: "8px 0 0", fontSize: "14px", color: "#2D354C" }}>Nếu được chấp nhận, ReFit lấy lại món miễn phí; bạn chọn hoàn tiền 100% hoặc đổi sang món khác.</p>
                  </details>
                  <Link className="btn btn-text" to="/about#doi-tra" style={{ paddingLeft: "0", marginTop: "4px" }}>Đọc chính sách đổi trả</Link>
                </Panel>
              )}
              <div style={{ padding: "4px 4px 0", fontSize: "15px", color: "#2D354C" }}>
                <strong style={{ display: "block", color: "#0E1635" }}>Cần hỗ trợ?</strong>
                Gọi hoặc Zalo <a className="num" href={HOTLINE_TEL} style={{ fontWeight: "700", color: "#1E3AC8", whiteSpace: "nowrap" }}>{HOTLINE}</a>, {HOURS}.
              </div>
            </aside>
          </div>
        </div>
      </main>
    </StoreLayout>
  );
}
