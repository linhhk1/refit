import { Fragment, useState, type ChangeEvent } from "react";
import { Link } from "react-router";
import { useMe } from "../api/auth";
import { imageUrl } from "../api/client";
import { QrCode } from "../components/QrCode";
import { StoreLayout } from "../components/StoreLayout";
import { useToast } from "../components/Toast";
import { COMMIT_DAYS, date, dayMonth, isoDate, phone as formatPhone, vnd } from "../lib/format";
import { LISTING_STATUS, type Tone } from "../lib/status";
import {
  BANK, daysBetween, localDate, reprice, useAppointments, useOverview, useSellerAction, weekday, weekdayShort, withdraw,
  type Listing,
} from "./partner/shared";
import { estimate, parsePrice, priceError } from "./sell/estimate";
import { GROUPS } from "./sell/items";
import "./Partner.css";

type Stage = Listing["stage"];

/** The seller's five steps (lib/status LISTING_STEPS) and where each stage stands on them. */
const STEPS = ["Kiểm định", "Đồng ý phí", "Đang bán", "Đã bán", "Nhận tiền"];
const ST: Record<Stage, { label: string; pill: Tone; reached: number; stopped?: number }> = {
  inspect: { ...view("submitted"), reached: 0 },
  fee: { ...view("inspected"), reached: 1 },
  live: { ...view("live"), reached: 2 },
  sold: { ...view("sold"), reached: 4 },
  paid: { label: "Đã nhận tiền", pill: "st-done", reached: 5 },
  refused: { ...view("refused"), reached: 0, stopped: 0 },
  withdrawn: { ...view("withdrawn"), reached: 2, stopped: 2 },
  returned: { ...view("returned"), reached: 3, stopped: 3 },
};
function view(s: Listing["status"]) {
  const v = LISTING_STATUS.seller[s];
  return { label: v.label, pill: v.tone };
}
const SR = { done: "đã xong", current: "đang ở bước này", todo: "chưa tới", stopped: "dừng ở bước này" } as const;
const FILTERS: [Stage | "all", string][] = [["all", "Tất cả"], ["inspect", "Chờ kiểm định"], ["fee", "Chờ bạn đồng ý phí"], ["live", "Đang bán"], ["sold", "Đã bán · chờ hết hạn đổi trả"], ["paid", "Đã nhận tiền"], ["refused", "Không đạt"], ["withdrawn", "Đã rút"]];
/** "Cập nhật mới nhất": what needs the seller first. */
const ORDER: Stage[] = ["fee", "inspect", "live", "sold", "returned", "refused", "paid", "withdrawn"];
const ARROW = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>;
const tf = (b: boolean): "true" | "false" => (b ? "true" : "false");
/** Hand focus back to the button that opened a panel once React has removed the panel. */
const refocus = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());
const pct = (n: number, d: number) => (d > 0 ? ((n / d) * 100).toFixed(2) + "%" : "0%");
const photoOf = (l: Listing) => imageUrl(l.refit_photo_ids[0] ?? l.photo_ids[0]);
const quoteTo = (appt: string) => `/partner/appointments/${appt}`;

/** One card: a listing, or every not-yet-inspected item of one appointment together. */
interface Item {
  id: string;
  code: string;
  name: string;
  stage: Stage;
  listings: Listing[];
}

function itemsOf(listings: Listing[]): Item[] {
  const items: Item[] = [];
  for (const l of listings) {
    if (l.stage === "inspect") {
      const same = items.find((it) => it.stage === "inspect" && it.code === l.appointment_code);
      if (same) {
        same.listings.push(l);
        same.name += " · " + l.title;
        continue;
      }
      items.push({ id: l.appointment_code, code: l.appointment_code, name: l.title, stage: "inspect", listings: [l] });
    } else items.push({ id: l.code, code: l.code, name: l.title, stage: l.stage, listings: [l] });
  }
  return items.sort((a, b) => ORDER.indexOf(a.stage) - ORDER.indexOf(b.stage));
}

function Cal({ iso }: { iso: string }) {
  return <span className="cal" aria-hidden="true"><span>{weekdayShort(iso)}</span><span className="num">{localDate(iso).getDate()}</span></span>;
}

