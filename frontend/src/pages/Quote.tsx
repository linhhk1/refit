import { Fragment, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useParams } from "react-router";
import { api, ApiError, imageUrl } from "../api/client";
import { QrCode } from "../components/QrCode";
import { StoreLayout } from "../components/StoreLayout";
import { useToast } from "../components/Toast";
import { COMMIT_DAYS, date, dayMonth, isoDate, vnd } from "../lib/format";
import { photoName } from "../lib/photos";
import { GRADE, SLOTS } from "../lib/status";
import {
  acceptFee, addDays, reprice, SLOT_ORDER, useAppointment, useAppointments, useSellerAction, weekday, withdraw,
  type Appointment, type Listing, type Slot,
} from "./partner/shared";
import { estimate, parsePrice, priceError } from "./sell/estimate";
import { GROUPS } from "./sell/items";
import "./Quote.css";

const TITLE = "Pre-loved ReFit · Lịch hẹn và kết quả kiểm định";
const tf = (b: boolean): "true" | "false" => (b ? "true" : "false");
/** Move focus once React has rendered the target. */
const refocus = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());
const CHECK = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>;
const CAM = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><circle cx="12" cy="13" r="3.5"></circle></svg>;
const ARROW = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d="M5 12h14M13 6l6 6-6 6"></path></svg>;
/** With one ReFit photo the close views are labelled crops of it, as in the design. */
const CROPS = [
  { caption: "Toàn cảnh", tf: "none", origin: "50% 50%" },
  { caption: "Cận chi tiết", tf: "scale(1.8)", origin: "45% 22%" },
  { caption: "Cận chân đế", tf: "scale(2.2)", origin: "62% 46%" },
];
const fullDate = (iso: string) => `${weekday(iso)}, ${date(iso)}`;
const defectText = (l: Listing) => (l.defects.length ? l.defects.join(", ") : "Không có lỗi nào được ghi nhận");
const reschedule = ({ code, day, slot }: { code: string; day: string; slot: Slot }) => api.post<Appointment>(`/me/appointments/${code}/reschedule`, { date: day, slot });
const cancelAppt = (code: string) => api.post<Appointment>(`/me/appointments/${code}/cancel`);

interface Step { label: string; date: string; state: "done" | "now" | "todo" }

function Shell({ children }: { children: React.ReactNode }) {
  return <StoreLayout page="quote" title={TITLE}><main id="noi-dung">{children}</main></StoreLayout>;
}

