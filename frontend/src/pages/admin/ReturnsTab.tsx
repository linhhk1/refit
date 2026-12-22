// Tab "Đổi trả 7 ngày": open hidden-defect returns first, each with the buyer's photo beside ReFit's
// inspection photo, the day inside the 7-day window and a decision form (Vận hành). An accepted return
// waits for Giao vận to collect the item and complete the refund. Handled requests sit in a fold.
import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { api, imageUrl } from "../../api/client";
import { StatusPill } from "../../components/StatusPill";
import { useToast } from "../../components/Toast";
import { date, dayMonth, isoDate, phone, vnd } from "../../lib/format";
import { issueText, RETURN_REJECT_REASON, RETURN_STATUS, returnView } from "../../lib/status";
import { longDate, SLOTS, useAdminReturns, useCouriers, useFail, useParam, useRefreshAdmin, useSummary, type S } from "./shared";
import { Chips, CourierSelect, Empty, Fold, I, Pic, Tag, Timeline, type StepState, type Tone } from "./ui";

type Return = S["ReturnOut"];
type Decision = S["Resolution"] | "reject";

/** The design's tag colour per status; the words come from returnView. */
const TONE: Record<S["ReturnStatus"], Tone> = { new: "ink", accepted: "blue", refunded: "green", rejected: "grey" };
const label = (r: Return) => returnView(r.status, r.resolution).label;
const FILTERS: readonly ("all" | S["ReturnStatus"])[] = ["all", "new", "accepted", "refunded", "rejected"];
const PREFERRED: Record<S["Resolution"], string> = { refund: "Hoàn tiền", swap: "Đổi món" };
const DECISIONS: readonly { key: Decision; label: string }[] = [
  { key: "refund", label: "Chấp nhận · Hoàn tiền 100% (kèm phần phí giao)" },
  { key: "swap", label: "Chấp nhận · Đổi sang món khác (bù trừ chênh lệch)" },
  { key: "reject", label: "Từ chối yêu cầu" },
];
const RETURN_DAYS = 7;
/** How many days ahead, from tomorrow, a pickup can be booked. */
const PICKUP_DAYS = 5;
const OPEN: readonly S["ReturnStatus"][] = ["new", "accepted"];

/** "Ngăn kéo kẹt ray, không kéo ra được." → the buyer's words without the closing full stop. */
const headline = (r: Return) => (r.description.trim().replace(/\.$/, "") || issueText(r.issues));
const dayText = (r: Return) => (r.window_day === null ? "" : `Gửi ngày ${r.window_day}/${RETURN_DAYS}${r.status === "new" ? ` · còn ${RETURN_DAYS - r.window_day} ngày` : ""}`);
/** "Thứ Hai 14/12 · 8:00–11:00" */
const pickupText = (day: string, hours: string) => `${longDate(day).split(",")[0]} ${dayMonth(day)} · ${hours}`;
function pickupOptions(today: string) {
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  return Array.from({ length: PICKUP_DAYS }, (_, i) => isoDate(new Date(y, m - 1, d + 1 + i))).flatMap((day) => SLOTS.map((s) => ({ day, slot: s.key, label: pickupText(day, s.label) })));
}
const outcome = (r: Return) =>
  r.status === "rejected" && r.reject_reason ? `Từ chối · ${RETURN_REJECT_REASON[r.reject_reason]}`
  : r.status === "refunded" ? (r.resolution === "swap" ? "Chấp nhận · đã đổi món · đã trả món về người bán" : `Chấp nhận · đã hoàn ${vnd(r.refund_amount ?? r.listed_price)} · đã trả món về người bán`)
  : r.resolution === "swap" ? "Chấp nhận · Đổi sang món khác · chờ thu hồi" : "Chấp nhận · Hoàn tiền 100% · chờ thu hồi";

