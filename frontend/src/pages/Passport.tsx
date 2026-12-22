import { useQueries, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError, api, imageUrl } from "../api/client";
import { useCart } from "../api/cart";
import type { components } from "../api/schema";
import { GradeStamp } from "../components/GradeStamp";
import { temUrl } from "../components/QrCode";
import { StatusPill } from "../components/StatusPill";
import { StoreLayout } from "../components/StoreLayout";
import { TemCard } from "../components/TemCard";
import { date, dayMonth, vnd } from "../lib/format";
import { HOTLINE, HOTLINE_TEL, HOURS } from "../lib/site";
import { defectPhoto, photoName } from "../lib/photos";
import { GRADE, LISTING_STATUS, type Grade, type StatusView } from "../lib/status";
import { ReturnArea, returnPhase } from "./passport/ReturnArea";
import { journey, normalizeCode } from "./passport/tem";
import { BULKY_NOTE, shipHint } from "./cart/ship";
import "./Passport.css";

type Tem = components["schemas"]["TemOut"];
type ListingDetail = components["schemas"]["ListingDetail"];
type ComboDetail = components["schemas"]["ComboDetail"];

/** A tem the page can show: the backend only serves inspected items, so grade and date are set. */
type ShownTem = Tem & { grade: Grade; inspected_on: string };
const isShown = (t: Tem): t is ShownTem => t.grade !== null && t.inspected_on !== null;

/** The two demo tems the lookup offers: one on sale, one delivered. */
const SAMPLE_CODES = ["RF-KS-0170", "RF-GX-0236"] as const;

const temQuery = (code: string) => ({ queryKey: ["tem", code], queryFn: () => api.get<Tem>(`/tem/${code}`), retry: false });

/** The pill a buyer sees: a delivered item reads "Đã giao 12/12". */
function temStatus(t: Tem): StatusView {
  if (t.return_window) return { label: `Đã giao ${dayMonth(t.return_window.delivered_on)}`, tone: "st-done" };
  return LISTING_STATUS.buyer[t.status];
}

function sampleNote(t: Tem) {
  const w = t.return_window;
  if (!w) return temStatus(t).label;
  return w.open ? `Đã giao · còn ${w.days_left} ngày đổi trả` : "Đã giao · hết hạn đổi trả";
}

const SEARCH = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>;
const CAMERA = (size: number) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><circle cx="12" cy="13" r="3.5"></circle></svg>;
const TICK = (size: number) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>;