export default function Quote() {
  const { code = "" } = useParams();
  const appt = useAppointment(code);
  const all = useAppointments();
  const [accepted, setAccepted] = useState<string[]>([]);
  /** The valid price being typed per item, so the tem preview and the 14-day band follow it before it is saved. */
  const [drafts, setDrafts] = useState<Record<string, number | null>>({});

  if (appt.isPending) return <Shell><section className="wrap" style={{ paddingTop: "48px", paddingBottom: "72px" }}><p role="status">Đang tải lịch hẹn...</p></section></Shell>;
  if (appt.isError && !(appt.error instanceof ApiError && appt.error.status === 404)) {
    return <Shell><section className="wrap" style={{ paddingTop: "48px", paddingBottom: "72px" }}><p role="alert" className="err">Không tải được lịch hẹn. Vui lòng thử lại.</p><button type="button" className="btn btn-ghost" onClick={() => void appt.refetch()}>Thử lại</button></section></Shell>;
  }
  if (appt.isError) {
    return (
      <Shell>
      <section className="wrap" aria-labelledby="nf-h" style={{ paddingTop: "72px", paddingBottom: "72px" }}>
      <div className="done-card" role="alert">
      <span className="done-ic" aria-hidden="true" style={{ background: "#E9EEF5", color: "#1E3AC8" }}><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-4-4"></path></svg></span>
      <h1 id="nf-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Không tìm thấy lịch hẹn này</h1>
      <p style={{ margin: "0", fontSize: "17px", color: "#4F5973" }}>Mã lịch hẹn không tồn tại hoặc không thuộc tài khoản của bạn.</p>
      <Link className="btn btn-ink btn-lg" to="/partner">Về Kênh người bán</Link>
      </div>
      </section>
      </Shell>
    );
  }

  const a = appt.data;
  const done = a.status === "done";
  const passed = a.items.filter((l) => l.stage !== "refused" && l.stage !== "inspect");
  const refused = a.items.filter((l) => l.stage === "refused");
  const feeItems = passed.filter((l) => l.stage === "fee");
  const area = a.district_name ? ` · Khu vực: ${a.district_name}` : "";
  const inspector = a.inspector_name ? `Kiểm định viên: ${a.inspector_name}` : "ReFit đang xếp Kiểm định viên";
  const firstLive = passed.filter((l) => l.stage !== "withdrawn").map((l) => l.live_on).filter((d): d is string => !!d).sort()[0];
  const declined = passed.length > 0 && passed.every((l) => l.stage === "withdrawn");
  const title = done ? "Kết quả kiểm định & thông báo phí" : a.status === "cancelled" ? "Lịch hẹn đã hủy" : "Lịch hẹn kiểm định sắp tới";
  const meta = done ? `Kiểm định ngày ${a.done_at ? date(a.done_at) : date(a.date)} · ${inspector}${area}` : `${inspector}${area}`;
  const [pillText, pillClass] =
    a.status === "cancelled" ? ["Đã hủy lịch hẹn", "st-prep"]
    : a.status === "new" ? ["Chờ ReFit xác nhận", "st-prep"]
    : a.status === "confirmed" ? ["Đã xác nhận · Chờ kiểm định", "st-prep"]
    : feeItems.length ? ["Chờ bạn đồng ý phí", "st-red"]
    : passed.some((l) => l.stage === "live") ? ["Đã đồng ý · Đang bán", "st-wait"]
    : declined ? ["Đã hủy · Không đăng bán", "st-prep"]
    : passed.length ? ["Đã xử lý xong", "st-done"] : ["Không có món đạt", "st-prep"];
  const steps: Step[] = [
    { label: "Đặt lịch", date: date(a.created_at), state: "done" },
    { label: "ReFit xác nhận", date: a.confirmed_at ? date(a.confirmed_at) : a.status === "new" ? "Đang chờ" : "", state: a.confirmed_at ? "done" : a.status === "new" ? "now" : "todo" },
    { label: "Kiểm định tại nhà", date: a.status === "cancelled" ? "Đã hủy" : done ? date(a.done_at ?? a.date) : fullDate(a.date), state: done ? "done" : a.status === "confirmed" ? "now" : "todo" },
    { label: done ? "Chờ bạn đồng ý phí" : "Đồng ý phí", date: !done ? (a.status === "cancelled" ? "" : `Dự kiến ${date(a.date)}`) : feeItems.length ? "Hiện tại" : declined ? "Đã hủy đăng" : firstLive ? date(firstLive) : "", state: !done || declined ? "todo" : feeItems.length ? "now" : "done" },
    { label: "Đang bán", date: firstLive ? `${dayMonth(firstLive)} – ${date(addDays(firstLive, COMMIT_DAYS - 1))}` : a.status === "cancelled" ? "" : "Sau khi bạn đồng ý", state: firstLive && !feeItems.length ? "now" : "todo" },
  ];
  const other = (all.data ?? []).find((x) => x.code !== a.code && (x.status === "new" || x.status === "confirmed" || x.items.some((l) => l.stage === "fee")));
  const bandItem = feeItems.find((l) => drafts[l.code]) ?? feeItems[0];
  const temItem = passed.find((l) => drafts[l.code]) ?? passed.find((l) => l.stage !== "withdrawn");

  return (
    <Shell>
    <section className="wrap" aria-labelledby="page-h" style={{ paddingTop: "32px" }}>
    <nav aria-label="Vị trí" className="crumb"><Link to="/partner">Kênh người bán</Link> <span aria-hidden="true">/</span> <span aria-current="page" className="num">{a.code}</span></nav>
    <div style={{ marginTop: "18px" }}>
    <div style={{ minWidth: "0", maxWidth: "820px" }}>
    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 12px", alignItems: "center", margin: "0 0 10px" }}><p style={{ margin: "0", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Mã lịch hẹn <span className="num">{a.code}</span></p><span className={`pill ${pillClass}`} role="status" style={{ fontSize: "13px", padding: "4px 12px" }}>{pillText}</span></div>
    <h1 id="page-h" style={{ margin: "0", fontSize: "clamp(34px, 4vw, 54px)", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.02em" }}>{title}</h1>
    <p style={{ margin: "10px 0 0", fontSize: "15px", color: "#4F5973" }}>{meta}</p>
    </div>
    </div>
    <ol className="prog" aria-label={`Tiến trình lịch hẹn ${a.code}`} style={{ marginTop: "32px" }}>
    {steps.map((st, i) => (<Fragment key={i}>
    <li className={st.state} aria-current={st.state === "now" ? "step" : undefined}><span className="prog-dot" aria-hidden="true">{st.state === "done" && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"></path></svg>}</span><strong>{st.label}</strong><span className="d num">{st.date}</span></li>
    </Fragment>))}
    </ol>
    </section>

    {!done && <Visit a={a} />}

    {done && passed.length > 0 && (
    <section className="wrap" aria-labelledby="pass-h" style={{ paddingTop: "40px" }}>
    <h2 id="pass-h" className="sec-h">Món đạt tiêu chí <span>({passed.length} món)</span></h2>
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
    {passed.map((l) => <ItemTask key={l.code} l={l} justAccepted={accepted.includes(l.code)} onAccepted={() => setAccepted((s) => [...s, l.code])} onDraft={(price) => setDrafts((d) => ({ ...d, [l.code]: price }))} />)}
    </div>
    </section>
    )}

    {done && temItem && <TemPreview l={temItem} a={a} draft={drafts[temItem.code] ?? null} />}

    {done && refused.length > 0 && (
    <section className="wrap" aria-labelledby="ref-h" style={{ paddingTop: "48px" }}>
    <h2 id="ref-h" className="sec-h">Món không đạt tiêu chí <span>({refused.length} món)</span></h2>
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
    {refused.map((l) => (
    <article key={l.code} className="refused" aria-labelledby={`ref-${l.code}`}>
    <div className="pic"><img alt={`${l.title}, ảnh Kiểm định viên chụp chỗ lỗi`} src={imageUrl(l.refit_photo_ids[0] ?? l.photo_ids[0])} /><span className="q-cap">{CAM}Ảnh Kiểm định viên chụp</span></div>
    <div className="refused-body">
    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 12px", alignItems: "center" }}><h3 id={`ref-${l.code}`} style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>{l.title}</h3><span className="pill st-prep">Không đạt · Không thu phí</span></div>
    <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}><strong style={{ color: "#B91C2E" }}>Lý do từ chối:</strong> {l.refuse_reason}</p>
    <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Món này vẫn ở nhà bạn và không phát sinh chi phí nào.</p>
    <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", paddingTop: "12px", marginTop: "auto", borderTop: "1px solid #E9EEF5", fontSize: "15px", fontWeight: "700" }}><span>Hoa hồng ReFit</span><span className="num" style={{ color: "#006B46" }}>{vnd(0)}</span></div>
    </div>
    </article>
    ))}
    </div>
    </section>
    )}

    {done && bandItem && <Commitment l={bandItem} draft={drafts[bandItem.code] ?? null} />}

    {other && (
    <section className="wrap" aria-label="Lịch hẹn khác" style={{ paddingTop: "40px", paddingBottom: "72px" }}>
    <Link className="other" to={`/partner/appointments/${other.code}`}>
    <span style={{ width: "44px", height: "44px", flex: "none", borderRadius: "12px", background: "#E9EEF5", color: "#1E3AC8", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M3 10h18M8 3v4M16 3v4"></path></svg></span>
    <span style={{ flex: "1 1 auto", minWidth: "0" }}><span style={{ display: "block", fontSize: "13px", color: "#4F5973" }}>{other.status === "done" ? "Kết quả kiểm định & thông báo phí" : "Lịch hẹn kiểm định sắp tới"} · <span className="num" style={{ whiteSpace: "nowrap" }}>{other.code}</span></span><strong style={{ display: "block", fontSize: "16px" }}>{fullDate(other.date)} · {other.slot_hours} · {other.items.length} món</strong></span>
    {ARROW}
    </Link>
    </section>
    )}
    {!other && <div style={{ paddingBottom: "72px" }}></div>}
    </Shell>
  );
}

/** One passed item: fee breakdown with accept, reprice and two-press withdraw. */
function ItemTask({ l, justAccepted, onAccepted, onDraft }: { l: Listing; justAccepted: boolean; onAccepted: () => void; onDraft: (price: number | null) => void }) {
  const toast = useToast();
  const [photo, setPhoto] = useState(0);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const editBtn = useRef<HTMLButtonElement>(null);
  const typePrice = (text: string) => { const price = parsePrice(text); setDraft(text); onDraft(priceError(price) ? null : price); };
  const keep = () => { setAsking(false); refocus(`ask-${l.code}`); };
  const closeEdit = () => { setEditing(false); onDraft(null); requestAnimationFrame(() => editBtn.current?.focus()); };
  const accept = useSellerAction(acceptFee, () => { onAccepted(); toast(`Món ${l.code} đã lên sàn.`); });
  const save = useSellerAction(reprice, (r) => { closeEdit(); toast(`Đã cập nhật giá bạn đặt: ${vnd(r.seller_price)}.`); });
  const drop = useSellerAction(withdraw, () => { setAsking(false); toast(`Đã hủy đăng món ${l.code}.`); });
  const today = isoDate(new Date());

  if (l.stage === "withdrawn") {
    return (
      <div className="done-card" role="status">
      <span className="done-ic" aria-hidden="true" style={{ background: "#E9EEF5", color: "#2D354C" }}><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12"></path></svg></span>
      <span className="pill st-prep">Đã hủy đăng</span>
      <h3 style={{ margin: "0", fontSize: "clamp(26px, 2.6vw, 34px)", lineHeight: "1.15", fontWeight: "800" }}>Bạn đã chọn không đăng bán món {l.code}</h3>
      <p style={{ margin: "0", fontSize: "17px", color: "#2D354C" }}>{l.title} không hiển thị trên sàn và không phát sinh chi phí. Nếu đổi ý sau này, bạn có thể tạo lịch Đăng bán mới.</p>
      <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "4px" }}><Link className="btn btn-ink btn-lg" to="/partner">Về Kênh người bán</Link><Link className="btn btn-ghost btn-lg" to="/sell">Đăng bán món khác</Link></div>
      </div>
    );
  }
  if (justAccepted && l.stage === "live" && l.live_on) {
    return (
      <div className="done-card rise" role="status">
      <span className="done-ic" aria-hidden="true" style={{ background: "#E3F9EF", color: "#006B46" }}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"></path></svg></span>
      <span className="pill st-done">Đã lên sàn</span>
      <h3 style={{ margin: "0", fontSize: "clamp(26px, 2.6vw, 34px)", lineHeight: "1.15", fontWeight: "800" }}>Món {l.code} đã được đăng bán</h3>
      <p style={{ margin: "0", fontSize: "17px", color: "#2D354C" }}>{l.title} đã hiển thị với giá đăng <strong className="num" style={{ whiteSpace: "nowrap" }}>{vnd(l.listed_price)}</strong>. Cam kết bán trong 14 ngày tính từ {date(l.live_on)} đến {date(addDays(l.live_on, COMMIT_DAYS - 1))}.</p>
      <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "4px" }}><Link className="btn btn-ink btn-lg" to={`/items/${l.code}`}>Xem tin đang bán</Link><Link className="btn btn-ghost btn-lg" to="/partner">Về Kênh người bán</Link></div>
      </div>
    );
  }

  const isFee = l.stage === "fee";
  const isLive = l.stage === "live";
  const n = parsePrice(draft);
  const draftOk = editing && !priceError(n);
  const shownPrice = draftOk ? n : l.seller_price;
  // While editing, the breakdown follows a valid draft so the seller sees the new amounts before saving.
  const e = estimate(shownPrice);
  const pctShown = draftOk ? e.pct : l.commission_pct;
  const commission = draftOk ? (l.reduced ? e.lateCommission : e.commission) : l.commission;
  const receive = draftOk ? (l.reduced ? e.lateGets : e.receive) : l.seller_gets;
  const listed = draftOk ? e.listed : l.listed_price;
  const single = l.refit_photo_ids.length <= 1;
  const photos = single
    ? CROPS.map((c) => ({ ...c, id: l.refit_photo_ids[0] ?? l.photo_ids[0] }))
    : l.refit_photo_ids.map((id, i) => ({ caption: photoName(l.refit_photo_slots[i], l.defects.length > 0), tf: "none", origin: "50% 50%", id }));
  const ph = photos[photo] ?? photos[0]!;
  const gradeView = l.grade ? GRADE[l.grade] : null;
  const onSave = (ev: FormEvent) => {
    ev.preventDefault();
    if (!draftOk) { setTried(true); return; }
    if (!save.isPending) save.mutate({ code: l.code, price: n });
  };
  const openEdit = () => { setEditing(true); setTried(false); setAsking(false); typePrice(String(l.seller_price)); refocus(`q-price-${l.code}`); };
  const esc = (f: () => void) => (ev: KeyboardEvent) => { if (ev.key === "Escape") f(); };

  return (
    <div>
    <article className="task" aria-labelledby={`item-${l.code}`}>
    <div className="task-media">
    <div className="pic q-main"><img alt={`${l.title} ${l.code}, ảnh ReFit chụp tại nhà người bán: ${ph.caption}`} src={imageUrl(ph.id)} style={{ transform: ph.tf, transformOrigin: ph.origin }} />{l.grade && <span className={`stamp g${l.grade}`} style={{ position: "absolute", top: "12px", left: "12px" }}>Hạng {l.grade}</span>}<span className="q-cap">{CAM}{ph.caption}</span></div>
    <div className="q-thumbs" role="group" aria-label={`Ảnh kiểm định ${l.code}`}>
    {photos.map((p, i) => (<Fragment key={i}>
    <button type="button" className="q-thumb" aria-pressed={tf(photo === i)} aria-label={`Xem ảnh kiểm định: ${p.caption}`} onClick={() => setPhoto(i)}><span className="pic"><img alt="" src={imageUrl(p.id)} style={{ transform: p.tf, transformOrigin: p.origin }} /></span><span>{p.caption}</span></button>
    </Fragment>))}
    <a className="q-thumb" href="#tem-h" aria-label={`Xem bản xem trước Tem kiểm định QR của ${l.code}`}><span className="q-tem-mini"><span><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"></path></svg></span></span><span>Tem kiểm định QR</span></a>
    </div>
    <p className="q-gal-note" style={{ margin: "0", fontSize: "13px", color: "#4F5973" }}>{single ? "Ảnh ReFit chụp tại nhà bạn sau khi làm sạch. Ảnh cận được cắt từ ảnh toàn cảnh." : "Ảnh ReFit chụp tại nhà bạn sau khi làm sạch."}</p>
    </div>
    <div className="task-body">
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>{isLive ? <span className="pill st-wait">Đang bán · Ngày {l.day ?? 1}/{COMMIT_DAYS}</span> : isFee ? <span className="pill st-done">Đạt kiểm định · Đã dán Tem kiểm định QR</span> : <span className="pill st-done">Đã bán</span>}</div>
    <h3 id={`item-${l.code}`} style={{ margin: "0", fontSize: "clamp(24px, 2.4vw, 30px)", lineHeight: "1.2", fontWeight: "800" }}>{l.title}</h3>
    <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}><span className="num">{l.code}</span> · {GROUPS[l.group].label} · {l.type_name}{gradeView && <> · <span>Hạng {l.grade} · {gradeView.name}</span></>}</p>
    <p style={{ margin: "0", fontSize: "14px", fontWeight: "600", color: l.defects.length ? "#2D354C" : "#006B46" }}>Lỗi đã ghi nhận: {defectText(l)}.</p>
    </div>

    <div aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
    <dl className="calc-rows" aria-label="Chi tiết giá và hoa hồng">
    <div className="calc-row"><span className="calc-op" aria-hidden="true" style={{ background: "transparent" }}></span><dt>Giá bạn đặt</dt><dd className="num">{vnd(shownPrice)}</dd></div>
    <div className="calc-row"><span className="calc-op" aria-hidden="true">−</span><dt>Hoa hồng ReFit ({pctShown}%){l.reduced && <small>Đã giảm 30% từ ngày 15</small>}</dt><dd className="num">{vnd(commission)}</dd></div>
    <div className="calc-row calc-total"><span className="calc-op" aria-hidden="true">=</span><dt>Bạn nhận được<small>Sau 7 ngày đổi trả</small></dt><dd className="num">{vnd(receive)}</dd></div>
    </dl>
    <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Giá đăng trên web <strong className="num" style={{ whiteSpace: "nowrap" }}>{vnd(listed)}</strong><span style={{ display: "block", fontSize: "13px", color: "#4F5973" }}>Đã gồm 5% phí duy trì sàn do người mua trả, không trừ vào tiền của bạn.</span></p>
    {!l.reduced && <p className="calc-get">Bán từ ngày 15: bạn nhận <span className="num">{vnd(e.lateGets)}</span> (giảm 30% hoa hồng).</p>}
    {l.reduced && <p className="calc-get">Đã cộng <span className="num">{vnd(draftOk ? e.bonus : l.bonus)}</span> giảm hoa hồng vì bán từ ngày 15.</p>}
    </div>

    {editing && (
    <form id={`edit-${l.code}`} className="edit rise" noValidate onSubmit={onSave} onKeyDown={esc(closeEdit)}>
    <label className="label" htmlFor={`q-price-${l.code}`} style={{ margin: "0" }}>Nhập giá bạn đặt mới (₫)</label>
    <input id={`q-price-${l.code}`} className="field num" inputMode="numeric" autoComplete="off" value={draft} onChange={(ev) => typePrice(ev.target.value.replace(/\D/g, ""))} aria-invalid={tf(tried && !draftOk)} aria-describedby={`q-price-hint-${l.code}`} />
    {tried && !draftOk && <p className="err" role="alert" style={{ margin: "0" }}>{priceError(n)}</p>}
    <p id={`q-price-hint-${l.code}`} className="hint" style={{ margin: "0" }}>{isLive ? "Điều chỉnh giá không đặt lại đồng hồ cam kết bán trong 14 ngày." : "Khi đổi giá, hoa hồng ReFit, số tiền bạn nhận và giá đăng sẽ tự tính lại ngay."}</p>
    <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}><button type="submit" className="btn btn-ink" disabled={save.isPending}>Lưu giá mới</button><button type="button" className="btn btn-ghost" onClick={closeEdit}>Hủy sửa</button></div>
    </form>
    )}

    {!editing && (l.actions.includes("accept") || l.actions.includes("reprice") || l.actions.includes("withdraw")) && (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
    {isFee && <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Đồng hồ cam kết bán trong 14 ngày bắt đầu khi bạn bấm “Đồng ý &amp; đăng bán” (ngày 1 là hôm nay, {date(today)}).</p>}
    <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
    {l.actions.includes("accept") && <button type="button" className="btn btn-ink btn-lg" onClick={() => accept.mutate(l.code)} disabled={accept.isPending}>Đồng ý &amp; đăng bán</button>}
    {l.actions.includes("reprice") && <button type="button" ref={editBtn} className={`btn btn-ghost ${isFee ? "btn-lg" : ""}`} onClick={openEdit}>Sửa giá</button>}
    </div>
    {l.actions.includes("withdraw") && (asking ? (
    <div className="confirm rise" role="alertdialog" aria-labelledby={`dc-${l.code}`} onKeyDown={esc(keep)}>
    <p id={`dc-${l.code}`} style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Bấm thêm một lần nữa để {isFee ? "hủy đăng bán" : "rút tin"} món {l.code}. Bạn không mất phí nào.</p>
    <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}><button type="button" id={`dc-btn-${l.code}`} className="btn btn-danger" onClick={() => drop.mutate(l.code)} disabled={drop.isPending}>Xác nhận không đăng (bấm lần 2)</button><button type="button" className="btn btn-ghost" onClick={keep}>Giữ lại</button></div>
    </div>
    ) : <button type="button" id={`ask-${l.code}`} className="btn btn-quiet" onClick={() => { setAsking(true); refocus(`dc-btn-${l.code}`); }} style={{ alignSelf: "flex-start" }}>Không đăng nữa</button>)}
    </div>
    )}
    </div>
    </article>
    {isFee && !asking && l.actions.includes("accept") && (
    <div className="m-bar"><span style={{ minWidth: "0" }}><span style={{ display: "block", fontSize: "12px", color: "#4F5973" }}>Bạn nhận</span><strong className="num" style={{ display: "block", fontSize: "19px", lineHeight: "1.2", color: "#0E1635", whiteSpace: "nowrap" }}>{vnd(receive)}</strong><span className="num" style={{ display: "block", fontSize: "12px", color: "#4F5973", whiteSpace: "nowrap" }}>Giá đăng {vnd(listed)}</span></span>{editing
    ? <button type="submit" form={`edit-${l.code}`} className="btn btn-ink" disabled={save.isPending}>Lưu giá mới</button>
    : <button type="button" className="btn btn-ink" onClick={() => accept.mutate(l.code)} disabled={accept.isPending}>Đồng ý &amp; đăng bán</button>}</div>
    )}
    </div>
  );
}