export default function ReturnsTab() {
  const { data, isError, refetch } = useAdminReturns();
  const [rawFilter, setFilter] = useParam("f", "all");
  const filter = (FILTERS as readonly string[]).includes(rawFilter) ? (rawFilter as (typeof FILTERS)[number]) : "all";
  const [archOpen, setArchOpen] = useState(false);

  const all = data?.returns ?? [];
  const shown = all.filter((r) => filter === "all" || r.status === filter);
  const open = shown.filter((r) => OPEN.includes(r.status));
  const arch = shown.filter((r) => !OPEN.includes(r.status));
  const archShown = archOpen || filter === "refunded" || filter === "rejected";

  return (
    <section aria-labelledby="rt-h" style={{ marginTop: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
      <div><h2 id="rt-h" className="sec-h">Xử lý yêu cầu Đổi trả 7 ngày với lỗi ẩn</h2><p className="sec-p">Chỉ áp dụng với lỗi kết cấu hoặc chức năng có sẵn trước khi giao, chưa ghi trên Tem kiểm định QR và không thấy trong ảnh gốc. Phản hồi trong 48 giờ. Nếu chấp nhận, Giao vận thu hồi miễn phí, hoàn 100% hoặc đổi món, trả đồ về người bán và không thanh toán món đó.</p></div>
      <Chips label="Trạng thái yêu cầu" value={filter} onPick={setFilter} options={FILTERS.map((k) => ({ key: k, label: k === "all" ? "Tất cả yêu cầu" : RETURN_STATUS[k].label, n: k === "all" ? all.length : all.filter((r) => r.status === k).length }))} />
      {isError && <p role="alert" style={{ margin: "0" }}>Không tải được yêu cầu đổi trả. <button type="button" className="btn btn-text btn-sm" onClick={() => refetch()}>Thử lại</button></p>}
      {!data && !isError && <p role="status" style={{ margin: "0", color: "#4F5973" }}>Đang tải yêu cầu đổi trả…</p>}

      {open.map((r) => <ReturnCard key={r.code} r={r} />)}
      {arch.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <Fold title="Đã xử lý" n={arch.length} open={archShown} onToggle={() => setArchOpen((v) => !v)} />
          {archShown && (
            <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "8px" }}>
              {arch.map((r) => (
                <li key={r.code} className="card" style={{ padding: "14px 16px", display: "flex", flexWrap: "wrap", gap: "10px 16px", alignItems: "center" }}>
                  <Pic className="thumb-sq" src={imageUrl(r.photo_ids[0])} alt={`Ảnh người mua gửi cho ${r.code}: ${headline(r)}`}>{r.video_id && <video src={imageUrl(r.video_id)} preload="metadata" muted playsInline aria-label={`Video người mua gửi cho ${r.code}`} />}</Pic>
                  <div style={{ flex: "1 1 280px", minWidth: "0", fontSize: "14px" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", alignItems: "baseline" }}><strong className="num" style={{ fontSize: "16px" }}>{r.code}</strong><span className="num" style={{ color: "#4F5973" }}>Gửi {date(r.created_at)}{r.decided_at ? ` · Đã xử lý ${dayMonth(r.decided_at)}` : ""}</span></div>
                    <p style={{ margin: "2px 0 0" }}><strong>{headline(r)}</strong> · <span className="num">{r.listing.code}</span> · <span className="num">Đơn {r.order_code}</span> · {dayText(r)}</p>
                    <p style={{ margin: "2px 0 0", color: "#2D354C" }}>{outcome(r)}</p>
                    {r.note && <p style={{ margin: "2px 0 0", color: "#2D354C", overflowWrap: "anywhere" }}>Ghi chú gửi người mua: {r.note}</p>}
                  </div>
                  <Tag tone={TONE[r.status]}>{label(r)}</Tag>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {data && shown.length === 0 && <Empty icon={I.emptyShield} title="Không có yêu cầu đổi trả nào cần xử lý" hint="Các yêu cầu mới gửi từ Tem kiểm định QR hoặc tài khoản người mua sẽ hiện tại đây." resetLabel="Xem tất cả yêu cầu" reset={() => setFilter("all")} />}
    </section>
  );
}

function ReturnCard({ r }: { r: Return }) {
  const toast = useToast();
  const fail = useFail();
  const refresh = useRefreshAdmin();
  const [check, setCheck] = useState<"" | "no" | "yes">("");
  // Start from what the buyer asked for; staff can still pick the other resolution or refuse.
  const [decision, setDecision] = useState<Decision | "">(r.actions.includes("accept") ? r.preferred : "");
  const [courier, setCourier] = useState("");
  const couriers = useCouriers().data ?? [];
  const today = useSummary().data?.today;
  const pickups = today ? pickupOptions(today) : [];
  const [pickup, setPickup] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState<S["RejectReason"] | "">("");
  const [tried, setTried] = useState(false);
  const deciding = r.actions.includes("accept") || r.actions.includes("reject");

  const patch = useMutation({
    mutationFn: ({ body }: { body: S["ReturnPatch"]; done: string }) => api.patch<Return>(`/admin/returns/${r.code}`, body),
    onSuccess: (_, { done }) => {
      toast(done);
      refresh();
    },
    onError: fail,
  });

  const accepting = decision === "refund" || decision === "swap";
  const errs = { check: !check, dec: !decision, courier: accepting && (!courier || !pickup), reason: decision === "reject" && (!reason || !note.trim()) };
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    setTried(true);
    if (errs.check || errs.dec || errs.courier || errs.reason) return;
    if (decision === "reject" && reason) patch.mutate({ body: { action: "reject", reject_reason: reason, note: note.trim() }, done: "Đã lưu quyết định từ chối và gửi thông báo cho người mua." });
    const at = pickups.find((p) => p.label === pickup);
    if (accepting && at) patch.mutate({ body: { action: "accept", resolution: decision, courier_id: Number(courier), pickup_date: at.day, pickup_slot: at.slot, note: note.trim() }, done: "Đã chấp nhận yêu cầu đổi trả, tạo lịch thu hồi cho Giao vận và hủy khoản chi trả cho người bán." });
  };
  const pickCheck = (k: "no" | "yes") => {
    setCheck(k);
    if (k === "yes") {
      if (decision !== "reject") setDecision("");
      setReason("on_tem");
    }
  };

  const days = r.window_day ?? 0;
  const refund = r.refund_amount ?? r.listed_price;
  const after: { label: string; state: StepState }[] = r.status === "refunded"
    ? [{ label: "Thu hồi miễn phí", state: "done" }, { label: "Trả món về người bán", state: "done" }, { label: r.resolution === "swap" ? "Đã đổi món" : `Đã hoàn ${vnd(refund)}`, state: "done" }]
    : [{ label: ["Thu hồi", r.pickup_date && r.pickup_hours && pickupText(r.pickup_date, r.pickup_hours), r.courier_name].filter(Boolean).join(" · "), state: "now" }, { label: "Trả món về người bán", state: "todo" }, { label: r.resolution === "swap" ? "Đổi món, bù trừ chênh lệch" : r.refund_amount !== null ? `Hoàn ${vnd(refund)}` : `Hoàn ${vnd(refund)} và phần phí giao`, state: "todo" }];

  return (
    <article className="card card-pad" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }} aria-label={`Yêu cầu ${r.code}`}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "8px 16px", flexWrap: "wrap", alignItems: "flex-start" }}>
        <div>
          <div style={{ display: "flex", gap: "10px", alignItems: "baseline", flexWrap: "wrap" }}><strong className="num" style={{ fontSize: "20px" }}>{r.code}</strong><span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>Gửi {date(r.created_at)}{r.decided_at ? ` · Đã quyết định ${dayMonth(r.decided_at)}` : ""}</span></div>
          <strong style={{ display: "block", fontSize: "16px", marginTop: "2px" }}>{headline(r)}</strong>
          <span style={{ fontSize: "13px", color: "#4F5973" }}>Loại lỗi: {issueText(r.issues)}</span>
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          {r.status === "new" && <span style={{ display: "inline-flex", gap: "4px", alignItems: "center", fontSize: "13px", fontWeight: "700", color: "#B91C2E" }}>{I.clockSm}Hạn phản hồi {dayMonth(r.answer_by)}</span>}
          <Tag tone={TONE[r.status]}>{label(r)}</Tag>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px" }}>
        <div style={{ flex: "1 1 420px", maxWidth: "560px", minWidth: "0", display: "flex", flexDirection: "column", gap: "12px" }}>
          <div className="ev" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "10px" }}>
            <figure style={{ margin: "0", display: "flex", flexDirection: "column", gap: "6px" }}>
              <Pic src={imageUrl(r.photo_ids[0])} alt={`Ảnh người mua gửi cho ${r.code}: ${headline(r)}`} style={{ aspectRatio: "1 / 1", borderRadius: "12px" }}>{r.video_id && <video src={imageUrl(r.video_id)} controls preload="metadata" playsInline aria-label={`Video người mua gửi cho ${r.code}: ${headline(r)}`} />}<StatusPill tone="st-prep" style={{ position: "absolute", left: "8px", top: "8px", background: "#FFFFFF" }}>Người mua gửi</StatusPill></Pic>
              <figcaption style={{ fontSize: "12px", color: "#4F5973" }}>{r.video_id ? "1 video" : `${r.photo_ids.length} ảnh`} người mua gửi kèm</figcaption>
            </figure>
            <figure style={{ margin: "0", display: "flex", flexDirection: "column", gap: "6px" }}>
              <Pic src={imageUrl(r.listing.image_id)} alt={`Ảnh ReFit chụp ${r.listing.code} lúc kiểm định`} style={{ aspectRatio: "1 / 1", borderRadius: "12px" }}><StatusPill tone="st-done" style={{ position: "absolute", left: "8px", top: "8px" }}>Ảnh ReFit lúc kiểm định</StatusPill></Pic>
              <figcaption style={{ fontSize: "12px", color: "#4F5973" }}>Lỗi đã ghi nhận trên tem gốc: <strong style={{ color: "#006B46" }}>{r.listing.defects.length ? r.listing.defects.join("; ") : "Không có lỗi nào được ghi nhận"}</strong></figcaption>
            </figure>
          </div>
        </div>
        <div style={{ flex: "1 1 300px", minWidth: "0", display: "flex", flexDirection: "column", gap: "12px", fontSize: "14px" }}>
          <dl style={{ margin: "0", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "10px" }}>
            <div><dt style={{ fontSize: "12px", fontWeight: "700", color: "#4F5973" }}>Món</dt><dd style={{ margin: "0" }}><strong className="num">{r.listing.code} · {r.listing.title}</strong> · <span className="num">{vnd(r.listed_price)}</span></dd></div>
            <div><dt style={{ fontSize: "12px", fontWeight: "700", color: "#4F5973" }}>Đơn hàng</dt><dd className="num" style={{ margin: "0" }}>Đơn {r.order_code}{r.delivered_on ? ` · Giao ${dayMonth(r.delivered_on)}` : ""}</dd></div>
            <div><dt style={{ fontSize: "12px", fontWeight: "700", color: "#4F5973" }}>Người mua muốn</dt><dd style={{ margin: "0", fontWeight: "700" }}>{PREFERRED[r.preferred]}</dd></div>
            {r.courier_name && <div><dt style={{ fontSize: "12px", fontWeight: "700", color: "#4F5973" }}>Giao vận thu hồi</dt><dd style={{ margin: "0" }}>{r.courier_name}</dd></div>}
            <div><dt style={{ fontSize: "12px", fontWeight: "700", color: "#4F5973" }}>Người mua</dt><dd style={{ margin: "0" }}>{[r.buyer_name, r.phone && phone(r.phone), r.buyer_district_name].filter(Boolean).join(" · ")}</dd></div>
          </dl>
          {r.window_day !== null && (
            <div style={{ background: "#F2F4F3", borderRadius: "12px", padding: "10px 12px", display: "flex", flexDirection: "column", gap: "6px" }}>
              <span style={{ display: "flex", justifyContent: "space-between", gap: "8px", fontSize: "12px", fontWeight: "700", color: "#4F5973" }}><span>Ngày gửi trong hạn 7 ngày</span><span className="num">{dayText(r)}</span></span>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: "3px" }} role="img" aria-label={dayText(r)}>
                {Array.from({ length: RETURN_DAYS }, (_, i) => <span key={i} style={{ height: "10px", borderRadius: "3px", background: i + 1 < days ? "#C3CEDF" : i + 1 === days ? "#1E3AC8" : "#FFFFFF" }}></span>)}
              </div>
            </div>
          )}
          <Link className="btn btn-text btn-sm" to={`/tem/${r.listing.code}`} style={{ alignSelf: "flex-start", padding: "0" }}>Đối chiếu Tem kiểm định QR và ảnh gốc</Link>
        </div>
      </div>

      {r.status === "new" && deciding && (
        <form className="panel" onSubmit={submit} noValidate style={{ padding: "18px", display: "flex", flexDirection: "column", gap: "16px" }} aria-label={`Quyết định cho ${r.code}`}>
          <fieldset style={{ border: "0", margin: "0", padding: "0", minWidth: "0" }}>
            <legend className="label">1. Đối chiếu: Lỗi người mua báo có trên tem hoặc trong ảnh gốc không?</legend>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "8px" }}>
              {([["no", "Không có trên tem và ảnh — đủ điều kiện lỗi ẩn"], ["yes", "Có trên tem hoặc trong ảnh — không đủ điều kiện"]] as const).map(([k, text]) => (
                <label key={k} className="opt" data-on={check === k}><input type="radio" name={`ck-${r.code}`} checked={check === k} onChange={() => pickCheck(k)} /><span>{text}</span></label>
              ))}
            </div>
            {tried && errs.check && <div className="err">Chọn kết quả đối chiếu tem và ảnh gốc trước khi quyết định.</div>}
          </fieldset>
          <fieldset style={{ border: "0", margin: "0", padding: "0", minWidth: "0" }}>
            <legend className="label">2. Quyết định xử lý</legend>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "8px" }}>
              {DECISIONS.map((d) => {
                const off = d.key !== "reject" && (check === "yes" || !r.actions.includes("accept"));
                return <label key={d.key} className="opt" data-on={decision === d.key} data-off={off}><input type="radio" name={`dc-${r.code}`} checked={decision === d.key} disabled={off} onChange={() => setDecision(d.key)} /><span>{d.label}</span></label>;
              })}
            </div>
            {tried && !errs.check && errs.dec && <div className="err">Chọn quyết định xử lý.</div>}
          </fieldset>
          {accepting && (
            <>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
                <div style={{ flex: "1 1 220px" }}><CourierSelect id={`rc-${r.code}`} label="Phân công Giao vận thu hồi miễn phí" couriers={couriers} value={courier} onChange={setCourier} invalid={tried && !courier} /></div>
                <div style={{ flex: "1 1 220px" }}>
                  <label className="label" htmlFor={`rp-${r.code}`}>Ngày và khung giờ thu hồi</label>
                  <select id={`rp-${r.code}`} className="field" value={pickup} onChange={(ev) => setPickup(ev.target.value)} aria-invalid={tried && !pickup}>
                    <option value="">Chọn khung giờ</option>
                    {pickups.map((p) => <option key={p.label}>{p.label}</option>)}
                  </select>
                </div>
              </div>
              <p style={{ margin: "0", fontSize: "13px", color: "#2D354C" }}>Khi chấp nhận đổi trả, hệ thống tự động hủy khoản chi trả món này cho người bán và tạo lệnh trả món về người bán.</p>
              {tried && errs.courier && <div className="err" style={{ margin: "0" }}>Phân công Giao vận và khung giờ thu hồi khi chấp nhận đổi trả.</div>}
            </>
          )}
          {decision === "reject" && (
            <fieldset style={{ border: "0", margin: "0", padding: "0", minWidth: "0" }}>
              <legend className="label">Lý do từ chối</legend>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {(Object.keys(RETURN_REJECT_REASON) as S["RejectReason"][]).map((k) => <label key={k} className="opt" data-on={reason === k}><input type="radio" name={`rs-${r.code}`} checked={reason === k} onChange={() => setReason(k)} /><span>{RETURN_REJECT_REASON[k]}</span></label>)}
              </div>
            </fieldset>
          )}
          <div>
            <label className="label" htmlFor={`nt-${r.code}`}>Ghi chú phản hồi người mua</label>
            <textarea id={`nt-${r.code}`} className="field" value={note} maxLength={500} onChange={(ev) => setNote(ev.target.value)} placeholder="Nêu rõ kết quả đối chiếu tem và thời gian thu hồi hoặc hoàn tiền" aria-invalid={tried && decision === "reject" && !note.trim()} style={{ minHeight: "72px" }} />
            {tried && errs.reason && <div className="err">Chọn lý do từ chối và nhập ghi chú gửi người mua.</div>}
          </div>
          <div className="m-stack" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}><button type="submit" className="btn btn-ink" disabled={patch.isPending}>Lưu quyết định và thông báo người mua</button></div>
        </form>
      )}

      {r.status === "accepted" && (
        <div className="rise" style={{ background: "#E3F9EF", border: "1.5px solid #006B46", borderRadius: "16px", padding: "18px", display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", gap: "10px", alignItems: "center", color: "#005236" }}><span style={{ width: "32px", height: "32px", borderRadius: "999px", background: "#008053", color: "#FFFFFF", display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{I.done}</span><strong style={{ fontSize: "16px" }}>{outcome(r)}</strong></div>
          <Timeline label={`Các bước sau khi chấp nhận ${r.code}`} steps={after} />
          {r.note && <p style={{ margin: "0", fontSize: "13px", color: "#005236", overflowWrap: "anywhere" }}>Ghi chú gửi người mua: {r.note}</p>}
          {r.actions.includes("complete") && <button type="button" className="btn btn-ink" style={{ alignSelf: "flex-start" }} disabled={patch.isPending} onClick={() => patch.mutate({ body: { action: "complete" }, done: `${r.code}: đã thu hồi món và hoàn tất ${r.resolution === "swap" ? "đổi món" : "hoàn tiền"}.` })}>{r.resolution === "swap" ? "Đã thu hồi · hoàn tất đổi món" : "Đã thu hồi · hoàn tất hoàn tiền"}</button>}
        </div>
      )}
    </article>
  );
}
