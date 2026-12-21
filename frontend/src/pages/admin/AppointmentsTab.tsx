// Tab "Lịch hẹn kiểm định": a week calendar, status chips, then one card per home visit. Vận hành picks
// the Kiểm định viên and confirms the visit (after calling the seller), moves its slot or cancels it.
// A finished visit reads from its items: any item waiting for the fee, every item refused, or listed.
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { api, imageUrl } from "../../api/client";
import { GradeStamp } from "../../components/GradeStamp";
import { StatusPill } from "../../components/StatusPill";
import { useToast } from "../../components/Toast";
import { date, dayMonth, isoDate, phone, vnd } from "../../lib/format";
import { canSection } from "../../lib/roles";
import { useAdminAppointments, useFail, useInspectionBoard, useParam, useRefreshAdmin, useRole, useSummary, withDistrict, type S } from "./shared";
import { Chips, Empty, Fold, I, Pic, stepsAt, Tag, Timeline, type Tone } from "./ui";

type Appt = S["AppointmentOut"];
type Stage = "new" | "confirmed" | "inspected" | "published" | "refused" | "cancelled";

const LABEL: Record<Stage, string> = { new: "Mới", confirmed: "Đã xác nhận", inspected: "Đã kiểm định · chờ người bán đồng ý phí", published: "Đã đăng", refused: "Không đạt", cancelled: "Đã hủy" };
const TONE: Record<Stage, Tone> = { new: "ink", confirmed: "blue", inspected: "sky", published: "green", refused: "red", cancelled: "grey" };
const STEPS = ["Mới", "Đã xác nhận", "Đã kiểm định · chờ đồng ý phí", "Đã đăng"];
const STEP_AT: Record<Exclude<Stage, "cancelled">, number> = { new: 0, confirmed: 1, inspected: 2, refused: 2, published: 3 };
const FILTERS: readonly ("all" | Stage)[] = ["all", "new", "confirmed", "inspected", "published", "refused", "cancelled"];
const SLOTS: readonly { key: S["Slot"]; label: string }[] = [
  { key: "morning", label: "8:00–11:00" },
  { key: "afternoon", label: "13:00–16:00" },
  { key: "evening", label: "18:00–21:00" },
];
const DOW = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
/** Finished visits sit in a fold; they need no action. */
const SETTLED: readonly Stage[] = ["published", "refused"];

function stageOf(a: Appt): Stage {
  if (a.status !== "done") return a.status;
  if (a.items.some((i) => i.status === "inspected")) return "inspected";
  if (a.items.every((i) => i.status === "refused")) return "refused";
  return "published";
}

/** The calendar's seven days: yesterday, today and the five after. */
function week(today: string) {
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(y, m - 1, d - 1 + i);
    return { iso: isoDate(day), dow: DOW[day.getDay()] ?? "", dd: String(day.getDate()).padStart(2, "0"), today: i === 1 };
  });
}