export default function Passport() {
  const { code: param } = useParams();
  const navigate = useNavigate();
    const code = param ? normalizeCode(param) : null;
  const tem = useQuery({ ...temQuery(code ?? ""), enabled: code !== null });
  const samples = useQueries({ queries: SAMPLE_CODES.map(temQuery) });
  const [lookOpen, setLookOpen] = useState(false);

  // A bad code, or one the backend does not know, is the not-found state.
  const missing = param && (code === null || (tem.error instanceof ApiError && tem.error.status === 404) || (tem.data && !isShown(tem.data))) ? (code ?? param.toUpperCase()) : null;
  const found = tem.data && isShown(tem.data) && !missing ? tem.data : null;

  useEffect(() => setLookOpen(false), [param]);
  const sampleTems = samples.flatMap((q) => (q.data && isShown(q.data) ? [q.data] : []));
  const go = (c: string) => void navigate(`/tem/${c}`);

  return (
    <StoreLayout page="passport" title={found ? `Pre-loved ReFit · Tem kiểm định QR ${found.code}` : "Pre-loved ReFit · Tem kiểm định QR"}>
      <main id="noi-dung">
        <section className="on-red" aria-labelledby="pp-h" style={{ background: "#0E1635", color: "#FFFFFF" }}>
          <div className={`pp-hero${found ? " slim" : ""}`} style={{ maxWidth: "1280px", margin: "0 auto" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "16px", alignItems: "stretch", minWidth: "0" }}>
              {found ? (
                <div className="pp-bar">
                  <h1 id="pp-h" style={{ margin: "0", display: "inline-flex", alignItems: "center", gap: "10px", minWidth: "0", fontSize: "18px", lineHeight: "1.3", fontWeight: "800" }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2CE69B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"></path></svg>
                    <span>Tem kiểm định QR · <span className="num" style={{ whiteSpace: "nowrap" }}>{found.code}</span></span>
                  </h1>
                  <button type="button" className="btn btn-ghost-white btn-sm" aria-expanded={lookOpen} aria-controls="pp-look" onClick={() => setLookOpen(!lookOpen)} style={{ minHeight: "44px" }}>{SEARCH}{lookOpen ? "Đóng tra cứu" : "Tra mã khác"}</button>
                </div>
              ) : (
                <>
                  <p style={{ margin: "0", fontSize: "15px", fontWeight: "800", color: "#2CE69B" }}>Mỗi món trên sàn ReFit có một tem riêng</p>
                  <h1 id="pp-h" style={{ margin: "0", fontSize: "clamp(34px, 4vw, 54px)", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.03em" }}>Tem kiểm định QR</h1>
                  <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.55", maxWidth: "600px", color: "#E9EEF5" }}>Quét mã QR dán trên sản phẩm hoặc nhập mã món để xem kết quả kiểm định, Lỗi đã ghi nhận, ảnh chụp thật và gửi yêu cầu Đổi trả 7 ngày với lỗi ẩn mà không cần đăng nhập.</p>
                </>
              )}
              {(!found || lookOpen) && <Lookup key={param ?? ""} initial={found ? "" : (param ?? "")} autoFocus={!!found} samples={sampleTems} current={found?.code} onGo={go} />}
            </div>
            {!found && (
              <div className="pp-hero-pic" style={{ position: "relative", minWidth: "0" }}>
                <div className="pic" style={{ aspectRatio: "4 / 3", borderRadius: "20px" }}><img alt="Người mua dùng điện thoại quét mã QR trên tem dán ở món đồ" src={imageUrl("site-qr-scan")} /></div>
                <div style={{ position: "absolute", left: "16px", bottom: "16px", right: "16px", display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  <span style={CHIP}><span style={{ ...CHIP_DOT, background: "#008053" }}>{TICK(14)}</span>10 tiêu chí kiểm định tại nhà</span>
                  <span style={CHIP}><span style={{ ...CHIP_DOT, background: "#1E3AC8" }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></svg></span>Đổi trả 7 ngày với lỗi ẩn</span>
                </div>
              </div>
            )}
          </div>
        </section>

        {found && <Found tem={found} />}
        {code !== null && tem.isPending && (
          <section className="sec" style={{ padding: "40px 24px" }}><p role="status" style={{ margin: "0", color: "#4F5973" }}>Đang tải Tem kiểm định QR…</p></section>
        )}
        {tem.isError && !missing && (
          <section className="sec" style={{ paddingTop: "40px" }}>
            <div role="alert" className="card" style={{ display: "flex", flexWrap: "wrap", gap: "12px 24px", alignItems: "center", justifyContent: "space-between" }}>
              <p style={{ margin: "0", fontSize: "15px" }}>Chưa tải được tem. Vui lòng kiểm tra kết nối và thử lại.</p>
              <button type="button" className="btn btn-ghost" onClick={() => void tem.refetch()}>Thử lại</button>
            </div>
          </section>
        )}
        {missing && (
          <section className="sec" style={{ paddingTop: "40px" }}>
            <div role="alert" className="card" style={{ display: "flex", flexWrap: "wrap", gap: "18px 24px", alignItems: "center", borderColor: "#B91C2E", padding: "24px" }}>
              <span style={{ width: "64px", height: "64px", borderRadius: "16px", background: "#FDE2E6", color: "#B91C2E", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><path d="M14 14h2M20 14v2M14 18v3M18 18h3v3"></path></svg></span>
              <div style={{ flex: "1 1 360px", minWidth: "0" }}>
                <h2 style={{ margin: "0", fontSize: "22px", fontWeight: "800", lineHeight: "1.25" }}>Không tìm thấy mã tem <span className="num">{missing}</span></h2>
                <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#2D354C" }}>Vui lòng kiểm tra lại các ký tự in dưới mã QR trên sản phẩm (dạng RF-XX-0000). Nếu cần hỗ trợ, gọi hoặc nhắn Zalo <a className="num" href={HOTLINE_TEL} style={{ color: "#1E3AC8", fontWeight: "700" }}>{HOTLINE}</a> ({HOURS}).</p>
              </div>
              <button type="button" className="btn btn-ghost" onClick={() => { void navigate("/tem"); window.setTimeout(() => document.getElementById("pp-code")?.focus()); }}>Nhập mã khác</button>
            </div>
          </section>
        )}
        {!param && <Explainer />}
        {!found && sampleTems.length > 0 && (
          <section aria-labelledby="smp-h" className="sec" style={{ paddingTop: "56px", paddingBottom: "72px" }}>
            <h2 id="smp-h" style={{ margin: "0 0 18px", fontSize: "22px", fontWeight: "800" }}>Xem nhanh tem mẫu</h2>
            <div className="smp-grid">
              {sampleTems.map((t) => (
                <div key={t.code} className="smp">
                  <div className="pic"><img alt={`${t.title} ${t.code}, ảnh ReFit chụp tại nhà người bán`} src={imageUrl(t.photo_ids[0])} /></div>
                  <div className="smp-body" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: "8px", alignItems: "flex-start", minWidth: "0" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 10px", alignItems: "center" }}><GradeStamp grade={t.grade} /><StatusPill view={temStatus(t)} /></div>
                    <strong style={{ fontSize: "17px", lineHeight: "1.3" }}>{t.title}</strong>
                    <span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{t.code} · {t.return_window ? `Đơn ${t.return_window.order_code}` : `Người bán ở ${t.district_name}`}</span>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(t.code)} style={{ marginTop: "auto" }}>Mở tem này</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </StoreLayout>
  );
}

const CHIP = { display: "inline-flex", alignItems: "center", gap: "8px", background: "#FFFFFF", color: "#0E1635", borderRadius: "999px", padding: "6px 14px 6px 8px", fontSize: "13px", fontWeight: "700" } as const;
const CHIP_DOT = { width: "26px", height: "26px", borderRadius: "999px", color: "#FFFFFF", display: "inline-flex", alignItems: "center", justifyContent: "center" } as const;

/** The code box: a valid code opens /tem/<code>; the sample buttons open the demo tems. */
function Lookup({ initial, autoFocus, samples, current, onGo }: { initial: string; autoFocus: boolean; samples: readonly ShownTem[]; current: string | undefined; onGo: (code: string) => void }) {
  const [query, setQuery] = useState(initial);
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);

  function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!query.trim()) return setErr("Vui lòng nhập mã món in trên Tem kiểm định QR.");
    const c = normalizeCode(query);
    if (!c) return setErr("Mã món thường có dạng RF-XX-0000 (ví dụ: RF-KS-0170). Vui lòng kiểm tra lại.");
    onGo(c);
  }

  return (
    <form id="pp-look" className="pp-look" onSubmit={submit} noValidate aria-label="Tra cứu Tem kiểm định QR">
      <div>
        <label className="label" htmlFor="pp-code">Mã món trên tem</label>
        <div className="pp-look-row" style={{ display: "flex", gap: "8px" }}>
          <input ref={input} id="pp-code" className="field num" value={query} onChange={(ev) => { setQuery(ev.target.value); setErr(""); }} placeholder="Ví dụ: RF-KS-0170 hoặc RF-GX-0236" aria-invalid={!!err} aria-describedby="pp-code-err" autoComplete="off" style={{ textTransform: "uppercase" }} />
          <button type="submit" className="btn btn-ink pp-go">{SEARCH}Tra cứu tem</button>
        </div>
        <div id="pp-code-err" aria-live="polite">{err && <div className="err">{err}</div>}</div>
      </div>
      {samples.length > 0 && (
        <div>
          <p style={{ margin: "0 0 8px", fontSize: "13px", fontWeight: "700", color: "#4F5973" }}>Xem nhanh tem mẫu:</p>
          <div className="pp-samples">
            {samples.map((t) => (
              <button key={t.code} type="button" className="pp-sample" aria-pressed={t.code === current} onClick={() => onGo(t.code)}>
                <img alt="" src={imageUrl(t.photo_ids[0])} />
                <span style={{ display: "flex", flexDirection: "column", lineHeight: "1.25", minWidth: "0" }}><span className="num" style={{ fontSize: "14px", fontWeight: "800" }}>{t.code}</span><span style={{ fontSize: "12px", color: "#4F5973" }}>{sampleNote(t)}</span></span>
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}

/** What a tem shows, before anything is looked up. */
function Explainer() {
  const cards = [
    { img: "site-inspect", alt: "Kiểm định viên ReFit kiểm tra mối nối bàn học tại nhà người bán", title: "Kết quả 10 tiêu chí kiểm định", text: "Hạng A, B hoặc C cùng tên Kiểm định viên và ngày kiểm định thực tế tại nhà người bán." },
    { img: "site-photo", alt: "Nhân viên ReFit chụp ảnh món đồ đặt sát tường trắng tại nhà người bán", title: "Lỗi đã ghi nhận và ảnh gốc", text: "Mọi vết xước, vết ố hoặc lỗi nhỏ được liệt kê rõ ràng và chụp cận cảnh trước khi lên sàn.", example: "Ví dụ: Lỗi đã ghi nhận: ố nhẹ mặt kệ dưới." },
    { img: "site-qr-scan", alt: "Tay cầm điện thoại quét mã QR trên tem", title: "Hạn đổi trả 7 ngày với lỗi ẩn", text: "Sau khi nhận hàng, bạn có thể gửi yêu cầu đổi trả ngay trên trang này nếu phát hiện lỗi ẩn không có trên tem." },
  ];
  return (
    <section aria-labelledby="ex-h" className="sec" style={{ paddingTop: "56px" }}>
      <div style={{ marginBottom: "18px", maxWidth: "760px" }}>
        <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Trước khi tra cứu</p>
        <h2 id="ex-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Tem kiểm định QR hiển thị những gì</h2>
      </div>
      <ol className="ex-grid">
        {cards.map((c, i) => (
          <li key={c.title} className="ex">
            <div className="pic" style={{ aspectRatio: "16 / 9" }}><img alt={c.alt} src={imageUrl(c.img)} /><span className="ex-n">{i + 1}</span></div>
            <div style={{ padding: "18px", display: "flex", flexDirection: "column", gap: "6px" }}>
              <h3 style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}>{c.title}</h3>
              <p style={{ margin: "0", fontSize: "15px", color: "#4F5973" }}>{c.text}</p>
              {c.example && <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#2D354C" }}>{c.example}</p>}
              {i === 0 && <div style={{ display: "flex", gap: "8px", marginTop: "6px" }}>{(["A", "B", "C"] as const).map((g) => <GradeStamp key={g} grade={g} />)}</div>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function scrollToHash(ev: MouseEvent) {
  const a = ev.target instanceof Element ? ev.target.closest("a") : null;
  if (!a?.hash || a.pathname !== window.location.pathname) return;
  ev.preventDefault();
  document.getElementById(a.hash.slice(1))?.scrollIntoView();
}

/** The grade scale's wording on this page. */
const GRADE_NOTE = { A: "Gần như mới, không lỗi", B: "Có vết dùng nhẹ", C: "Còn dùng tốt, có lỗi nhỏ ghi trên tem" };

const CHECK_VIEW = {
  pass: { label: "Đạt", color: "#006B46", cls: "pass" },
  defect: { label: "Có lỗi đã ghi nhận", color: "#1E3AC8", cls: "def" },
  fail: { label: "Không đạt", color: "#B91C2E", cls: "def" },
  na: { label: "Không áp dụng", color: "#4F5973", cls: "na" },
} as const;

/** A looked-up tem: photos, the tem card, the journey, the checklist, then the return area or the buying path. */
function Found({ tem }: { tem: ShownTem }) {
  const [shot, setShot] = useState(0);
  const [ckOpen, setCkOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  const w = tem.return_window;
  const phase = w ? returnPhase(tem, w) : null;
  const status = temStatus(tem);
  const { title: trackTitle, steps } = journey(tem);
  const photos = tem.photo_ids.map((id, i) => ({ id, label: photoName(tem.photo_slots[i], tem.defects.length > 0) }));
  const current = photos[shot] ?? photos[0];
  const closeUp = defectPhoto(tem.photo_ids, tem.photo_slots, tem.defects.length > 0);
  const url = temUrl(tem.code);

  const rows = tem.checklist.map((r) => ({ name: r.criterion, ...CHECK_VIEW[r.result ?? "na"] }));
  const count = (cls: string) => rows.filter((r) => r.cls === cls).length;
  const nPass = count("pass"), nDef = count("def"), nNa = count("na");
  const pct = (n: number) => `${rows.length ? (n * 100) / rows.length : 0}%`;
  const defectCriteria = tem.checklist.filter((r) => r.result === "defect").map((r) => r.criterion);

  const returnLine = !w || !phase ? undefined : phase === "active" ? `Còn ${w.days_left} ngày đổi trả · đến ${dayMonth(w.return_until)}` : phase === "existing" ? "Đã có yêu cầu đổi trả · Đang xem xét" : `Đã hết hạn đổi trả · ${dayMonth(w.return_until)}`;
  const forSale = tem.status === "live";
  const link = phase === "active" ? { to: "#doi-tra", label: "Gửi yêu cầu đổi trả lỗi ẩn" } : phase === "existing" ? { to: "#doi-tra", label: `Xem yêu cầu ${tem.open_return_code}`, ghost: true } : undefined;

  async function copy() {
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopied(true);
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 2400);
  }

  return (
    <>
      <section aria-labelledby="it-h" className="sec it-sec" style={{ paddingTop: "40px" }}>
        <div style={{ marginBottom: "18px", maxWidth: "760px", minWidth: "0" }}>
          <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Kết quả tra cứu · <span className="num">{tem.code}</span></p>
          <h2 id="it-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>{tem.title}</h2>
          <div className="it-meta" style={{ display: "flex", flexWrap: "wrap", gap: "8px 14px", alignItems: "center", marginTop: "12px", fontSize: "14px", color: "#2D354C" }}>
            <GradeStamp grade={tem.grade} />
            <StatusPill view={status} />
            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"></path><circle cx="12" cy="9" r="2.5"></circle></svg>{w ? `Thuộc đơn hàng ${w.order_code} · ` : ""}Người bán ở {tem.district_name}</span>
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "flex-start" }}>
          <div style={{ flex: "1 1 560px", minWidth: "0" }}>
            <div className="pic" style={{ aspectRatio: "4 / 3", borderRadius: "16px" }}>
              {current ? <img alt={`${current.label} ${tem.title} ${tem.code}, ảnh ReFit chụp tại nhà người bán`} src={imageUrl(current.id)} /> : <div className="pp-slot" style={{ fontSize: "15px" }}>{CAMERA(28)}Chưa có ảnh</div>}
              <span style={{ position: "absolute", left: "12px", bottom: "12px", background: "#0E1635", color: "#FFFFFF", fontSize: "13px", fontWeight: "700", padding: "5px 12px", borderRadius: "999px" }}>{current?.label ?? "Ảnh"} · ảnh ReFit chụp {dayMonth(tem.inspected_on)}</span>
            </div>
            {photos.length > 1 && (
              <div className="pp-thumbs" role="group" aria-label="Ảnh chụp gốc của ReFit">
                {photos.map((p, i) => (
                  <button key={p.id} type="button" className="pp-thumb" aria-pressed={i === shot} onClick={() => setShot(i)}>
                    <span className="pic" style={{ aspectRatio: "4 / 3", display: "block" }}><img alt="" src={imageUrl(p.id)} /></span>
                    <span>{p.label}</span>
                  </button>
                ))}
              </div>
            )}
            <p style={{ margin: "12px 0 0", fontSize: "14px", color: "#4F5973" }}>Ảnh chụp ngay sau khi làm sạch tại buổi kiểm định, làm căn cứ đối chiếu nếu có yêu cầu đổi trả.</p>
          </div>
          {/* The tem's "#doi-tra" link scrolls in place: a router navigation would let scroll restoration undo it. */}
          <div className="pp-side" onClickCapture={scrollToHash} style={{ flex: "0 1 440px", minWidth: "0", display: "flex", flexDirection: "column", gap: "18px" }}>
            <TemCard code={tem.code} name={tem.title} grade={tem.grade} listedPrice={tem.listed_price} district={tem.district_name} inspectedOn={tem.inspected_on} inspector={tem.inspector_name ?? "ReFit"} defects={tem.defects} size={tem.size_material} status={status} returnLine={returnLine} link={link}>
              {forSale && (
                <div style={{ display: "flex", flexDirection: "column", gap: "10px", paddingTop: "14px", borderTop: "1.5px solid #D9E0EA" }}>
                  <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Món vẫn ở nhà người bán. Khi bạn đặt mua, ReFit lấy hàng và giao tận phòng.</p>
                  <Link className="btn btn-ink" to={`/items/${tem.code}`} style={{ width: "100%" }}>Xem tin đăng và đặt mua</Link>
                  <span style={{ fontSize: "13px", color: "#4F5973" }}>Giá niêm yết đã gồm phí kiểm định, làm sạch và chụp ảnh của ReFit.</span>
                </div>
              )}
            </TemCard>
            <section aria-labelledby="sh-h" className="card share" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ minWidth: "0" }}><h2 id="sh-h" style={{ margin: "0", fontSize: "18px", fontWeight: "800", lineHeight: "1.25" }}>Chia sẻ Tem kiểm định QR này</h2><p style={{ margin: "4px 0 0", fontSize: "14px", color: "#2D354C" }}>Gửi đường dẫn cho người mua cùng hoặc lưu lại để tra cứu khi nhận hàng.</p></div>
              <div>
                <label className="label" htmlFor="sh-url">Đường dẫn tem</label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  <input id="sh-url" className="field num" readOnly value={url} style={{ flex: "1 1 200px", width: "auto", minWidth: "0" }} />
                  <button type="button" className="btn btn-ghost pp-go" onClick={() => void copy()}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"></rect><path d="M5 15V5a2 2 0 0 1 2-2h10"></path></svg>{copied ? "Đã sao chép" : "Sao chép liên kết"}</button>
                </div>
                <div role="status">{copied && <p style={{ margin: "8px 0 0", fontSize: "14px", fontWeight: "700", color: "#006B46" }}>Đã sao chép đường dẫn Tem kiểm định QR.</p>}</div>
              </div>
              <p style={{ margin: "0", fontSize: "13px", color: "#4F5973" }}>Bản in Tem kiểm định QR được Kiểm định viên dán trực tiếp lên sản phẩm trong buổi kiểm định.</p>
            </section>
          </div>
        </div>
      </section>

      <section aria-labelledby="trk-h" className="sec" style={{ paddingTop: "56px" }}>
        <div style={{ marginBottom: "18px", maxWidth: "760px" }}>
          <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Hành trình của món</p>
          <h2 id="trk-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>{trackTitle}</h2>
        </div>
        <div className="card" style={{ padding: "28px 24px" }}>
          <ol className="trk" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
            {steps.map((s, i) => (
              <li key={s.title} className={s.state} aria-current={s.state === "current" ? "step" : undefined}>
                <span className={`trk-dot ${s.state}`}>{s.state === "done" ? TICK(16) : i + 1}</span>
                <strong>{s.title}</strong><span className="when num">{s.when}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-label="Kết quả kiểm định và lỗi đã ghi nhận" className="sec" style={{ paddingTop: "24px", paddingBottom: w || tem.status === "live" ? undefined : "72px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "stretch" }}>
          <div className="card" style={{ flex: "1 1 560px" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "baseline", justifyContent: "space-between" }}>
              <h2 id="ck-h" style={{ margin: "0", fontSize: "22px", fontWeight: "800", lineHeight: "1.25" }}>Kết quả kiểm định {rows.length} tiêu chí</h2>
              <span className="num" style={{ fontSize: "15px", fontWeight: "800", color: "#006B46" }}>{nPass} đạt · {nDef} lỗi ghi trên tem</span>
            </div>
            <div className="ck-bar" role="img" aria-label={`${nPass} tiêu chí đạt, ${nDef} có lỗi đã ghi nhận, ${nNa} không áp dụng`}>
              <span style={{ width: pct(nPass), background: "#008053" }}></span><span style={{ width: pct(nDef), background: "#1E3AC8" }}></span><span style={{ width: pct(nNa), background: "#C3CEDF" }}></span>
            </div>
            <p className="ck-legend"><span><i style={{ background: "#008053" }}></i>Đạt <strong className="num">{nPass}</strong></span><span><i style={{ background: "#1E3AC8" }}></i>Có lỗi đã ghi nhận <strong className="num">{nDef}</strong></span><span><i style={{ background: "#C3CEDF" }}></i>Không áp dụng <strong className="num">{nNa}</strong></span></p>
            <button type="button" className="btn btn-ghost btn-sm m-fold-btn" aria-expanded={ckOpen} aria-controls="ck-list" onClick={() => setCkOpen(!ckOpen)}>{ckOpen ? `Thu gọn ${rows.length} tiêu chí` : `Xem chi tiết ${rows.length} tiêu chí`}</button>
            <ul id="ck-list" className={`ck-grid${ckOpen ? "" : " m-shut"}`} aria-labelledby="ck-h" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
              {rows.map((r) => (
                <li key={r.name} className={`ck ${r.cls}`}>
                  <span className={`ck-ic ${r.cls}`}>
                    {r.cls === "pass" && TICK(15)}
                    {r.cls === "def" && <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"></path></svg>}
                    {r.cls === "na" && <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M6 12h12"></path></svg>}
                  </span>
                  <span className="ck-name">{r.name}</span><span className="ck-st" style={{ color: r.color }}>{r.label}</span>
                </li>
              ))}
            </ul>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 20px", marginTop: "16px", paddingTop: "14px", borderTop: "1.5px solid #E9EEF5", fontSize: "14px", color: "#2D354C" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M3 10h18M8 3v4M16 3v4"></path></svg>Ngày kiểm định: <strong className="num">{date(tem.inspected_on)}</strong></span>
              {tem.inspector_name && <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path></svg>Kiểm định viên: <strong>{tem.inspector_name}</strong></span>}
              {tem.cleaned && <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"></path></svg>Đã làm sạch và khử mùi tại nhà người bán · không sửa kết cấu</span>}
            </div>
          </div>
          <div className="card" style={{ flex: "1 1 380px", display: "flex", flexDirection: "column", gap: "16px" }}>
            <h2 style={{ margin: "0", fontSize: "22px", fontWeight: "800", lineHeight: "1.25" }}>Lỗi đã ghi nhận</h2>
            {tem.defects.length > 0 ? (
              <div style={{ display: "flex", gap: "14px", alignItems: "flex-start" }}>
                <div className="pic" style={{ width: "132px", flex: "none", aspectRatio: "1 / 1", borderRadius: "12px" }}>
                  {closeUp ? <img alt={`Ảnh cận lỗi đã ghi nhận của ${tem.title} ${tem.code}`} src={imageUrl(closeUp)} /> : <div className="pp-slot">Ảnh cận lỗi</div>}
                </div>
                <div style={{ minWidth: "0", display: "flex", flexDirection: "column", gap: "6px" }}>
                  <span className="pill st-wait" style={{ alignSelf: "flex-start" }}>{tem.defects.length} lỗi · ghi trên tem</span>
                  <strong style={{ fontSize: "17px", lineHeight: "1.3" }}>{tem.defects.join("; ")}</strong>
                  <span style={{ fontSize: "14px", color: "#4F5973" }}>{defectCriteria.length > 0 && `Tiêu chí: ${defectCriteria.join(", ")}. `}Lỗi này đã in trên tem và được chụp trong bộ ảnh kiểm định, nên không thuộc diện đổi trả lỗi ẩn.</span>
                </div>
              </div>
            ) : (
              <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Không có lỗi nào được ghi nhận khi kiểm định.</p>
            )}
            <div>
              <p style={{ margin: "0 0 8px", fontSize: "14px", fontWeight: "700" }}>Hạng {tem.grade} · {GRADE[tem.grade].name}</p>
              <ul className="gscale" aria-label="Thang hạng kiểm định">
                {(["A", "B", "C"] as const).map((g) => <li key={g} className={g === tem.grade ? "on" : "off"}><GradeStamp grade={g} /><span>{GRADE_NOTE[g]}</span></li>)}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {w && <ReturnArea tem={tem} window={w} />}
      {tem.status === "live" && <BuyingPath tem={tem} />}
    </>
  );
}

/** "Nếu bạn mua món này": the order, pickup and return steps, and the combo the item is part of. */
function BuyingPath({ tem }: { tem: ShownTem }) {
  const listing = useQuery({ queryKey: ["listing", tem.code], queryFn: () => api.get<ListingDetail>(`/listings/${tem.code}`) });
  const comboCode = listing.data?.combos[0]?.code;
  const cart = useCart<components["schemas"]["CartOut"]>().data;
  const combo = useQuery({ queryKey: ["combo", comboCode], queryFn: () => api.get<ComboDetail>(`/combos/${comboCode}`), enabled: comboCode !== undefined });
  const steps = [
    { img: "site-seller", alt: "Món đồ chờ ở nhà người bán, đã dán tem QR", title: "Đặt mua, món được giữ cho bạn", text: "Mỗi tin là một món duy nhất. Món chỉ được giữ khi bạn đặt hàng." },
    { img: "site-photo", alt: "Nhân viên ReFit tại nhà người bán", title: "ReFit lấy hàng và giao tận phòng", text: `Lấy từ người bán ở ${tem.district_name}, mang lên phòng và lắp lại món đã tháo khi vận chuyển.` },
    { img: "site-qr-scan", alt: "Tay cầm điện thoại quét mã QR trên tem", title: "7 ngày đổi trả ngay trên trang này", text: "Quét lại tem khi nhận hàng. Gặp lỗi ẩn, gửi yêu cầu kèm ảnh mà không cần tài khoản." },
  ];
  return (
    <section aria-labelledby="buy-h" className="sec" style={{ paddingTop: "56px", paddingBottom: "72px" }}>
      <div style={{ marginBottom: "18px", maxWidth: "760px" }}>
        <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Nếu bạn mua món này</p>
        <h2 id="buy-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Lấy hàng, giao tận phòng và 7 ngày đổi trả</h2>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "stretch" }}>
        <ol className="ex-grid" style={{ flex: "1 1 640px", minWidth: "0", alignSelf: "flex-start", alignItems: "start" }}>
          {steps.map((s, i) => (
            <li key={s.title} className="ex">
              <div className="pic" style={{ aspectRatio: "16 / 9" }}><img alt={s.alt} src={imageUrl(s.img)} /><span className="ex-n">{i + 1}</span></div>
              <div style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "4px" }}><h3 style={{ margin: "0", fontSize: "16px", fontWeight: "800" }}>{s.title}</h3><p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>{s.text}</p></div>
            </li>
          ))}
        </ol>
        <div style={{ flex: "0 1 360px", minWidth: "0", display: "flex", flexDirection: "column", gap: "16px" }}>
          {combo.data && (
            <Link className="ex card-link" to={`/combos/${combo.data.code}`} style={{ textDecoration: "none", color: "#0E1635" }}>
              <div className="pic" style={{ aspectRatio: "16 / 9" }}><img alt={`Combo ${combo.data.name} ${combo.data.code}`} src={imageUrl(combo.data.image_id)} /></div>
              <div style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "6px" }}>
                <span style={{ fontSize: "13px", fontWeight: "700", color: "#4F5973" }}>Món này có trong combo <span className="num">{combo.data.code}</span></span>
                <strong style={{ fontSize: "17px", lineHeight: "1.3" }}>{combo.data.name}</strong>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "6px 12px" }}><span className="num" style={{ fontSize: "22px", fontWeight: "800", color: "#1E3AC8", whiteSpace: "nowrap" }}>{vnd(combo.data.price)}</span><span className="pill st-done">Miễn phí giao</span></div>
              </div>
            </Link>
          )}
          <div style={{ background: "#E9EEF5", borderRadius: "16px", padding: "16px 18px", display: "flex", gap: "12px", alignItems: "flex-start", fontSize: "14px" }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"></path><circle cx="7" cy="18" r="2"></circle><circle cx="17" cy="18" r="2"></circle></svg>
            <span><strong style={{ display: "block" }}>Giao hàng tận phòng tại Hà Nội</strong>{cart ? shipHint(cart.delivery_from, cart.free_delivery_from) : "Tính theo giá tham khảo xe máy Be, miễn phí với combo."}{tem.bulky && <span style={{ display: "block", marginTop: "6px", fontWeight: "700" }}>{BULKY_NOTE}</span>}<span style={{ display: "block", marginTop: "6px", color: "#2D354C" }}>ReFit giữ tiền bạn trả đến hết 7 ngày đổi trả, sau đó mới chuyển cho người bán.</span></span>
          </div>
        </div>
      </div>
    </section>
  );
}