function TemPreview({ l, a, draft }: { l: Listing; a: Appointment; draft: number | null }) {
  const pill = l.stage === "fee" ? "Chờ lên sàn" : l.stage === "live" ? "Đang bán" : "Đã bán";
  return (
    <section className="wrap" aria-labelledby="tem-h" style={{ paddingTop: "24px" }}>
    <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "stretch" }}>
    <div style={{ flex: "1 1 380px", minWidth: "0", background: "#E9EEF5", borderRadius: "20px", padding: "24px", display: "flex", flexDirection: "column", gap: "14px" }}>
    <h2 id="tem-h" style={{ margin: "0", fontSize: "22px", lineHeight: "1.2", fontWeight: "800" }}>Bản xem trước Tem kiểm định QR</h2>
    <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Kiểm định viên đã dán tem này lên món. Người mua quét mã để xem hạng, lỗi đã ghi nhận và ảnh ReFit chụp, nên tin đăng chỉ ghi đúng những gì có trên tem.</p>
    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}><span style={{ fontSize: "14px", fontWeight: "800", color: "#4F5973" }}>Lỗi đã ghi nhận</span><span style={{ fontSize: "15px", fontWeight: "700", color: l.defects.length ? "#0E1635" : "#006B46" }}>{defectText(l)}.</span></div>
    <ul className="svc"><li>{CHECK}<span>Đã kiểm tra {l.checklist.length} tiêu chí</span></li><li>{CHECK}<span>Đã làm sạch</span></li><li>{CHECK}<span>Đã chụp ảnh</span></li><li>{CHECK}<span>Đã dán tem QR</span></li></ul>
    <Link className="btn btn-text" to={`/tem/${l.code}`} style={{ alignSelf: "flex-start", padding: "0", marginTop: "auto" }}>Xem trang Tem kiểm định QR</Link>
    </div>
    <div className="tem" style={{ flex: "0 1 460px", minWidth: "0", background: "#008053", borderRadius: "20px", padding: "12px" }}>
    <div style={{ background: "#FFFFFF", borderRadius: "14px", padding: "22px", display: "flex", flexDirection: "column", gap: "16px", height: "100%", boxSizing: "border-box" }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}><span style={{ fontSize: "13px", fontWeight: "800", color: "#006B46" }}>Tem kiểm định QR</span><span className="pill st-prep">{pill}</span></div>
    <div style={{ display: "flex", gap: "16px", alignItems: "flex-start" }}>
    <QrCode code={l.code} size={96} style={{ flex: "none", border: "1.5px solid #D9E0EA", borderRadius: "6px" }} />
    <div style={{ minWidth: "0" }}>{l.grade && <span className={`stamp g${l.grade}`}>Hạng {l.grade}</span>}<div style={{ fontSize: "18px", fontWeight: "800", lineHeight: "1.25", marginTop: "8px" }}>{l.title}</div><div className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{l.code}</div></div>
    </div>
    <dl style={{ margin: "0", display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "10px 16px", fontSize: "14px" }}>
    <div><dt style={{ color: "#4F5973" }}>Giá đăng</dt><dd className="num" style={{ margin: "0", fontWeight: "700", whiteSpace: "nowrap" }}>{vnd(draft ? estimate(draft).listed : l.listed_price)}</dd></div>
    <div><dt style={{ color: "#4F5973" }}>Khu vực người bán</dt><dd style={{ margin: "0", fontWeight: "700" }}>{a.district_name}</dd></div>
    <div><dt style={{ color: "#4F5973" }}>Ngày kiểm định</dt><dd className="num" style={{ margin: "0", fontWeight: "700" }}>{l.inspected_on ? date(l.inspected_on) : ""}</dd></div>
    <div><dt style={{ color: "#4F5973" }}>Kiểm định viên</dt><dd style={{ margin: "0", fontWeight: "700" }}>{a.inspector_name}</dd></div>
    <div style={{ gridColumn: "1 / -1" }}><dt style={{ color: "#4F5973" }}>Kích thước</dt><dd className="num" style={{ margin: "0", fontWeight: "700" }}>{l.size_material}</dd></div>
    <div style={{ gridColumn: "1 / -1", paddingTop: "10px", borderTop: "1.5px solid #D9E0EA" }}><dt style={{ color: "#4F5973" }}>Lỗi đã ghi nhận</dt><dd style={{ margin: "0", fontWeight: "700", color: l.defects.length ? undefined : "#006B46" }}>{defectText(l)}</dd></div>
    </dl>
    <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "14px", fontWeight: "700", color: "#006B46" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></svg>Đổi trả 7 ngày với lỗi ẩn</span>
    </div>
    </div>
    </div>
    </section>
  );
}