export default function AppointmentsTab() {
  const { data, isError, refetch } = useAdminAppointments();
  const today = useSummary().data?.today;
  const [rawFilter, setFilter] = useParam("f", "all");
  const filter = (FILTERS as readonly string[]).includes(rawFilter) ? (rawFilter as (typeof FILTERS)[number]) : "all";
  const [settledOpen, setSettledOpen] = useState(false);

  const all = data ?? [];
  const shown = all.filter((a) => filter === "all" || stageOf(a) === filter);
  const active = shown.filter((a) => !SETTLED.includes(stageOf(a)));
  const settled = shown.filter((a) => SETTLED.includes(stageOf(a)));
  const days = today ? week(today) : [];
  const first = days[0];
  const last = days[days.length - 1];

  return (
    <section aria-labelledby="ap-h" style={{ marginTop: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
      <div><h2 id="ap-h" className="sec-h">Lịch hẹn kiểm định tại nhà người bán</h2><p className="sec-p">Kiểm định viên đến nhà người bán để kiểm định, làm sạch, chụp ảnh và dán Tem kiểm định QR. Món đồ giữ nguyên tại nhà người bán đến khi có người mua.</p></div>

      {first && last && (
        <div className="card card-pad" style={{ padding: "18px", display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px 16px", alignItems: "center" }}>
            <strong style={{ fontSize: "15px" }}>Lịch tuần này · {dayMonth(first.iso)} – {dayMonth(last.iso)}</strong>
            <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}><span className="key"><i style={{ background: "#1E3AC8" }}></i>Mới</span><span className="key"><i style={{ background: "#0E1635" }}></i>Đã xác nhận</span><span className="key"><i style={{ background: "#E3F9EF", border: "1.5px solid #006B46" }}></i>Đã kiểm định</span></div>
          </div>
          <div className="cal" role="table" aria-label="Lịch hẹn theo ngày và khung giờ">
            <div role="row" style={{ display: "contents" }}>
              <span className="cal-s" role="columnheader"><span className="sr">Khung giờ</span></span>
              {days.map((d) => <span key={d.iso} className="cal-h" role="columnheader" data-today={d.today}>{d.dow}<strong className="num">{d.dd}</strong></span>)}
            </div>
            {SLOTS.map((s) => (
              <div key={s.key} role="row" style={{ display: "contents" }}>
                <span className="cal-s num" role="rowheader">{s.label}</span>
                {days.map((d) => {
                  const a = all.find((x) => x.date === d.iso && x.slot === s.key && x.status !== "cancelled");
                  const on = a ? (a.status === "done" ? "done" : a.status) : "";
                  return <span key={d.iso} className="cal-c num" role="cell" data-on={on} aria-label={`${d.dow} ${dayMonth(d.iso)}, ${s.label}: ${a ? `${a.code}, ${LABEL[stageOf(a)]}` : "trống"}`}>{a?.code ?? ""}</span>;
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      <Chips label="Trạng thái lịch hẹn" value={filter} onPick={setFilter} options={FILTERS.map((k) => ({ key: k, label: k === "all" ? "Tất cả trạng thái" : LABEL[k], n: k === "all" ? all.length : all.filter((a) => stageOf(a) === k).length }))} />
      {isError && <p role="alert" style={{ margin: "0" }}>Không tải được lịch hẹn. <button type="button" className="btn btn-text btn-sm" onClick={() => refetch()}>Thử lại</button></p>}
      {!data && !isError && <p role="status" style={{ margin: "0", color: "#4F5973" }}>Đang tải lịch hẹn…</p>}

      {active.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 520px), 1fr))", gap: "16px", alignItems: "start" }}>{active.map((a) => <ApptCard key={a.code} a={a} />)}</div>}
      {settled.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <Fold title="Đã kiểm định xong" n={settled.length} open={settledOpen || filter !== "all"} onToggle={() => setSettledOpen((v) => !v)} />
          {(settledOpen || filter !== "all") && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 520px), 1fr))", gap: "16px", alignItems: "start" }}>{settled.map((a) => <ApptCard key={a.code} a={a} />)}</div>}
        </div>
      )}
      {data && shown.length === 0 && <Empty icon={I.emptyCal} title="Chưa có lịch hẹn nào trong danh sách này" hint="Các lịch hẹn mới từ trang Đăng bán sẽ xuất hiện tại đây." resetLabel="Xem tất cả lịch hẹn" reset={() => setFilter("all")} />}
    </section>
  );
}

function ApptCard({ a }: { a: Appt }) {
  const toast = useToast();
  const fail = useFail();
  const refresh = useRefreshAdmin();
  const role = useRole();
  const stage = stageOf(a);
  const canAssign = a.status === "new" && a.actions.includes("assign");
  const inspectors = useInspectionBoard(canAssign).data?.inspectors ?? [];
  const [inspector, setInspector] = useState(a.inspector_id ? String(a.inspector_id) : "");
  const [tried, setTried] = useState(false);
  const [cancelAsk, setCancelAsk] = useState(false);
  const qc = role !== null && canSection(role, "qc");

  const patch = useMutation({
    mutationFn: ({ body }: { body: S["AppointmentPatch"]; done: string }) => api.patch<Appt>(`/admin/appointments/${a.code}`, body),
    onSuccess: (_, { done }) => {
      toast(done);
      setCancelAsk(false);
      refresh();
    },
    onError: fail,
  });

  const confirm = () => {
    setTried(true);
    if (!inspector) return;
    patch.mutate({ body: { inspector_id: Number(inspector), action: "confirm" }, done: `Đã xác nhận lịch hẹn ${a.code} và phân công Kiểm định viên.` });
  };
  const waiting = a.items.find((i) => i.status === "inspected");
  const when = a.status === "done" && a.done_at ? `Đã kiểm định ${date(a.done_at)}` : `${date(a.date)} · ${a.slot_hours}`;
  const fresh = a.status === "new" || a.status === "confirmed";

  return (
    <article className="card card-pad" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }} aria-label={`Lịch hẹn ${a.code}`}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "8px 12px", flexWrap: "wrap", alignItems: "flex-start" }}>
        <div><strong className="num" style={{ fontSize: "20px" }}>{a.code}</strong><span style={{ display: "block", fontSize: "14px", fontWeight: "700" }} className="num">{when}</span></div>
        <Tag tone={TONE[stage]}>{LABEL[stage]}</Tag>
      </div>
      {stage === "cancelled" ? (
        <div style={{ background: "#F2F4F3", borderRadius: "12px", padding: "10px 12px", fontSize: "14px", color: "#2D354C" }}>Đã hủy lịch hẹn kiểm định. Người bán có thể đặt lịch mới từ trang Đăng bán.</div>
      ) : (
        <Timeline label={`Tiến trình ${a.code}`} steps={stepsAt(STEPS, STEP_AT[stage], stage === "published")} />
      )}
      <div style={{ display: "flex", gap: "8px 20px", flexWrap: "wrap", fontSize: "14px" }}>
        <span><strong style={{ display: "block" }}>{a.contact_name || a.seller_name}</strong><a className="num" href={`tel:${a.phone}`} style={{ color: "#1E3AC8", textDecoration: "none", display: "inline-flex", minHeight: "28px", alignItems: "center" }}>{phone(a.phone)}</a></span>
        <span style={{ display: "inline-flex", gap: "6px", alignItems: "flex-start", color: "#2D354C" }}>{I.pinLg}{withDistrict(a.address, a.district_name)}</span>
      </div>
      {a.note && <p style={{ margin: "0", fontSize: "13px", color: "#2D354C" }}>Ghi chú: {a.note}</p>}

      <div>
        <span style={{ fontSize: "12px", fontWeight: "700", color: "#4F5973" }}>{a.items.length} món · {fresh ? "ảnh người bán gửi" : "kết quả kiểm định"}</span>
        <ul className="ev" style={{ listStyle: "none", margin: "6px 0 0", padding: "0", display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "10px" }}>
          {a.items.map((it) => <ItemTile key={it.code} it={it} />)}
        </ul>
      </div>

      {(canAssign || a.inspector_name || a.actions.includes("confirm") || stage === "confirmed" || stage === "inspected") && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "flex-end", borderTop: "1.5px solid #E9EEF5", paddingTop: "14px" }}>
          {canAssign ? (
            <div style={{ flex: "1 1 220px" }}>
              <label className="label" htmlFor={`in-${a.code}`}>Phân công Kiểm định viên</label>
              <select id={`in-${a.code}`} className="field" value={inspector} onChange={(ev) => setInspector(ev.target.value)} aria-invalid={tried && !inspector} aria-describedby={tried && !inspector ? `in-err-${a.code}` : undefined}>
                <option value="">Chọn Kiểm định viên</option>
                {inspectors.map((p) => <option key={p.id} value={p.id}>{p.name} (Kiểm định viên)</option>)}
              </select>
              {tried && !inspector && <div id={`in-err-${a.code}`} className="err">Chọn Kiểm định viên trước khi xác nhận lịch hẹn.</div>}
            </div>
          ) : a.inspector_name ? (
            <span style={{ flex: "1 1 220px", display: "inline-flex", gap: "8px", alignItems: "center", fontSize: "14px" }}><span style={{ width: "32px", height: "32px", borderRadius: "999px", background: "#0E1635", color: "#FFFFFF", display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{I.person}</span><span>Kiểm định viên: <strong>{a.inspector_name}</strong></span></span>
          ) : null}
          {a.actions.includes("confirm") && <button type="button" className="btn btn-ink" disabled={patch.isPending} onClick={confirm}>Xác nhận lịch (Zalo/Gọi)</button>}
          {stage === "confirmed" && qc && <Link className="btn btn-ink" to="/admin/qc">Mở kiểm định</Link>}
          {stage === "inspected" && waiting && (
            <>
              <button type="button" className="btn btn-ink" onClick={() => toast(`Đã gửi nhắc duyệt phí qua Kênh người bán cho mã tin ${waiting.code}.`)}>Nhắc duyệt phí</button>
              {qc && <Link className="btn btn-ghost" to="/admin/qc">Xem kết quả kiểm định</Link>}
            </>
          )}
        </div>
      )}
      {a.actions.includes("reschedule") && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 12px", alignItems: "center" }}>
          <span style={{ fontSize: "13px", fontWeight: "700", color: "#4F5973" }}>Đổi khung giờ</span>
          <div className="a-group" role="group" aria-label={`Đổi khung giờ ${a.code}`}>
            {SLOTS.map((s) => <button key={s.key} type="button" className="chip num" aria-pressed={a.slot === s.key} disabled={patch.isPending} onClick={() => a.slot !== s.key && patch.mutate({ body: { slot: s.key }, done: `Đã đổi ${a.code} sang ${s.label}.` })}>{s.label}</button>)}
          </div>
          {a.actions.includes("cancel") && (
            <button type="button" className={`btn btn-sm ${cancelAsk ? "a-del" : "a-quiet"}`} style={{ marginLeft: "auto" }} disabled={patch.isPending} onClick={() => (cancelAsk ? patch.mutate({ body: { action: "cancel" }, done: `Đã hủy lịch hẹn kiểm định ${a.code}.` }) : setCancelAsk(true))}>{cancelAsk ? "Bấm lần nữa để hủy lịch" : "Hủy lịch"}</button>
          )}
        </div>
      )}
    </article>
  );
}