export default function Partner() {
  const toast = useToast();
  const { data: me } = useMe();
  const overview = useOverview();
  const appointments = useAppointments();
  const [f, setF] = useState<Stage | "all">("all");
  const [sort, setSort] = useState("recent");
  const [edit, setEdit] = useState("");
  const [draft, setDraft] = useState("");
  const [confirm, setConfirm] = useState("");
  const repriceM = useSellerAction(reprice, (_, v) => { setEdit(""); refocus(`eb-${v.code}`); toast(`Đã cập nhật giá cho món ${v.code}.`); });
  const withdrawM = useSellerAction(withdraw, (_, code) => { setConfirm(""); toast(`Đã rút tin ${code} thành công.`); });

  if (overview.isPending) return <StoreLayout page="partner" title="Pre-loved ReFit · Kênh người bán"><main id="noi-dung" style={{ maxWidth: "1280px", margin: "0 auto", padding: "48px 24px 72px" }}><p role="status">Đang tải Kênh người bán...</p></main></StoreLayout>;
  if (overview.isError) return <StoreLayout page="partner" title="Pre-loved ReFit · Kênh người bán"><main id="noi-dung" style={{ maxWidth: "1280px", margin: "0 auto", padding: "48px 24px 72px" }}><p role="alert" className="err">Không tải được Kênh người bán. Vui lòng thử lại.</p><button type="button" className="btn btn-ghost" onClick={() => void overview.refetch()}>Thử lại</button></main></StoreLayout>;

  const o = overview.data;
  const today = isoDate(new Date());
  const appts = appointments.data ?? [];
  const inspectorOf = (code: string) => appts.find((a) => a.code === code)?.inspector_name ?? null;
  const upcoming = appts.filter((a) => a.status === "new" || a.status === "confirmed").sort((a, b) => a.date.localeCompare(b.date));
  const next = o.next_appointment;

  const items = itemsOf(o.listings);
  const live = o.listings.filter((l) => l.stage === "live");
  const feeWait = o.listings.filter((l) => l.stage === "fee");
  const held = o.listings.filter((l) => l.stage === "sold" && l.payout?.status === "held");
  const nextRelease = held.map((l) => l.payout!.release_on).sort()[0];
  const urgent = feeWait[0];

  const shown = items.filter((it) => f === "all" || it.stage === f);
  if (sort === "days") shown.sort((a, b) => (b.listings[0]!.day ?? 0) - (a.listings[0]!.day ?? 0));
  if (sort === "price") shown.sort((a, b) => b.listings[0]!.seller_price - a.listings[0]!.seller_price);

  const cards = shown.map((it) => {
    const l = it.listings[0]!;
    const meta = ST[it.stage];
    const hasMoney = ["fee", "live", "sold"].includes(it.stage);
    const isLate = it.stage === "live" && l.reduced;
    const day = l.day ?? 0;
    const editing = edit === it.id;
    const n = parsePrice(draft);
    const drOk = editing && !priceError(n);
    const dr = estimate(drOk ? n : 0);
    const appt = appts.find((a) => a.code === l.appointment_code);
    const left = l.return_until ? Math.max(0, daysBetween(today, l.return_until)) : 0;
    const comboCode = l.combo_codes[0];
    return {
      id: it.id, code: it.code, name: it.name,
      meta: it.stage === "inspect" ? `${it.listings.length} món · lịch hẹn kiểm định tại nhà`
        : it.stage === "fee" || it.stage === "refused" ? `Kiểm định ngày ${l.inspected_on ? date(l.inspected_on) : ""} (${l.appointment_code})`
        : it.stage === "sold" ? (l.delivered_on ? `Đã giao người mua ${date(l.delivered_on)}` : "Đã có người mua · chờ Giao vận lấy hàng")
        : it.stage === "paid" ? "Đã bán và hết hạn đổi trả"
        : `Người mua thấy: Người bán ở ${o.district_name ?? ""}`,
      img: photoOf(l),
      alt: it.stage === "inspect" ? `Ảnh người bán gửi: ${l.title}` : it.stage === "refused" ? `Ảnh Kiểm định viên chụp: ${l.title}` : `${l.title} ${l.code}, ảnh ReFit chụp tại nhà người bán`,
      hasGrade: !!l.grade, grade: l.grade ?? "", gradeClass: "g" + (l.grade ?? "A"),
      pill: meta.pill, stLabel: meta.label,
      cardClass: (it.stage === "fee" ? "is-act" : "") + (it.stage === "withdrawn" || it.stage === "refused" ? " is-off" : ""),
      hasDef: !!l.grade && it.stage !== "withdrawn",
      defText: l.defects.length ? "Lỗi đã ghi nhận: " + l.defects.join(", ") : "Không có lỗi nào được ghi nhận", defColor: l.defects.length ? "#2D354C" : "#006B46",
      inCombo: !!comboCode && it.stage === "live",
      comboText: comboCode ? `Đang có trong ${GROUPS[l.group].label} ${comboCode}${l.refit_combo_codes.includes(comboCode) ? " (ReFit ghép)" : ""}` : "",
      isLive: it.stage === "live", isSold: it.stage === "sold", isInspect: it.stage === "inspect", isRefused: it.stage === "refused", isPaid: it.stage === "paid", isOff: it.stage === "withdrawn",
      shots: it.listings.map((x) => ({ img: imageUrl(x.photo_ids[0]), title: x.title })),
      visit: appt && it.stage === "inspect" ? appt : null,
      refuseReason: l.refuse_reason ?? "",
      paidText: l.payout ? vnd(l.payout.amount) : "",
      paidNote: l.payout?.paid_at ? `Đã chuyển khoản ngày ${date(l.payout.paid_at)} (${l.payout.code})` : "",
      clockTitle: isLate ? `Ngày ${day} · hoa hồng đã giảm 30%` : `Ngày ${day}/${COMMIT_DAYS}`,
      clockNote: isLate ? "Bạn nhận thêm " + vnd(l.bonus) : `Còn ${Math.max(0, COMMIT_DAYS - day)} ngày trong cam kết`,
      clockColor: isLate ? "#006B46" : "#4F5973",
      segs: Array.from({ length: 21 }, (_, i) => ({ cls: (i >= COMMIT_DAYS ? "z2" : "") + (i < day ? " on" : "") + (i === day - 1 ? " now" : "") })),
      returnSegs: Array.from({ length: 7 }, (_, i) => ({ cls: "rt" + (i < 7 - left ? " on" : "") + (i === 6 - left ? " now" : "") })),
      returnTitle: `Đổi trả 7 ngày với lỗi ẩn · còn ${left} ngày`,
      returnEnd: l.return_until ? `Hết hạn ${date(l.return_until)}` : "",
      returnAria: `Thời hạn đổi trả của người mua: đã qua ${7 - left} trên 7 ngày`,
      returnFrom: l.delivered_on ? `Giao ${dayMonth(l.delivered_on)}` : "",
      returnTo: l.return_until && l.payout ? `${dayMonth(l.return_until)} · chuyển tiền ${dayMonth(l.payout.release_on)}` : "",
      hasReturnClock: it.stage === "sold" && !!l.return_until,
      hasMoney, isLate,
      wSeller: pct(l.seller_price - l.base_commission, l.seller_price), wBonus: pct(l.bonus, l.seller_price), wFee: pct(l.commission, l.seller_price),
      sellerText: vnd(l.seller_price), commissionPct: l.commission_pct, commissionText: vnd(l.commission), commissionOldText: vnd(l.base_commission), listedText: vnd(l.listed_price),
      getText: vnd(l.seller_gets), bonusText: vnd(l.bonus),
      hasGetWhen: it.stage === "sold" && !!l.payout, getWhen: l.payout ? `Dự kiến chuyển ${date(l.payout.release_on)}` : "",
      eqAria: `Giá bạn đặt ${vnd(l.seller_price)} trừ hoa hồng ReFit ${vnd(l.commission)} bằng ${vnd(l.seller_gets)} bạn nhận được`,
      stepLine: it.stage === "sold" ? `Bước 5/5 · Chờ nhận tiền${l.payout ? " " + dayMonth(l.payout.release_on) : ""}` : `Bước ${meta.reached + 1}/5 · ${STEPS[meta.reached]}`,
      steps: STEPS.map((label, i) => {
        const state = meta.stopped === i ? "stopped" : i < meta.reached ? "done" : i === meta.reached ? "current" : "todo";
        return { label, state, sr: SR[state], cur: state === "current" ? ("step" as const) : undefined, isDone: state === "done" };
      }),
      editing, editOpen: tf(editing),
      drOk, drBad: editing && !drOk, drInvalid: tf(editing && !drOk),
      drErr: priceError(n) ?? "",
      drCommission: vnd(isLate ? dr.lateCommission : dr.commission), drListed: vnd(dr.listed), drGet: vnd(isLate ? dr.lateGets : dr.receive),
      onDraft: (e: ChangeEvent<HTMLInputElement>) => setDraft(e.target.value.replace(/\D/g, "")),
      openEdit: () => { setEdit(editing ? "" : it.id); setDraft(String(l.seller_price)); setConfirm(""); if (!editing) refocus(`in-${it.id}`); },
      save: () => { if (drOk && !repriceM.isPending) repriceM.mutate({ code: l.code, price: n }); },
      cancel: () => { setEdit(""); refocus(`eb-${l.code}`); },
      confirming: confirm === it.id, confirmOpen: tf(confirm === it.id),
      askWithdraw: () => { setConfirm(confirm === it.id ? "" : it.id); setEdit(""); if (confirm !== it.id) refocus(`wc-${it.id}`); },
      doWithdraw: () => { if (!withdrawM.isPending) withdrawM.mutate(l.code); },
      keep: () => { setConfirm(""); refocus(`wb-${l.code}`); },
      feeCta: it.stage === "fee", apptCta: it.stage === "inspect", canEdit: l.actions.includes("reprice") && it.stage === "live", canWithdraw: l.actions.includes("withdraw") && it.stage === "live",
      qrCta: it.stage === "live" || it.stage === "sold", payCta: it.stage === "sold" || it.stage === "paid", sellCta: it.stage === "refused",
      quoteTo: quoteTo(l.appointment_code),
      hasActs: it.stage !== "withdrawn",
      hasSteps: ["inspect", "fee", "live", "sold"].includes(it.stage),
    };
  });

  // The tem card: a live item with a recorded defect shows best what buyers see.
  const temItem = live.find((l) => l.defects.length) ?? live[0];
  const hasTem = !!temItem;
  const firstName = o.name.trim().split(/\s+/).pop() ?? o.name;
  const filters = FILTERS.map(([k, label]) => ({ label, count: k === "all" ? items.length : items.filter((it) => it.stage === k).length, on: tf(f === k), pick: () => { setF(k); setEdit(""); setConfirm(""); } }));
  const heldPassed = held[0]?.return_until ? Math.min(7, 7 - Math.max(0, daysBetween(today, held[0].return_until))) : 0;
  const pins = live.map((l) => ({ code: l.code.slice(3), day: l.day ?? 0, left: (((Math.min(l.day ?? 0, 25) - 0.5) / 25) * 100).toFixed(1) + "%" }));
  const pinsAria = live.length ? "Vị trí các món đang bán trên đồng hồ cam kết: " + live.map((l) => `${l.code} ngày ${l.day ?? 0}`).join(", ") : "Chưa có món đang bán";
  const sellClass = !urgent && items.length > 0 ? "btn-mint" : "btn-ghost-white";

  return (
    <StoreLayout page="partner" title="Pre-loved ReFit · Kênh người bán">
      <main id="noi-dung">
      <section className="on-red" aria-labelledby="hi-h" style={{ background: "#0E1635", color: "#FFFFFF" }}>
      <div className="hero-wrap" style={{ maxWidth: "1280px", margin: "0 auto", padding: "40px 24px 36px", display: "flex", flexDirection: "column", gap: "28px" }}>
      <div className="hero">
      <div style={{ flex: "1 1 360px", minWidth: "0", display: "flex", flexDirection: "column", gap: "14px", alignItems: "flex-start", justifyContent: "center" }}>
      <p style={{ margin: "0", fontSize: "14px", fontWeight: "800", color: "#2CE69B" }}>Kênh người bán</p>
      <h1 id="hi-h" style={{ margin: "0", fontSize: "clamp(34px, 4vw, 54px)", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.02em" }}>Chào {firstName}</h1>
      <p style={{ margin: "0", fontSize: "16px", color: "#D9E0EA" }}>Tài khoản người bán {o.name}{me?.phone && <> · <span className="num money">{formatPhone(me.phone)}</span></>}{o.district_name && <> · Khu vực {o.district_name}</>}</p>
      <div className="hero-acts" style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "6px" }}><Link className={`btn ${sellClass} btn-lg`} to="/sell"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>Đăng bán món mới</Link><Link className="btn btn-ghost-white btn-lg" to="/partner/payouts">Xem Tiền bán hàng</Link></div>
      </div>
      {urgent && (
      <section className="urgent" aria-labelledby="ur-h">
      <div className="pic"><img alt={`${urgent.title} ${urgent.code}, ảnh ReFit chụp tại nhà người bán`} src={photoOf(urgent)} />{urgent.grade && <span className={`stamp g${urgent.grade}`} style={{ position: "absolute", top: "10px", left: "10px" }}>Hạng {urgent.grade}</span>}</div>
      <div className="urgent-body" style={{ padding: "20px 22px", display: "flex", flexDirection: "column", gap: "12px", minWidth: "0" }}>
      <div style={{ display: "flex", gap: "12px", alignItems: "center", minWidth: "0" }}><span className="pic ur-thumb" aria-hidden="true"><img alt="" src={photoOf(urgent)} /></span><span style={{ display: "flex", flexWrap: "wrap", gap: "6px 10px", alignItems: "center", minWidth: "0" }}><span className="pill st-ship">Cần thao tác</span><span style={{ fontSize: "13px", fontWeight: "700", color: "#4F5973" }}>{feeWait.length === 1 ? "Việc duy nhất đang chờ bạn" : `${feeWait.length} món đang chờ bạn`}</span></span></div>
      <h2 id="ur-h" style={{ margin: "0", fontSize: "clamp(20px, 2vw, 26px)", lineHeight: "1.2", fontWeight: "800" }}>Đồng ý phí để {urgent.title} lên sàn</h2>
      <p className="ur-meta" style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}><span className="num">{urgent.code}</span>{urgent.grade && <span className="ur-grade"> · Hạng {urgent.grade}</span>} · kiểm định {urgent.inspected_on ? date(urgent.inspected_on) : ""} (<span className="num">{urgent.appointment_code}</span>) · {urgent.defects.length ? <span>Lỗi đã ghi nhận: {urgent.defects.join(", ")}</span> : <span style={{ color: "#006B46", fontWeight: "500" }}>Không có lỗi nào được ghi nhận</span>}</p>
      <div className="eq" aria-label={`Giá bạn đặt ${vnd(urgent.seller_price)} trừ hoa hồng ReFit ${vnd(urgent.commission)} bằng ${vnd(urgent.seller_gets)} bạn nhận được`}>
      <div className="eq-c"><small>Giá bạn đặt</small><b className="num">{vnd(urgent.seller_price)}</b></div>
      <span className="eq-o" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M1.5 6h9"></path></svg></span>
      <div className="eq-c"><small><i className="c-fee"></i>Hoa hồng ReFit ({urgent.commission_pct}%)</small><b className="num">{vnd(urgent.commission)}</b></div>
      <span className="eq-o" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M1.5 4h9M1.5 8h9"></path></svg></span>
      <div className="eq-c eq-t"><small><i className="c-seller"></i>Bạn nhận được</small><b className="num">{vnd(urgent.seller_gets)}</b></div>
      </div>
      <p style={{ margin: "0", fontSize: "13px", color: "#4F5973" }}>Giá đăng trên web <span className="num" style={{ fontWeight: "700", color: "#0E1635" }}>{vnd(urgent.listed_price)}</span>. Đã gồm 5% phí duy trì sàn do người mua trả, không trừ vào tiền của bạn.</p>
      <div className="ur-cta" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 16px" }}><Link className="btn btn-ink" to={quoteTo(urgent.appointment_code)}>Xem kết quả &amp; đồng ý phí<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg></Link><span style={{ fontSize: "13px", color: "#4F5973" }}>Bạn vẫn có thể sửa giá trước khi đồng ý.</span></div>
      </div>
      </section>
      )}
      {!urgent && items.length > 0 && (
      <section className="allclear" aria-labelledby="cl-h">
      <span style={{ flex: "none", width: "44px", height: "44px", borderRadius: "999px", background: "#E3F9EF", color: "#006B46", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg></span>
      <div style={{ minWidth: "0", display: "flex", flexDirection: "column", gap: "4px" }}><h2 id="cl-h" style={{ margin: "0", fontSize: "20px", lineHeight: "1.25", fontWeight: "800" }}>Không có việc nào cần bạn xử lý lúc này</h2>{next ? <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Lịch hẹn tiếp theo: {weekday(next.date)}, {date(next.date)} · <span className="num money">{next.slot_hours}</span> (<span className="num">{next.code}</span>).</p> : <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Bạn chưa có lịch hẹn kiểm định nào sắp tới.</p>}{next && <a className="btn btn-text btn-sm" href="#lich-hen" style={{ alignSelf: "flex-start", paddingLeft: "0", minHeight: "44px" }}>Xem lịch hẹn</a>}</div>
      </section>
      )}
      </div>
      <ul className="kpis" aria-label="Tóm tắt tài khoản người bán" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
      <li><a className="kpi card-link" href="#cam-ket"><span className="kpi-top"><span className="kpi-l">Đang bán</span><span className="thumbs" aria-hidden="true">{live.map((l) => (<Fragment key={l.code}><span className="pic"><img alt="" src={photoOf(l)} /></span></Fragment>))}</span></span><span className="num kpi-v">{live.length} món</span><span className="kpi-n">{o.counts.late ? `${o.counts.late} món đã giảm 30% hoa hồng` : "Chưa có món quá 14 ngày"}</span><span className="kpi-go">Cam kết 14 ngày{ARROW}</span></a></li>
      <li><Link className="kpi card-link" to={urgent ? quoteTo(urgent.appointment_code) : "/partner"}><span className="kpi-top"><span className="kpi-l">Chờ bạn đồng ý phí</span><span className="thumbs" aria-hidden="true">{feeWait.map((l) => (<Fragment key={l.code}><span className="pic"><img alt="" src={photoOf(l)} /></span></Fragment>))}</span></span><span className="num kpi-v" style={{ color: "#1E3AC8" }}>{feeWait.length} món</span><span className="kpi-n">{urgent ? `Lịch hẹn ${urgent.appointment_code}` : "Không có món nào đang chờ"}</span><span className="kpi-go">Xem thông báo phí{ARROW}</span></Link></li>
      <li><a className="kpi card-link" href="#lich-hen"><span className="kpi-top"><span className="kpi-l">Lịch hẹn sắp tới</span>{next && <Cal iso={next.date} />}</span><span className="num kpi-v">{upcoming.length || (next ? 1 : 0)} lịch</span><span className="kpi-n">{next ? `${weekday(next.date)} ${dayMonth(next.date)} · ${next.slot_hours}` : "Chưa có lịch hẹn"}</span><span className="kpi-go">Xem lịch hẹn{ARROW}</span></a></li>
      <li><a className="kpi card-link" href="#nhan-tien"><span className="kpi-top"><span className="kpi-l">Tiền sắp nhận</span><span className="kpi-ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="6" width="20" height="13" rx="2"></rect><path d="M2 10h20M6 15h4"></path></svg></span></span><span className="num kpi-v money" style={{ color: "#006B46" }}>{vnd(o.held_total)}</span>{o.held_total > 0 && (<span className="mini" aria-hidden="true" style={{ gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>{Array.from({ length: 7 }, (_, i) => <span key={i} className={i < heldPassed ? "on" : undefined}></span>)}</span>)}<span className="kpi-n">{nextRelease ? `Dự kiến chuyển ${date(nextRelease)}` : "Chưa có khoản nào"}</span><span className="kpi-go">Tài khoản nhận tiền{ARROW}</span></a></li>
      </ul>
      </div>
      </section>

      <section className="list-sec" aria-labelledby="ls-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "48px 24px 72px" }}>
      <div className="cols">
      <div className="list">
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 24px", alignItems: "flex-end", justifyContent: "space-between" }}>
      <div style={{ minWidth: "0" }}>
      <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Từ lịch hẹn đến lúc nhận tiền</p>
      <h2 id="ls-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Danh sách món của bạn</h2>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "0" }}><label className="label" htmlFor="pt-sort" style={{ margin: "0", fontSize: "13px" }}>Sắp xếp theo</label><select id="pt-sort" className="field" style={{ minWidth: "240px", minHeight: "44px" }} value={sort} onChange={(e) => setSort(e.target.value)}><option value="recent">Cập nhật mới nhất</option><option value="days">Số ngày lên sàn nhiều nhất</option><option value="price">Giá bạn đặt cao đến thấp</option></select></div>
      </div>
      {items.length > 0 && <div className="chips" role="group" aria-label="Lọc danh sách món theo trạng thái" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>{filters.map((x, i) => (<Fragment key={i}><button type="button" className="chip" aria-pressed={x.on} onClick={x.pick}>{x.label} <span className="num" style={{ opacity: ".75" }}>{x.count}</span></button></Fragment>))}</div>}

      {cards.map((x) => (<Fragment key={x.id}>
      <article className={`lc ${x.cardClass}`} aria-labelledby={`lc-${x.id}`}>
      <div className="pic lc-pic"><img alt={x.alt} src={x.img} />{x.hasGrade && <span className={`stamp ${x.gradeClass}`} style={{ position: "absolute", top: "10px", left: "10px" }}>Hạng {x.grade}</span>}</div>
      <div className="lc-head">
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 10px", alignItems: "center" }}><span className={`pill ${x.pill}`}>{x.stLabel}</span><span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{x.code}</span></div>
      <h3 id={`lc-${x.id}`} className="lc-name">{x.name}</h3>
      <span style={{ fontSize: "14px", color: "#2D354C" }}>{x.meta}</span>
      {x.hasDef && <span style={{ fontSize: "14px", color: x.defColor, fontWeight: "500" }}>{x.defText}</span>}
      </div>
      <div className="lc-side">
      {x.isInspect && (
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      <div className="shots">{x.shots.map((s, i) => (<Fragment key={i}><figure><div className="pic"><img alt={`Ảnh người bán gửi: ${s.title}`} src={s.img} /></div><figcaption>{s.title}</figcaption></figure></Fragment>))}</div>
      {x.visit && <div style={{ display: "flex", gap: "12px", alignItems: "center", minWidth: "0" }}><Cal iso={x.visit.date} /><span style={{ fontSize: "14px", minWidth: "0" }}><strong style={{ display: "block" }}>{weekday(x.visit.date)}, {date(x.visit.date)} · <span className="num money">{x.visit.slot_hours}</span></strong>{x.visit.inspector_name ? `Kiểm định viên: ${x.visit.inspector_name}` : "ReFit đang xếp Kiểm định viên"}</span></div>}
      </div>
      )}

      {x.isRefused && (
      <p style={{ margin: "0", display: "flex", gap: "10px", alignItems: "flex-start", padding: "12px 14px", borderRadius: "10px", background: "#FFFFFF", border: "1.5px solid #B91C2E", color: "#B91C2E", fontSize: "14px", fontWeight: "700" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "2px" }}><circle cx="12" cy="12" r="9"></circle><path d="M12 8v5M12 16.5v.01"></path></svg><span>Lý do: {x.refuseReason} · Không thu phí<span style={{ display: "block", fontWeight: "500", color: "#2D354C" }}>Món có lỗi kết cấu không được đăng bán. Ảnh do Kiểm định viên chụp chỗ lỗi.</span></span></p>
      )}

      {x.hasMoney && (
      <div className="side-money">
      <div className="fbar" aria-hidden="true"><span className="c-seller" style={{ width: x.wSeller }}></span>{x.isLate && <span className="c-bonus" style={{ width: x.wBonus }}></span>}<span className="c-fee" style={{ width: x.wFee }}></span></div>
      <dl className="rows" aria-label={x.eqAria}>
      <div className="row"><span className="op" aria-hidden="true"></span><dt>Giá bạn đặt</dt><dd className="num">{x.sellerText}</dd></div>
      <div className="row"><span className="op" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M1.5 6h9"></path></svg></span><dt>Hoa hồng ReFit ({x.commissionPct}%){x.isLate && <small>Giảm 30% từ ngày 15</small>}</dt><dd className="num">{x.isLate && <s>{x.commissionOldText}</s>}{x.commissionText}</dd></div>
      <div className="row row-t"><span className="op" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M1.5 4h9M1.5 8h9"></path></svg></span><dt>Bạn nhận được<small>Sau 7 ngày đổi trả</small></dt><dd className="num">{x.getText}</dd></div>
      </dl>
      <p style={{ margin: "0", fontSize: "13px", color: "#4F5973" }}>Giá đăng trên web <span className="num" style={{ fontWeight: "700", color: "#0E1635" }}>{x.listedText}</span>, đã gồm 5% phí duy trì sàn do người mua trả.</p>
      {(x.isLate || x.hasGetWhen) && <p className="get"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>{x.isLate && <span className="num money" style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "1px 8px", borderRadius: "999px", background: "#FFFFFF", border: "1px solid #008053" }}><i className="c-bonus" style={{ width: "9px", height: "9px", borderRadius: "3px" }}></i>gồm +{x.bonusText} giảm hoa hồng</span>}{x.hasGetWhen && <span style={{ fontWeight: "500" }}>{x.getWhen}</span>}</p>}
      </div>
      )}

      {x.isPaid && (
      <p className="get"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg><span>Đã nhận: <span className="num money">{x.paidText}</span></span><span style={{ fontWeight: "500" }}>{x.paidNote}</span></p>
      )}

      {x.isOff && <p style={{ margin: "0", padding: "12px 14px", borderRadius: "10px", background: "#F2F4F3", fontSize: "14px", color: "#2D354C" }}>Tin đã ngừng hiển thị. Bạn không mất phí rút tin.</p>}
      </div>
      <div className="lc-body">
      {x.inCombo && <span className="combo-tag"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect></svg>{x.comboText}</span>}

      {x.isLive && (
      <div className="clock">
      <div className="clock-cap"><strong>{x.clockTitle}</strong><span style={{ color: x.clockColor, fontWeight: "700" }}>{x.clockNote}</span></div>
      <div className="segs" role="img" aria-label={`Tiến độ cam kết bán trong 14 ngày: ${x.clockTitle}`} style={{ gridTemplateColumns: "repeat(21, minmax(0, 1fr))" }}>{x.segs.map((g, i) => (<Fragment key={i}><span className={g.cls}></span></Fragment>))}</div>
      <div className="ticks" aria-hidden="true"><span style={{ left: "0" }}>Ngày 1</span><span style={{ left: "66.67%", transform: "translateX(-100%)" }}>Ngày 14</span><span style={{ right: "0" }}>21</span></div>
      </div>
      )}

      {x.hasReturnClock && (
      <div className="clock">
      <div className="clock-cap"><strong>{x.returnTitle}</strong><span style={{ color: "#4F5973" }}>{x.returnEnd}</span></div>
      <div className="segs" role="img" aria-label={x.returnAria} style={{ gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>{x.returnSegs.map((g, i) => (<Fragment key={i}><span className={g.cls}></span></Fragment>))}</div>
      <div className="ticks" aria-hidden="true"><span style={{ left: "0" }}>{x.returnFrom}</span><span style={{ right: "0" }}>{x.returnTo}</span></div>
      </div>
      )}

      {x.hasSteps && (<>
      <ol className="tl" aria-label={`Trạng thái ${x.code}`}>
      {x.steps.map((st, i) => (<Fragment key={i}>
      <li className={`is-${st.state}`} aria-current={st.cur}><span className="dot" aria-hidden="true">{st.isDone && <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.2 2.8 2.8 6-6.2" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"></path></svg>}</span><span>{st.label}<span className="sr">, {st.sr}</span></span></li>
      </Fragment>))}
      </ol>
      <p className="tl-m"><span className="tl-m-dots" aria-hidden="true">{x.steps.map((st, i) => (<Fragment key={i}><i className={`is-${st.state}`}></i></Fragment>))}</span><span>{x.stepLine}</span></p>
      </>)}

      {x.editing && (
      <div className="pnl" role="group" aria-labelledby={`ed-${x.id}`}>
      <h4 id={`ed-${x.id}`}>Điều chỉnh giá bạn đặt</h4>
      <div><label className="label" htmlFor={`in-${x.id}`}>Giá bạn đặt mới (₫)</label><input id={`in-${x.id}`} className="field num" type="text" inputMode="numeric" autoComplete="off" value={draft} onChange={x.onDraft} aria-invalid={x.drInvalid} aria-describedby={`er-${x.id}`} style={{ maxWidth: "260px" }} />{x.drBad && <p className="err" id={`er-${x.id}`} style={{ margin: "6px 0 0" }}>{x.drErr}</p>}</div>
      {x.drOk && (
      <div className="eq" aria-live="polite">
      <div className="eq-c" style={{ background: "#FFFFFF" }}><small>Hoa hồng ReFit mới</small><b className="num">{x.drCommission}</b></div>
      <div className="eq-c" style={{ background: "#FFFFFF" }}><small>Giá đăng mới</small><b className="num">{x.drListed}</b></div>
      <div className="eq-c" style={{ background: "#E3F9EF", color: "#005236" }}><small style={{ color: "#005236" }}>Dự kiến nhận</small><b className="num">{x.drGet}</b></div>
      </div>
      )}
      <p style={{ margin: "0", fontSize: "13px", color: "#2D354C" }}>Điều chỉnh giá không đặt lại đồng hồ cam kết bán trong 14 ngày.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}><button type="button" className="btn btn-ink btn-sm" style={{ minHeight: "44px" }} onClick={x.save} disabled={repriceM.isPending}>Cập nhật giá</button><button type="button" className="btn btn-ghost btn-sm" style={{ minHeight: "44px" }} onClick={x.cancel}>Hủy</button></div>
      </div>
      )}

      {x.confirming && (
      <div className="pnl pnl-warn" role="alertdialog" aria-labelledby={`wd-${x.id}`} aria-describedby={`wdd-${x.id}`}>
      <h4 id={`wd-${x.id}`}>Rút tin khỏi sàn</h4>
      <p id={`wdd-${x.id}`} style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Tin sẽ ngừng hiển thị ngay lập tức và bạn không mất phí rút tin.</p>
      {x.inCombo && <p style={{ margin: "0", fontSize: "14px", color: "#2D354C", padding: "10px 12px", borderRadius: "10px", background: "#F3ECE1" }}>Món này đang nằm trong một combo. Khi bạn rút tin, vị trí này trong combo sẽ tự động chuyển sang chọn món thay thế khác.</p>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}><button type="button" className="btn btn-danger btn-sm" style={{ minHeight: "44px" }} id={`wc-${x.id}`} onClick={x.doWithdraw} disabled={withdrawM.isPending}>Xác nhận rút tin</button><button type="button" className="btn btn-ghost btn-sm" style={{ minHeight: "44px" }} onClick={x.keep}>Giữ tin đang bán</button></div>
      </div>
      )}

      {x.hasActs && (
      <div className="lc-acts">
      {x.feeCta && <Link className="btn btn-ink btn-sm" to={x.quoteTo}>Xem &amp; đồng ý phí</Link>}
      {x.apptCta && <Link className="btn btn-ghost btn-sm" to={x.quoteTo}>Xem chi tiết &amp; đổi lịch</Link>}
      {x.canEdit && <button type="button" id={`eb-${x.code}`} className="btn btn-ghost btn-sm" aria-expanded={x.editOpen} onClick={x.openEdit}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"></path></svg>Sửa giá</button>}
      {x.canWithdraw && <button type="button" id={`wb-${x.code}`} className="btn btn-ghost btn-sm" aria-expanded={x.confirmOpen} onClick={x.askWithdraw}>Rút tin</button>}
      {x.qrCta && <Link className="btn btn-text btn-sm" to={`/tem/${x.code}`}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect><path d="M14 14h3v3M21 14v7h-7"></path></svg>Xem Tem kiểm định QR</Link>}
      {x.payCta && <Link className="btn btn-ghost btn-sm" to="/partner/payouts">Xem chi tiết chi trả</Link>}
      {x.sellCta && <Link className="btn btn-ghost btn-sm" to="/sell">Đăng bán món mới</Link>}
      </div>
      )}
      </div>
      </article>
      </Fragment>))}

      {items.length > 0 && cards.length === 0 && (
      <div className="card empty">
      <span className="empty-ic" aria-hidden="true"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"></path><path d="M3 7.5 12 12l9-4.5M12 12v9"></path></svg></span>
      <h3 style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>Không có món nào ở trạng thái này</h3>
      <p style={{ margin: "0", fontSize: "15px", color: "#4F5973", maxWidth: "420px" }}>Thử chuyển sang bộ lọc Tất cả để xem toàn bộ danh sách của bạn.</p>
      <button type="button" className="btn btn-ghost" onClick={() => setF("all")}>Xem tất cả</button>
      </div>
      )}

      {items.length === 0 && (
      <div className="card first">
      <div className="pic"><img alt="Người bán đóng thùng chuyển nhà, bàn học, ghế và kệ giày đặt ở phía trước" src={imageUrl("site-seller")} /></div>
      <div className="first-body">
      <h3 style={{ margin: "0", fontSize: "22px", lineHeight: "1.25", fontWeight: "800" }}>Bạn chưa đăng bán món nào</h3>
      <p style={{ margin: "0", fontSize: "15px", color: "#4F5973" }}>Đăng bán món đầu tiên để Kiểm định viên đến kiểm tra, làm sạch và chụp ảnh tại nhà.</p>
      <ol className="first-steps">
      <li><b>1</b>Đăng bán và đặt lịch</li>
      <li><b>2</b>Kiểm định và làm sạch tại nhà</li>
      <li><b>3</b>Xem kết quả và đồng ý phí</li>
      </ol>
      <Link className="btn btn-ink" to="/sell">Đăng bán ngay</Link>
      </div>
      </div>
      )}
      </div>

      <aside className={`aside ${hasTem ? "" : "n3"}`} aria-label="Lịch hẹn, cam kết và tài khoản nhận tiền" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
      <section id="lich-hen" className="card" aria-labelledby="ap-h" style={{ padding: "18px", display: "flex", flexDirection: "column", gap: "12px" }}>
      <h2 id="ap-h" style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}>Lịch hẹn sắp tới</h2>
      {next ? (<>
      <div style={{ display: "flex", gap: "14px", alignItems: "center" }}><span style={{ flex: "none", width: "60px", height: "66px", borderRadius: "12px", background: "#1E3AC8", color: "#FFFFFF", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", lineHeight: "1.1" }}><span style={{ fontSize: "12px", fontWeight: "700" }}>{weekdayShort(next.date)}</span><span className="num" style={{ fontSize: "24px", fontWeight: "800" }}>{localDate(next.date).getDate()}</span><span style={{ fontSize: "11px" }}>THG {localDate(next.date).getMonth() + 1}</span></span>
      <div style={{ minWidth: "0" }}><strong className="num money" style={{ display: "block", fontSize: "17px" }}>{next.slot_hours}</strong><span style={{ fontSize: "14px", color: "#2D354C" }}><span className="num">{next.code}</span> · {weekday(next.date)}, {date(next.date)}</span></div></div>
      <div className="shots">{next.items.map((l) => (<Fragment key={l.code}><figure><div className="pic"><img alt={`Ảnh người bán gửi: ${l.title}`} src={imageUrl(l.photo_ids[0])} /></div><figcaption>{l.title}</figcaption></figure></Fragment>))}</div>
      <p style={{ margin: "0", fontSize: "14px", color: "#2D354C", display: "flex", gap: "8px", alignItems: "center" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ flex: "none" }}><circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path></svg>{next.inspector_name ? `Kiểm định viên: ${next.inspector_name}` : "ReFit đang xếp Kiểm định viên"}</p>
      <Link className="btn btn-ghost btn-sm" to={quoteTo(next.code)} style={{ alignSelf: "flex-start", minHeight: "44px" }}>Xem chi tiết &amp; đổi lịch</Link>
      </>) : <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>Bạn chưa có lịch hẹn kiểm định nào sắp tới.</p>}
      </section>

      <section id="cam-ket" className="card" aria-labelledby="cm-h" style={{ padding: "18px", display: "flex", flexDirection: "column", gap: "12px" }}>
      <h2 id="cm-h" style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}>Cam kết bán trong 14 ngày</h2>
      <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Sau 14 ngày kể từ khi lên sàn, hoa hồng ReFit tự động giảm 30%. Phần chênh lệch cộng vào tiền bạn nhận, giá đăng giữ nguyên.</p>
      <div role="img" aria-label={pinsAria}>
      <div className="pins" aria-hidden="true">{pins.map((p, i) => (<Fragment key={i}><span className="pin" style={{ left: p.left }}><span className="num">{p.code}</span><span>Ngày {p.day}</span></span></Fragment>))}</div>
      <div className="zones" aria-hidden="true"><span style={{ flex: "14", background: "#1E3AC8" }}></span><span style={{ flex: "7", background: "#008053" }}></span><span style={{ flex: "4", background: "#C3CEDF" }}></span></div>
      <div className="ticks" aria-hidden="true" style={{ marginTop: "4px" }}><span style={{ left: "0" }}>1</span><span style={{ left: "56%", transform: "translateX(-100%)" }}>14</span><span style={{ left: "84%", transform: "translateX(-100%)" }}>21</span></div>
      </div>
      <ul className="zl">
      <li><i style={{ background: "#1E3AC8" }}></i><span><strong>Ngày 1–14:</strong> ReFit trừ hoa hồng 15% (giá đến 200.000 ₫) hoặc 20% (trên 200.000 ₫); giá đăng cộng thêm 5% phí duy trì sàn do người mua trả.</span></li>
      <li><i style={{ background: "#008053" }}></i><span><strong>Từ ngày 15:</strong> hoa hồng giảm 30%, phần chênh lệch cộng cho bạn.</span></li>
      <li><i style={{ background: "#C3CEDF" }}></i><span><strong>Sau ngày 21:</strong> tin vẫn giữ mức giảm 30% hoa hồng. Bạn có thể điều chỉnh giá nhẹ nếu muốn bán nhanh hơn, hoặc rút tin miễn phí bất cứ lúc nào.</span></li>
      </ul>
      <p style={{ margin: "0", fontSize: "13px", color: "#4F5973" }}>Bạn không phải trả phí giao; phí này tính riêng cho người mua.</p>
      <Link className="btn btn-text btn-sm" to="/about#phi" style={{ alignSelf: "flex-start" }}>Xem bảng ví dụ hoa hồng</Link>
      </section>

      {temItem && (
      <section id="tem-qr" className="card" aria-labelledby="tm-h" style={{ padding: "18px", display: "flex", flexDirection: "column", gap: "12px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px" }}><h2 id="tm-h" style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}>Tem kiểm định QR của bạn</h2><span className="pill st-wait" style={{ flex: "none" }}>Đang bán</span></div>
      <div style={{ display: "flex", gap: "14px", alignItems: "flex-start" }}>
      <QrCode code={temItem.code} size={76} style={{ flex: "none", border: "1.5px solid #D9E0EA", borderRadius: "6px" }} />
      <div style={{ minWidth: "0" }}>{temItem.grade && <span className={`stamp g${temItem.grade}`}>Hạng {temItem.grade}</span>}<div style={{ fontSize: "16px", fontWeight: "800", lineHeight: "1.25", marginTop: "8px" }}>{temItem.title}</div><div className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{temItem.code}</div></div>
      </div>
      <dl style={{ margin: "0", display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "8px 14px", fontSize: "14px" }}>
      <div><dt style={{ color: "#4F5973" }}>Ngày kiểm định</dt><dd className="num" style={{ margin: "0", fontWeight: "700" }}>{temItem.inspected_on ? date(temItem.inspected_on) : ""}</dd></div>
      <div><dt style={{ color: "#4F5973" }}>Kiểm định viên</dt><dd style={{ margin: "0", fontWeight: "700" }}>{inspectorOf(temItem.appointment_code) ?? ""}</dd></div>
      <div style={{ gridColumn: "1 / -1", paddingTop: "8px", borderTop: "1.5px solid #D9E0EA" }}><dt style={{ color: "#4F5973" }}>Lỗi đã ghi nhận</dt><dd style={{ margin: "0", fontWeight: "700", color: temItem.defects.length ? undefined : "#006B46" }}>{temItem.defects.length ? temItem.defects.join(", ") : "Không có lỗi nào được ghi nhận"}</dd></div>
      </dl>
      {temItem.defects.length > 0 && temItem.refit_photo_ids[1] && <div style={{ display: "flex", gap: "10px", alignItems: "center" }}><div className="pic" style={{ width: "64px", height: "64px", flex: "none", borderRadius: "8px" }}><img alt={`Cận lỗi đã ghi nhận của ${temItem.code}: ${temItem.defects.join(", ")}`} src={imageUrl(temItem.refit_photo_ids[1])} /></div><span style={{ fontSize: "13px", color: "#2D354C" }}>Ảnh cận lỗi in kèm trên trang tem, người mua thấy trước khi đặt.</span></div>}
      <Link className="btn btn-ghost btn-sm" to={`/tem/${temItem.code}`} style={{ alignSelf: "flex-start", minHeight: "44px", marginTop: "auto" }}>Xem trang Tem kiểm định QR</Link>
      </section>
      )}

      <section id="nhan-tien" aria-labelledby="bk-h" className="card" style={{ padding: "18px", display: "flex", flexDirection: "column", gap: "12px" }}>
      <h2 id="bk-h" style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}>Tài khoản nhận tiền</h2>
      {o.account ? (
      <div className="bank">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}><strong style={{ fontSize: "15px" }}>{BANK[o.account.bank_code]}</strong><svg width="34" height="26" viewBox="0 0 34 26" fill="none" stroke="#65708A" strokeWidth="1.6" aria-hidden="true"><rect x="1" y="1" width="32" height="24" rx="5"></rect><path d="M1 9h10M1 17h10M23 9h10M23 17h10M11 1v24M23 1v24"></path></svg></div>
      <span className="num" style={{ fontSize: "22px", fontWeight: "800", letterSpacing: ".08em" }}>•••• {o.account.last4}</span>
      <span style={{ fontSize: "13px", fontWeight: "700", letterSpacing: ".06em", color: "#2D354C" }}>{o.account.holder}</span>
      </div>
      ) : <p style={{ margin: "0", fontSize: "14px", color: "#B91C2E", fontWeight: "700" }}>Bạn chưa thêm tài khoản nhận tiền.</p>}
      <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Hết 7 ngày đổi trả của người mua, ReFit chuyển tiền trong 24 giờ.</p>
      <Link className="btn btn-text btn-sm" to="/partner/payouts" style={{ alignSelf: "flex-start" }}>Quản lý tài khoản &amp; lịch sử nhận tiền</Link>
      </section>
      </aside>
      </div>
      </section>
      </main>
    </StoreLayout>
  );
}