/** The 14-day band, dated from today because the clock starts when the seller accepts. */
function Commitment({ l, draft }: { l: Listing; draft: number | null }) {
  const today = isoDate(new Date());
  const e = estimate(draft ?? l.seller_price);
  const d14 = addDays(today, COMMIT_DAYS - 1);
  const d15 = addDays(today, COMMIT_DAYS);
  return (
    <section id="cam-ket" className="on-red" aria-labelledby="ck-h" style={{ background: "#0E1635", color: "#FFFFFF", marginTop: "56px" }}>
    <div className="wrap" style={{ paddingTop: "56px", paddingBottom: "48px", display: "flex", flexWrap: "wrap", gap: "32px 48px", alignItems: "flex-start" }}>
    <div style={{ flex: "1 1 560px", minWidth: "0", display: "flex", flexDirection: "column", gap: "20px" }}>
    <div>
    <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#2CE69B" }}>Cam kết bán trong 14 ngày</p>
    <h2 id="ck-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Lưu ý trước khi đồng ý đăng bán</h2>
    </div>
    <div style={{ background: "#FFFFFF", color: "#0E1635", borderRadius: "16px", padding: "22px 24px", display: "flex", flexDirection: "column", gap: "12px" }}>
    <div role="img" aria-label={`Ngày 1 đến 14 (${dayMonth(today)} đến ${dayMonth(d14)}) hoa hồng ${vnd(e.commission)}; từ ngày 15 (${dayMonth(d15)}) hoa hồng giảm còn ${vnd(e.lateCommission)}`} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(21, minmax(0, 1fr))", gap: "3px" }}>
    <span className="q-brk" style={{ gridColumn: "1 / 15", color: "#1E3AC8" }}>Ngày 1–14</span>
    <span className="q-brk" style={{ gridColumn: "15 / 22", color: "#006B46" }}>Từ ngày 15</span>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(21, minmax(0, 1fr))", gap: "3px" }}>
    {Array.from({ length: 21 }, (_, i) => <span key={i} className={"q-day " + (i < COMMIT_DAYS ? "d-in" : "d-late") + (i === 0 ? " d-today" : "")}></span>)}
    </div>
    <div className="q-dkey">
    <span><strong className="num">Ngày 1 · {dayMonth(today)}</strong>Hôm nay, nếu bạn đồng ý</span>
    <span style={{ textAlign: "center" }}><strong className="num">Ngày 14 · {dayMonth(d14)}</strong>Hết cam kết · hoa hồng <span className="num">{vnd(e.commission)}</span></span>
    <span style={{ textAlign: "right" }}><strong className="num">Từ ngày 15 · {dayMonth(d15)}</strong>Hoa hồng còn <span className="num">{vnd(e.lateCommission)}</span></span>
    </div>
    </div>
    <p className="calc-get">Bán từ ngày 15: bạn nhận <span className="num">{vnd(e.lateGets)}</span> thay vì <span className="num">{vnd(e.receive)}</span>. Giá đăng vẫn là <span className="num">{vnd(e.listed)}</span>.</p>
    </div>
    </div>
    <ul style={{ flex: "1 1 360px", minWidth: "0", listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "18px" }}>
    <li className="q-pt"><span className="q-pt-ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg></span><span>Đồng hồ cam kết bán trong 14 ngày bắt đầu ngay khi bạn bấm “Đồng ý &amp; đăng bán” (ngày 1 là hôm nay, {date(today)}).</span></li>
    <li className="q-pt"><span className="q-pt-ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12V7a2 2 0 0 0-2-2h-5l-9 9 7 7 9-9z"></path><circle cx="15.5" cy="8.5" r="1.5"></circle></svg></span><span>ReFit trừ hoa hồng 15% (giá đến 200.000 ₫) hoặc 20% (trên 200.000 ₫); giá đăng cộng thêm 5% phí duy trì sàn do người mua trả. Bạn không phải trả phí giao; phí này tính riêng cho người mua.</span></li>
    <li className="q-pt"><span className="q-pt-ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 5 5 19"></path><circle cx="6.5" cy="6.5" r="2.5"></circle><circle cx="17.5" cy="17.5" r="2.5"></circle></svg></span><span>Cam kết bán trong 14 ngày; nếu bán từ ngày 15, ReFit giảm 30% hoa hồng và cộng thẳng phần chênh cho bạn. Sau ngày 21, ReFit gợi ý bạn giảm giá; tin vẫn hiển thị với hoa hồng đã giảm.</span></li>
    <li className="q-pt"><span className="q-pt-ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11 12 4l9 7"></path><path d="M5 10v10h14V10"></path></svg></span><span>Trong thời gian đăng bán, bạn giữ món tại nhà ở đúng trạng thái đã chụp ảnh và có thể rút tin miễn phí trước khi có đơn.</span></li>
    <li className="q-pt"><span className="q-pt-ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h11v10H3z"></path><path d="M14 10h4l3 3v3h-7"></path><circle cx="7" cy="18" r="2"></circle><circle cx="17" cy="18" r="2"></circle></svg></span><span>Khi có người đặt mua, Giao vận sẽ hẹn giờ đến lấy hàng tại nhà bạn. Tiền bán hàng được chuyển trong 24 giờ sau khi kết thúc Đổi trả 7 ngày với lỗi ẩn.</span></li>
    </ul>
    </div>
    </section>
  );
}

