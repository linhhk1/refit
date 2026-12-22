// Tab "Đơn hàng": search and status chips, then order cards grouped by what happens next: orders that
// move forward (Vận hành confirms, Giao vận dispatches and delivers), orders inside the 7-day return
// window, and closed orders in a fold. The buttons follow each order's `actions` from the backend.
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api, imageUrl } from "../../api/client";
import { StatusPill } from "../../components/StatusPill";
import { useToast } from "../../components/Toast";
import { date, dayMonth, phone, vnd } from "../../lib/format";
import { BULKY_SURCHARGE } from "../../lib/size";
import { useAdminOrders, useCouriers, useFail, useParam, useRefreshAdmin, withDistrict, type S } from "./shared";
import { Chips, CourierSelect, Empty, Fold, I, Pic, SearchBox, stepsAt, Timeline } from "./ui";

type Order = S["OrderOut"];
type Stage = S["OrderStatus"] | "completed";

const LABEL: Record<Stage, string> = { pending: "Chờ xác nhận", picking: "Đang lấy hàng từ người bán", delivering: "Đang giao", delivered: "Đã giao", completed: "Hoàn tất (sau 7 ngày)", cancelled: "Đã hủy" };
const STEPS = ["Chờ xác nhận", "Đang lấy hàng", "Đang giao", "Đã giao", "Hoàn tất"];
const STEP_AT: Record<Exclude<Stage, "cancelled">, number> = { pending: 0, picking: 1, delivering: 2, delivered: 3, completed: 4 };
/** The one forward move per stage, and its button. */
const NEXT: Partial<Record<Stage, { action: S["OrderAction"]; label: string; to: Stage }>> = {
  pending: { action: "confirm", label: "Xác nhận đơn", to: "picking" },
  picking: { action: "dispatch", label: "Đang giao cho người mua", to: "delivering" },
  delivering: { action: "deliver", label: "Xác nhận đã giao", to: "delivered" },
};
const FILTERS: readonly ("all" | Stage)[] = ["all", "pending", "picking", "delivering", "delivered", "completed", "cancelled"];
const GROUPS: readonly { key: string; title: string; stages: readonly Stage[]; fold?: true }[] = [
  { key: "act", title: "Cần chuyển bước", stages: ["pending", "picking", "delivering"] },
  { key: "win", title: "Đang trong hạn đổi trả 7 ngày", stages: ["delivered"] },
  { key: "closed", title: "Đã đóng", stages: ["completed", "cancelled"], fold: true },
];
const RETURN_DAYS = 7;
const TRUCK = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></svg>;

const stageOf = (o: Order): Stage => (o.completed ? "completed" : o.status);
const FREE_WHY: Record<S["FreeReason"], string> = { combo: "Miễn phí vì đơn có combo", threshold: "Miễn phí vì tạm tính đạt mốc" };

function TripHead({ t, free }: { t: S["TripOut"]; free: boolean }) {
  const surcharge = BULKY_SURCHARGE * t.bulky_count;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2px", padding: "8px 10px", borderRadius: "10px", background: "#F2F4F3", fontSize: "13px" }}>
      <span style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}><strong style={{ display: "inline-flex", gap: "6px", alignItems: "center", minWidth: "0" }}>{TRUCK}Chuyến từ {t.seller_district_name} ({t.km} km)</strong><strong className="num" style={{ fontSize: "14px", whiteSpace: "nowrap" }}>{vnd(t.fee)}</strong></span>
      {t.bulky_count > 0 && <span style={{ display: "flex", justifyContent: "space-between", gap: "12px", color: "#4F5973" }}><span>Gồm phụ phí cồng kềnh ({t.bulky_count} món)</span><span className="num" style={{ whiteSpace: "nowrap" }}>{vnd(surcharge)}</span></span>}
      <span style={{ color: free ? "#006B46" : "#4F5973", fontWeight: "700" }}>{free ? "ReFit trả (miễn phí giao)" : "Người mua trả phí giao"}</span>
    </div>
  );
}