function ItemTile({ it }: { it: S["SellerListing"] }) {
  const fail = it.status === "refused";
  const wait = it.status === "submitted" || it.status === "withdrawn";
  const ok = !fail && !wait;
  const cap = fail ? "Không đạt" : wait ? "Ảnh người bán" : it.status === "inspected" ? "Đạt · chờ đồng ý phí" : it.status === "live" ? "Đạt · đang bán" : "Đạt · đã bán";
  const photo = imageUrl(wait ? it.photo_ids[0] : (it.refit_photo_ids[0] ?? it.photo_ids[0]));
  return (
    <li style={{ border: "1.5px solid #D9E0EA", borderRadius: "12px", overflow: "hidden", display: "flex", flexDirection: "column" }}>
      <Pic src={photo} alt={`${it.title}, ${wait ? "ảnh người bán chụp" : "ảnh kiểm định ReFit"}`} style={{ aspectRatio: "4 / 3" }}>
        <StatusPill tone={ok ? "st-done" : fail ? "st-prep" : "st-wait"} style={{ position: "absolute", left: "8px", bottom: "8px" }}>{cap}</StatusPill>
      </Pic>
      <span style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: "4px", fontSize: "13px" }}>
        <strong style={{ lineHeight: "1.3" }}>{it.title}</strong>
        <span className="num" style={{ color: "#4F5973", fontSize: "12px" }}>{it.code}</span>
        {ok && <span style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>{it.grade && <GradeStamp grade={it.grade} small>Hạng {it.grade}</GradeStamp>}<span className="num" style={{ color: "#2D354C" }}>Giá đăng <strong>{vnd(it.listed_price)}</strong></span></span>}
        {ok && <span className="num" style={{ color: "#4F5973", fontSize: "12px" }}>Gốc {vnd(it.seller_price)} + sàn {vnd(it.platform_fee)} · hoa hồng {it.commission_pct}% {vnd(it.commission)} · người bán nhận {vnd(it.seller_gets)}</span>}
        {fail && <span style={{ color: "#B91C2E", fontWeight: "700" }}>{it.refuse_reason}</span>}
        {wait && <span style={{ color: "#4F5973" }}>Giá người bán muốn nhận {vnd(it.seller_price)}</span>}
      </span>
    </li>
  );
}