/** A not-yet-inspected appointment: visit facts, reschedule, two-press cancel. */
function Visit({ a }: { a: Appointment }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState("");
  const [slot, setSlot] = useState<Slot | "">("");
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const closeForm = () => { setOpen(false); refocus("rs-btn"); };
  const keep = () => { setAsking(false); refocus("cc-ask"); };
  const move = useSellerAction(reschedule, (r) => { closeForm(); toast(`Đã đổi lịch hẹn sang ${fullDate(r.date)} · ${r.slot_hours}.`); });
  const cancel = useSellerAction(cancelAppt, () => { setAsking(false); toast(`Đã hủy lịch hẹn ${a.code}.`); });
  const today = isoDate(new Date());
  const days = [1, 2, 3].map((n) => addDays(today, n));
  const esc = (f: () => void) => (ev: KeyboardEvent) => { if (ev.key === "Escape") f(); };
  const onSave = (ev: FormEvent) => {
    ev.preventDefault();
    if (!day || !slot) { setTried(true); return; }
    if (!move.isPending) move.mutate({ code: a.code, day, slot });
  };

  if (a.status === "cancelled") {
    return (
      <section className="wrap" aria-labelledby="vc-h" style={{ paddingTop: "40px" }}>
      <div className="done-card rise" role="status">
      <span className="done-ic" aria-hidden="true" style={{ background: "#E9EEF5", color: "#2D354C" }}><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12"></path></svg></span>
      <h2 id="vc-h" style={{ margin: "0", fontSize: "clamp(26px, 2.6vw, 34px)", lineHeight: "1.15", fontWeight: "800" }}>Đã hủy lịch hẹn {a.code}</h2>
      <p style={{ margin: "0", fontSize: "17px", color: "#2D354C" }}>Kiểm định viên sẽ không ghé vào {fullDate(a.date)}. Bạn có thể đặt lịch mới bất cứ lúc nào.</p>
      <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "4px" }}><Link className="btn btn-ink btn-lg" to="/sell">Đăng bán món khác</Link><Link className="btn btn-ghost btn-lg" to="/partner">Về Kênh người bán</Link></div>
      </div>
      </section>
    );
  }

  return (
    <section className="wrap" aria-labelledby="visit-h" style={{ paddingTop: "40px" }}>
    <article className="task visit">
    <div className="task-media" style={{ padding: "24px", gap: "12px", background: "#F3ECE1" }}>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px" }}>
    {a.items.map((l) => (<Fragment key={l.code}><figure><div className="pic" style={{ aspectRatio: "4 / 3", borderRadius: "12px" }}><img alt={`${l.title}, ảnh người bán gửi khi đặt lịch ${a.code}`} src={imageUrl(l.photo_ids[0])} /></div><figcaption style={{ color: "#2D354C" }}>{l.title}</figcaption></figure></Fragment>))}
    </div>
    <p style={{ margin: "0", fontSize: "13px", color: "#2D354C" }}>Ảnh bạn đã gửi · Danh sách món đăng ký ({a.items.length} món)</p>
    <div style={{ marginTop: "12px", paddingTop: "20px", borderTop: "1.5px solid rgba(14,22,53,.12)", display: "flex", flexDirection: "column", gap: "12px" }}><h3 style={{ margin: "0", fontSize: "17px", fontWeight: "800" }}>Chuẩn bị ngắn trước khi Kiểm định viên đến</h3>
    <ul className="ticks" style={{ fontSize: "14px" }}>
    <li>{CHECK}<span>Lấy bớt đồ dùng cá nhân ra khỏi món để kiểm tra nhanh hơn.</span></li>
    <li>{CHECK}<span>Đặt món ở nơi đủ ánh sáng để Kiểm định viên làm sạch và chụp ảnh tại chỗ.</span></li>
    <li>{CHECK}<span>Không cần tự đóng gói. Đồ vẫn ở lại nhà bạn sau khi dán Tem kiểm định QR.</span></li>
    </ul>
    </div>
    </div>
    <div className="task-body">
    <h2 id="visit-h" style={{ margin: "0", fontSize: "clamp(22px, 2.2vw, 28px)", lineHeight: "1.2", fontWeight: "800" }}>Thông tin buổi kiểm định</h2>
    <dl className="facts">
    <div><dt>Thời gian hẹn</dt><dd className="num">{fullDate(a.date)} · {a.slot_hours}</dd></div>
    <div><dt>Địa chỉ</dt><dd>{a.address}{a.district_name && !a.address.includes(a.district_name) ? `, ${a.district_name}` : ""}, Hà Nội</dd></div>
    <div><dt>Kiểm định viên phụ trách</dt><dd>{a.inspector_name ?? "ReFit đang xếp Kiểm định viên"}</dd></div>
    <div><dt>Món đăng ký</dt><dd>{a.items.map((l) => l.title).join(", ")}</dd></div>
    </dl>

    {open && (
    <form className="edit rise" noValidate onSubmit={onSave} onKeyDown={esc(closeForm)} aria-labelledby="rs-h">
    <h3 id="rs-h" style={{ margin: "0", fontSize: "17px", fontWeight: "800" }}>Chọn thời gian kiểm định mới</h3>
    <fieldset style={{ border: "0", margin: "0", padding: "0", minWidth: "0" }}><legend className="label">Ngày mới</legend>
    <div className="wrap-chips" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>{days.map((d) => (<Fragment key={d}><button type="button" className="chip" aria-pressed={tf(day === d)} onClick={() => setDay(d)}>{weekday(d)}, {dayMonth(d)}</button></Fragment>))}</div>
    </fieldset>
    <fieldset style={{ border: "0", margin: "0", padding: "0", minWidth: "0" }}><legend className="label">Khung giờ mới</legend>
    <div className="wrap-chips" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>{SLOT_ORDER.map((s, i) => (<Fragment key={s}><button type="button" className="chip num" aria-pressed={tf(slot === s)} onClick={() => setSlot(s)}>{SLOTS[i]}</button></Fragment>))}</div>
    </fieldset>
    {tried && (!day || !slot) && <p className="err" role="alert" style={{ margin: "0" }}>Vui lòng chọn đầy đủ ngày và khung giờ mới.</p>}
    <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}><button type="submit" className="btn btn-ink" disabled={move.isPending}>Xác nhận đổi lịch</button><button type="button" className="btn btn-ghost" onClick={closeForm}>Đóng</button></div>
    </form>
    )}

    {!open && (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
    {a.actions.includes("reschedule") && <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}><button type="button" id="rs-btn" className="btn btn-ink btn-lg" onClick={() => { setOpen(true); setTried(false); setAsking(false); setDay(""); setSlot(""); }}>Đổi lịch hẹn</button></div>}
    {a.actions.includes("cancel") && (asking ? (
    <div className="confirm rise" role="alertdialog" aria-labelledby="cc-h" onKeyDown={esc(keep)}>
    <p id="cc-h" style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Bấm lại để hủy lịch hẹn {a.code}. Hủy lịch hoàn toàn miễn phí.</p>
    <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}><button type="button" id="cc-btn" className="btn btn-danger" onClick={() => cancel.mutate(a.code)} disabled={cancel.isPending}>Xác nhận hủy lịch (bấm lần 2)</button><button type="button" className="btn btn-ghost" onClick={keep}>Giữ lại</button></div>
    </div>
    ) : <button type="button" id="cc-ask" className="btn btn-quiet" onClick={() => { setAsking(true); refocus("cc-btn"); }} style={{ alignSelf: "flex-start" }}>Hủy lịch hẹn</button>)}
    </div>
    )}
    </div>
    </article>
    </section>
  );
}