function Lines({ lines }: { lines: S["OrderLineOut"][] }) {
  return (
    <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "8px" }}>
      {lines.map((l) => (
        <li key={l.listing.code} style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <Pic className="thumb" src={imageUrl(l.listing.image_id)} alt={`${l.listing.title} ${l.listing.code}`} />
          <span style={{ flex: "1", minWidth: "0", fontSize: "14px" }}><strong style={{ display: "block", lineHeight: "1.3" }}>{l.listing.title}</strong><span className="num" style={{ fontSize: "12px", color: "#4F5973" }}>{l.listing.code}{l.combo_code ? ` · ${l.combo_code}` : ""}</span></span>
          <span className="num" style={{ fontWeight: "700", whiteSpace: "nowrap" }}>{vnd(l.listed_price)}</span>
        </li>
      ))}
    </ul>
  );
}

export default function OrdersTab() {
  const { data, isError, refetch } = useAdminOrders();
  const [q, setQ] = useParam("q", "");
  const [rawFilter, setFilter] = useParam("f", "all");
  const filter = (FILTERS as readonly string[]).includes(rawFilter) ? (rawFilter as (typeof FILTERS)[number]) : "all";
  const [closedOpen, setClosedOpen] = useState(false);

  const all = data?.orders ?? [];
  const needle = q.trim().toLowerCase().replace(/^#/, "");
  const shown = all.filter((o) => (filter === "all" || stageOf(o) === filter) && (!needle || `${o.code} ${o.name} ${o.lines.map((l) => `${l.listing.code} ${l.listing.title}`).join(" ")}`.toLowerCase().includes(needle)));

  return (
    <section aria-labelledby="ord-h" style={{ marginTop: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
      <div><h2 id="ord-h" className="sec-h">Quản lý đơn hàng và giao vận</h2><p className="sec-p">Tiền thanh toán do ReFit giữ lại đến khi hết hạn 7 ngày đổi trả kể từ ngày giao, sau đó mới chuyển cho người bán trong 24 giờ.</p></div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 16px", alignItems: "center" }}>
        <SearchBox label="Tìm đơn hàng" value={q} onChange={setQ} placeholder="Tìm mã đơn, người mua, mã món" style={{ flex: "1 1 260px", maxWidth: "380px" }} />
        <Chips label="Trạng thái đơn" value={filter} onPick={setFilter} options={FILTERS.map((k) => ({ key: k, label: k === "all" ? "Tất cả" : LABEL[k], n: k === "all" ? all.length : all.filter((o) => stageOf(o) === k).length }))} />
      </div>
      {isError && <p role="alert" style={{ margin: "0" }}>Không tải được đơn hàng. <button type="button" className="btn btn-text btn-sm" onClick={() => refetch()}>Thử lại</button></p>}
      {!data && !isError && <p role="status" style={{ margin: "0", color: "#4F5973" }}>Đang tải đơn hàng…</p>}

      {GROUPS.map((g) => {
        const list = shown.filter((o) => g.stages.includes(stageOf(o)));
        if (list.length === 0) return null;
        const open = !g.fold || closedOpen || filter === "completed" || filter === "cancelled";
        return (
          <div key={g.key} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {g.fold ? <Fold title={g.title} n={list.length} open={open} onToggle={() => setClosedOpen((v) => !v)} /> : <h3 className="a-h3">{g.title} <span className="num a-count">{list.length}</span></h3>}
            {open && list.map((o) => <OrderCard key={o.code} o={o} />)}
          </div>
        );
      })}
      {data && shown.length === 0 && <Empty icon={I.emptyBox} title="Không có đơn hàng nào khớp bộ lọc" hint="Thử đổi trạng thái đơn hoặc xóa từ khóa tìm kiếm." resetLabel="Xóa lọc" reset={() => { setQ(""); setFilter("all"); }} />}
    </section>
  );
}

function OrderCard({ o }: { o: Order }) {
  const toast = useToast();
  const fail = useFail();
  const refresh = useRefreshAdmin();
  const [cancelAsk, setCancelAsk] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelTried, setCancelTried] = useState(false);
  const cancelErr = cancelTried && !cancelReason.trim();
  const couriers = useCouriers().data ?? [];
  const assignedId = String(o.courier_id ?? "");
  const [pickedCourier, setPickedCourier] = useState<string | null>(null);
  const courierSel = pickedCourier ?? assignedId;
  const [courierTried, setCourierTried] = useState(false);
  const stage = stageOf(o);
  const next = NEXT[stage];
  const canNext = next && o.actions.includes(next.action);
  const canCancel = o.actions.includes("cancel");
  // Pending: the courier rides along with "Xác nhận đơn". Picking or delivering: a change is saved at once.
  const confirming = canNext && next?.action === "confirm";
  const reassign = !confirming && o.actions.includes("assign") && (stage === "picking" || stage === "delivering");
  const courierErr = confirming && courierTried && !courierSel;
  const advance = () => {
    if (!next) return;
    if (!confirming) return patch.mutate({ action: next.action });
    if (!courierSel) return setCourierTried(true);
    patch.mutate({ action: "confirm", courier_id: Number(courierSel) });
  };

  const cancel = () => {
    setCancelTried(true);
    if (cancelReason.trim()) patch.mutate({ action: "cancel", cancel_reason: cancelReason.trim() });
  };

  const patch = useMutation({
    mutationFn: (body: S["OrderPatch"]) => api.patch<Order>(`/admin/orders/${o.code}`, body),
    onSuccess: (updated, body) => {
      toast(updated.status === "cancelled" ? `Đã hủy đơn ${o.code}.` : !body.action ? `${o.code}: đã phân công Giao vận ${updated.courier_name ?? ""}.` : `${o.code}: ${LABEL[stageOf(updated)]}. Đã cập nhật trạng thái đơn hàng.`);
      refresh();
    },
    onError: (error, body) => {
      fail(error);
      if (!body.action) setPickedCourier(null);
    },
  });

  const paidByRefit = o.free_reason !== null;
  const pickups = o.pickups ?? [];
  const districts = [...new Set(pickups.map((p) => p.district_name))];
  const sellers = new Set(pickups.map((p) => p.seller_name)).size;
  const picked = stage !== "pending" && stage !== "picking" && stage !== "cancelled";
  const refunded = o.lines.find((l) => l.return_status === "refunded");
  const openReturn = o.lines.find((l) => l.return_code && (l.return_status === "new" || l.return_status === "accepted"));
  const basePay = o.payment === "qr" ? (o.paid_at ? (o.completed ? "QR · đã nhận tiền" : "QR · đã nhận tiền (đang giữ)") : "QR · chờ thanh toán") : picked ? "COD · đã thu khi giao" : "COD · thu khi giao";
  const payLabel = refunded ? `${o.payment.toUpperCase()} · đã hoàn tiền theo ${refunded.return_code}` : basePay;
  const windowOpen = o.status === "delivered" && o.return_open && o.return_days_left !== null;
  const retText = windowOpen
    ? `Còn ${o.return_days_left} ngày · đến ${o.return_until ? dayMonth(o.return_until) : ""}${openReturn ? ` (có ${openReturn.return_code})` : ""}`
    : o.completed ? `Đã đóng · đổi trả ${o.return_until ? dayMonth(o.return_until) : ""}` : o.status === "cancelled" ? "Không áp dụng" : "Mở sau khi giao thành công";
  const underReview = o.lines.filter((l) => l.return_status === "new");
  const heldNote = [
    ...underReview.map((l) => `Tạm giữ phần tiền của ${l.listing.code} do đang xem xét ${l.return_code}`),
    ...o.lines.flatMap((l) => (l.payout_on && l.return_status !== "new" ? [`${l.listing.code} dự kiến chi trả ${dayMonth(l.payout_on)}`] : [])),
  ].join("; ");
  const notes = underReview.length ? [`${heldNote}.`] : [];
  notes.push(...o.lines.flatMap((l) => {
    if (l.return_status === "accepted") return [`${l.return_code} đã chấp nhận, chờ Giao vận thu hồi ${l.listing.code}.`];
    if (l.return_status === "refunded") return [`Đã hoàn tiền ${l.listing.code} theo ${l.return_code}.`];
    return [];
  }));

  return (
    <article className="card card-pad" style={{ padding: "20px", display: "flex", flexWrap: "wrap", gap: "20px 28px" }} aria-label={`Đơn ${o.code}`}>
      <div style={{ flex: "1 1 300px", minWidth: "0", display: "flex", flexDirection: "column", gap: "12px" }}>
        <div style={{ display: "flex", gap: "10px", alignItems: "baseline", flexWrap: "wrap" }}><strong className="num" style={{ fontSize: "20px" }}>{o.code}</strong><span style={{ fontSize: "13px", color: "#4F5973" }}>{o.delivered_on ? `Đặt ${dayMonth(o.created_at)} · Giao ${date(o.delivered_on)}` : `Đặt ${date(o.created_at)}`}</span></div>
        <div style={{ fontSize: "14px" }}><strong style={{ display: "block" }}>{o.name}</strong><a className="num" href={`tel:${o.phone}`} style={{ color: "#1E3AC8", textDecoration: "none", fontWeight: "500", display: "inline-flex", minHeight: "28px", alignItems: "center" }}>{phone(o.phone)}</a><span style={{ display: "block", color: "#4F5973" }}>{withDistrict(o.address, o.district_name)}</span></div>
        {o.trips.length > 0 ? (
          <ol aria-label={`Chuyến Be của đơn ${o.code}`} style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "12px" }}>
            {o.trips.map((t, i) => (
              <li key={i} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <TripHead t={t} free={paidByRefit} />
                <Lines lines={o.lines.filter((l) => l.trip === i)} />
              </li>
            ))}
          </ol>
        ) : <Lines lines={o.lines} />}
      </div>

      <div style={{ flex: "1.4 1 360px", minWidth: "0", display: "flex", flexDirection: "column", gap: "16px" }}>
        {stage === "cancelled" ? (
          <div style={{ display: "flex", gap: "10px", alignItems: "center", background: "#F2F4F3", borderRadius: "12px", padding: "12px 14px", fontSize: "14px" }}>{I.cross}<span><strong>Đã hủy{o.cancelled_at ? ` ${dayMonth(o.cancelled_at)}` : ""}.</strong>{o.cancel_reason ? ` Lý do: ${o.cancel_reason}${/[.!?]$/.test(o.cancel_reason) ? "" : "."}` : ""} Các món chưa giao đã mở lại Đang bán.</span></div>
        ) : (
          <Timeline label={`Tiến trình đơn ${o.code}`} steps={stepsAt(STEPS, STEP_AT[stage], stage === "completed")} />
        )}
        {pickups.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <span style={{ fontSize: "12px", fontWeight: "700", color: "#4F5973" }}>Điểm lấy hàng → người mua</span>
            <div className="route">{districts.map((d) => <span key={d} className="stop">{I.pin}{d}</span>)}<span className="dash" aria-hidden="true"></span><span className="stop dest">{I.pin}{o.district_name}</span></div>
            <span style={{ fontSize: "13px", color: "#2D354C" }}>{picked ? `Đã lấy tại ${districts.join(", ")}` : `Lấy từ ${sellers} người bán`}</span>
          </div>
        )}
        <div style={{ display: "flex", gap: "8px 20px", flexWrap: "wrap", fontSize: "14px" }}>
          <span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>{I.clock}<strong className="num">{o.delivered_on ? `Đã giao ${dayMonth(o.delivered_on)}` : `Dự kiến ${dayMonth(o.delivery_date)}`} · {o.slot_hours}</strong></span>
          {o.courier_name && <span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>{TRUCK}Giao vận: {o.courier_name}</span>}
        </div>
      </div>

      <div style={{ flex: "1 1 260px", minWidth: "0", display: "flex", flexDirection: "column", gap: "12px" }}>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          <StatusPill tone={o.payment === "qr" ? "st-done" : "st-prep"}>{payLabel}</StatusPill>
          <StatusPill tone={paidByRefit ? "st-done" : "st-prep"}>{paidByRefit ? "ReFit trả (miễn phí giao)" : "Người mua trả phí giao"}</StatusPill>
        </div>
        <dl className="o-sum">
          <div><dt>Tạm tính</dt><dd className="num">{vnd(o.subtotal)}</dd></div>
          <div><dt>Phí giao ({o.trips.length} chuyến)<small>{paidByRefit ? FREE_WHY[o.free_reason ?? "combo"] : "Người mua trả"}</small></dt><dd className="num">{paidByRefit ? "0 ₫" : vnd(o.delivery_fee)}</dd></div>
          <div><dt>Chi phí chuyến Be<small>{paidByRefit ? "ReFit trả từ hoa hồng" : "Thu từ người mua"}</small></dt><dd className="num">{vnd(o.delivery_cost)}</dd></div>
          <div className="o-total"><dt>Tổng cộng</dt><dd className="num">{vnd(o.total)}</dd></div>
        </dl>
        <div style={{ background: "#F2F4F3", borderRadius: "12px", padding: "10px 12px", display: "flex", flexDirection: "column", gap: "6px" }}>
          <span style={{ fontSize: "12px", fontWeight: "700", color: "#4F5973" }}>Hạn đổi trả 7 ngày</span>
          <strong style={{ fontSize: "14px", color: windowOpen ? "#1E3AC8" : "#2D354C" }}>{retText}</strong>
          {windowOpen && <div className="pbar" role="img" aria-label={retText}><span style={{ width: `${((RETURN_DAYS - (o.return_days_left ?? 0)) / RETURN_DAYS) * 100}%`, background: "#1E3AC8" }}></span></div>}
          {notes.map((n) => <span key={n} style={{ fontSize: "12px", color: "#2D354C" }}>{n}</span>)}
        </div>
        {(confirming || reassign) && (
          <div>
            <CourierSelect id={`cr-${o.code}`} label="Phân công Giao vận" couriers={couriers} value={courierSel} invalid={courierErr} disabled={patch.isPending}
              onChange={(v) => {
                setPickedCourier(v);
                if (reassign && v && v !== assignedId) patch.mutate({ courier_id: Number(v) });
              }} />
            {courierErr && <div className="err">Chọn nhân viên Giao vận trước khi chuyển sang Đang lấy hàng.</div>}
          </div>
        )}
        {canNext && next && <button type="button" className="btn btn-ink" disabled={patch.isPending} onClick={advance}>{next.label}</button>}
        {canCancel && (cancelAsk ? (
          <div role="group" aria-label="Xác nhận hủy đơn hàng" style={{ border: "1.5px solid #B91C2E", borderRadius: "12px", padding: "12px", display: "flex", flexDirection: "column", gap: "8px" }}>
            <strong style={{ fontSize: "14px" }}>Xác nhận hủy đơn hàng</strong>
            <span style={{ fontSize: "13px", color: "#2D354C" }}>Hủy đơn sẽ mở lại trạng thái Đang bán cho các món chưa giao. Nhập lý do hủy để lưu lịch sử.</span>
            <label className="sr" htmlFor={`cn-${o.code}`}>Lý do hủy đơn</label>
            <input id={`cn-${o.code}`} className="field" value={cancelReason} maxLength={300} onChange={(ev) => setCancelReason(ev.target.value)} placeholder="Lý do hủy đơn" aria-invalid={cancelErr} />
            {cancelErr && <div className="err" role="alert" style={{ margin: "0" }}>Nhập lý do hủy trước khi xác nhận.</div>}
            <div style={{ display: "flex", gap: "8px" }}>
              <button type="button" className="btn btn-sm a-del" disabled={patch.isPending} onClick={cancel}>Xác nhận hủy</button>
              <button type="button" className="btn btn-text btn-sm" onClick={() => setCancelAsk(false)}>Quay lại</button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-text btn-sm" onClick={() => setCancelAsk(true)} style={{ alignSelf: "flex-start", color: "#B91C2E" }}>Hủy đơn</button>
        ))}
      </div>
    </article>
  );
}
