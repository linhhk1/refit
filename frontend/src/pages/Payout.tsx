import { Fragment, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { api, ApiError, imageUrl } from "../api/client";
import { StoreLayout } from "../components/StoreLayout";
import { useToast } from "../components/Toast";
import { COMMIT_DAYS, date, dayMonth, isoDate, vnd } from "../lib/format";
import { PAYOUT_DUE, PAYOUT_STATUS, type PayoutStatus } from "../lib/status";
import { download, payoutsCsv } from "./partner/statement";
import { addDays, BANK, daysBetween, useOverview, usePayouts, useSellerAction, errorText, type BankCode, type PayoutAccount } from "./partner/shared";
import { estimate } from "./sell/estimate";
import "./Payout.css";

const TITLE = "Pre-loved ReFit · Tiền bán hàng";
const FILTERS: [PayoutStatus | "all", string][] = [["all", "Tất cả"], ["held", PAYOUT_STATUS.held.label], ["paid", PAYOUT_STATUS.paid.label], ["cancelled", PAYOUT_STATUS.cancelled.label]];
const TOTAL_COLOR: Record<PayoutStatus, string> = { held: "#0E1635", paid: "#006B46", cancelled: "#B91C2E" };
const tf = (b: boolean): "true" | "false" => (b ? "true" : "false");
const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) + "%" : "0%");
const saveAccount = (body: { bank_code: BankCode; account_no: string; holder: string; password: string }) => api.put<PayoutAccount>("/me/payout-account", body);

export default function Payout() {
  const toast = useToast();
  const payouts = usePayouts();
  const overview = useOverview();
  const [filter, setFilter] = useState<PayoutStatus | "all">("all");
  const [open, setOpen] = useState("");
  const [howOpen, setHowOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [tried, setTried] = useState(false);
  const [fBank, setFBank] = useState<BankCode | "">("");
  const [fNo, setFNo] = useState("");
  const [fName, setFName] = useState("");
  const [fPw, setFPw] = useState("");
  const [pwBad, setPwBad] = useState(false);
  const stripBtn = useRef<HTMLButtonElement>(null);
  const cardBtn = useRef<HTMLButtonElement>(null);
  const from = useRef<"strip" | "card">("card");
  /** Close the form and hand focus back to the button that opened it. */
  const closeEdit = () => {
    setEditing(false);
    setFPw("");
    requestAnimationFrame(() => (from.current === "strip" ? stripBtn.current : cardBtn.current)?.focus());
  };
  const refusePw = () => { setFPw(""); setPwBad(true); requestAnimationFrame(() => document.getElementById("b-pw")?.focus()); };
  const save = useSellerAction(saveAccount, () => { setSaved(true); closeEdit(); toast("Đã cập nhật tài khoản nhận tiền."); }, (e) => {
    // The other fields passed the same checks here, so a 400 is the password.
    if (e instanceof ApiError && e.status === 400) refusePw(); else toast(errorText(e), { error: true });
  });

  if (payouts.isPending) return <StoreLayout page="payout" title={TITLE}><main id="noi-dung" style={{ maxWidth: "1280px", margin: "0 auto", padding: "48px 24px 72px" }}><p role="status">Đang tải tiền bán hàng...</p></main></StoreLayout>;
  if (payouts.isError) return <StoreLayout page="payout" title={TITLE}><main id="noi-dung" style={{ maxWidth: "1280px", margin: "0 auto", padding: "48px 24px 72px" }}><p role="alert" className="err">Không tải được tiền bán hàng. Vui lòng thử lại.</p><button type="button" className="btn btn-ghost" onClick={() => void payouts.refetch()}>Thử lại</button></main></StoreLayout>;

  const { summary, account, payouts: all } = payouts.data;
  const listings = overview.data?.listings ?? [];
  const today = isoDate(new Date());
  const year = today.slice(0, 4);
  const month = today.slice(0, 7);
  const acct = account ? `${BANK[account.bank_code]} •••• ${account.last4}` : "";

  const rows = all.map((p) => {
    const l = listings.find((x) => x.code === p.listing_code);
    const e = estimate(p.seller_price);
    // p.commission is what ReFit keeps; from day 15 it is the full commission less the bonus paid back.
    const fullCommission = p.commission + p.bonus;
    const listed = l?.listed_price ?? e.listed;
    const deliveredOn = l?.delivered_on ?? addDays(p.release_on, -8);
    const returnUntil = l?.return_until ?? addDays(p.release_on, -1);
    const view = p.status === "held" && p.due ? PAYOUT_DUE : PAYOUT_STATUS[p.status];
    const info =
      p.status === "paid" ? [`Ngày chuyển khoản: ${p.paid_at ? date(p.paid_at) : ""}`, ...(p.paid_to ? [`Tài khoản nhận: ${BANK[p.paid_to.bank_code]} •••• ${p.paid_to.last4} (${p.paid_to.holder})`] : []), ...(p.bank_ref ? [`Mã giao dịch: ${p.bank_ref}`] : []), `Đơn hàng ${p.order_code}`]
      : p.status === "cancelled" ? [`Khoản chi trả đã hủy vì yêu cầu đổi trả lỗi ẩn của người mua được chấp nhận${p.cancelled_at ? ` ngày ${date(p.cancelled_at)}` : ""}. Món được hoàn về cho bạn.`]
      : [`Dự kiến chuyển khoản${acct ? ` về ${acct}` : ""} trong ngày ${date(p.release_on)} (trong 24 giờ sau khi hết hạn đổi trả).`];
    info.push(`Người mua trả giá đăng ${vnd(listed)}, đã gồm 5% phí duy trì sàn; khoản này không trừ vào tiền của bạn.`);
    return { p, l, pctText: `${l?.commission_pct ?? e.pct}%`, fullCommission, listed, deliveredOn, returnUntil, view, info };
  });
  const paidRows = rows.filter((r) => r.p.status === "paid");
  const paidYear = paidRows.filter((r) => r.p.paid_at?.startsWith(year));
  const paidMonth = paidRows.filter((r) => r.p.paid_at?.startsWith(month));
  const sum = (list: typeof rows) => list.reduce((a, r) => a + r.p.amount, 0);
  const spot = rows.filter((r) => r.p.status === "held").sort((a, b) => a.p.release_on.localeCompare(b.p.release_on))[0];
  const spotLeft = spot ? Math.max(0, daysBetween(today, spot.returnUntil)) : 0;
  const spotBar = pct(7 - spotLeft, 7);
  const shown = rows.filter((r) => filter === "all" || r.p.status === filter);
  const live = listings.filter((l) => l.stage === "live");

  const digitsNo = fNo.replace(/\s/g, "");
  const bankBad = !fBank, noBad = !/^\d{6,20}$/.test(digitsNo), nameBad = !/^[A-Za-z ]+$/.test(fName.trim());
  const startEdit = (src: "strip" | "card") => {
    from.current = src;
    setEditing(true); setSaved(false); setTried(false); setFBank(""); setFNo(""); setFName(""); setFPw(""); setPwBad(false);
    requestAnimationFrame(() => document.getElementById("b-bank")?.focus());
  };
  const onSave = (e: FormEvent) => {
    e.preventDefault();
    if (bankBad || noBad || nameBad) { setTried(true); return; }
    if (!fPw) { refusePw(); return; }
    if (!save.isPending) save.mutate({ bank_code: fBank as BankCode, account_no: digitsNo, holder: fName.trim().toUpperCase(), password: fPw });
  };
  const exportCsv = () => {
    if (!shown.length) { toast("Không có dữ liệu chi trả để xuất ở bộ lọc hiện tại."); return; }
    const name = `refit-payouts-${year}.csv`;
    download(name, payoutsCsv(shown.map((r) => ({ code: r.p.code, listingCode: r.p.listing_code, title: r.p.title, deliveredOn: r.deliveredOn, returnUntil: r.returnUntil, sellerPrice: r.p.seller_price, commission: r.fullCommission, bonus: r.p.bonus, amount: r.p.amount, status: r.view.label }))));
    toast(`Đã tải xuống bảng kê tiền bán hàng (${name}).`);
  };
  const escEdit = (e: React.KeyboardEvent) => { if (e.key === "Escape") closeEdit(); };

  return (
    <StoreLayout page="payout" title={TITLE}>
      <main id="noi-dung">
      <section aria-labelledby="po-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "32px 24px 0" }}>
      <nav aria-label="Đường dẫn"><ol className="crumbs"><li><Link to="/partner">Kênh người bán</Link></li><li aria-hidden="true">/</li><li aria-current="page" style={{ color: "#0E1635", fontWeight: "700" }}>Tiền bán hàng</li></ol></nav>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between" }}>
      <div style={{ maxWidth: "760px", minWidth: "0" }}>
      <h1 id="po-h" style={{ margin: "0", fontSize: "clamp(34px, 4vw, 54px)", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.02em" }}>Tiền bán hàng</h1>
      <p style={{ margin: "10px 0 0", fontSize: "17px", color: "#4F5973" }}>Theo dõi tiền đang chờ hết hạn Đổi trả 7 ngày với lỗi ẩn và lịch sử chuyển khoản về tài khoản ngân hàng của bạn.</p>
      </div>
      <button type="button" className="btn btn-ghost po-csv" aria-label="Tải bảng kê tiền bán hàng định dạng CSV" onClick={exportCsv}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"></path></svg>Xuất file CSV</button>
      </div>
      <ul className="kpis" aria-label="Tóm tắt tiền bán hàng" style={{ listStyle: "none", margin: "28px 0 0", padding: "0", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "16px" }}>
      <li className="kpi">
      <span className="kpi-ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M3 10h18M8 3v4M16 3v4"></path></svg></span>
      <span className="kpi-l">Đã nhận năm {year}</span>
      <span className="num kpi-v" style={{ color: "#006B46" }}>{vnd(sum(paidYear))}</span>
      <span className="kpi-n">{paidYear.length ? `${paidYear.length} khoản · ${paidYear.map((r) => r.p.code).join(", ")}` : "Chưa có khoản nào"}</span>
      </li>
      <li className="kpi">
      <span className="kpi-ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"></path></svg></span>
      <span className="kpi-l">Đã nhận tháng {Number(today.slice(5, 7))}/{year}</span>
      <span className="num kpi-v">{vnd(sum(paidMonth))}</span>
      <span className="kpi-n">{paidMonth.length ? `Chuyển khoản ngày ${paidMonth.map((r) => dayMonth(r.p.paid_at!)).join(", ")}` : "Chưa có khoản nào"}</span>
      </li>
      <li className="kpi kpi-hold">
      <span className="kpi-ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg></span>
      <span className="kpi-l">Đang chờ hết hạn đổi trả</span>
      <span className="num kpi-v" style={{ color: "#2CE69B" }}>{vnd(summary.held_total)}</span>
      {spot && <div className="bar" role="img" aria-label={`Đã qua ${7 - spotLeft} trên 7 ngày đổi trả`} style={{ margin: "4px 0 2px" }}><span style={{ width: spotBar }}></span></div>}
      <span className="kpi-n">{summary.held_count ? `${summary.held_count} món${summary.next_release_on ? ` · Dự kiến chuyển ${date(summary.next_release_on)}` : ""}` : "Không có khoản nào đang chờ"}</span>
      </li>
      <li className="kpi">
      <span className="kpi-ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12V8H6a2 2 0 0 1 0-4h12v4"></path><path d="M4 6v12a2 2 0 0 0 2 2h14v-4"></path><path d="M18 12a2 2 0 0 0 0 4h4v-4z"></path></svg></span>
      <span className="kpi-l">Món đã bán</span>
      <span className="num kpi-v">{all.length} món</span>
      <div className="thumbs" aria-hidden="true">{all.map((p) => (<Fragment key={p.code}><span className="pic"><img alt="" src={imageUrl(p.image_id)} /></span></Fragment>))}</div>
      </li>
      </ul>
      <div className="bank-strip">
      <span aria-hidden="true" style={{ width: "40px", height: "40px", borderRadius: "12px", background: "#E9EEF5", color: "#1E3AC8", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18M12 3l9 5H3z"></path></svg></span>
      <span style={{ flex: "1 1 180px", minWidth: "0", display: "flex", flexDirection: "column", gap: "2px", fontSize: "14px" }}>
      {account ? (<>
      <span style={{ display: "flex", flexWrap: "wrap", gap: "4px 8px", alignItems: "center" }}><span>Nhận tiền về <strong className="num" style={{ whiteSpace: "nowrap" }}>{acct}</strong></span>{overview.data?.verified && <span className="ok"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"></path></svg>Đã xác minh</span>}</span>
      <span style={{ fontSize: "13px", color: "#4F5973" }}>Tên chủ tài khoản {account.holder}</span>
      </>) : <span style={{ fontWeight: "700", color: "#B91C2E" }}>Bạn chưa thêm tài khoản nhận tiền.</span>}
      </span>
      <button type="button" className="btn btn-ghost btn-sm" ref={stripBtn} aria-expanded={tf(editing)} aria-controls="tai-khoan" onClick={() => startEdit("strip")}>{account ? "Đổi tài khoản nhận tiền" : "Thêm tài khoản nhận tiền"}</button>
      </div>
      </section>

      <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "48px 24px 72px", display: "flex", flexWrap: "wrap", gap: "40px 32px", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 640px", minWidth: "0", display: "flex", flexDirection: "column", gap: "48px" }}>

      {spot && (
      <section aria-labelledby="next-h">
      <h2 id="next-h" style={{ margin: "0 0 16px", fontSize: "clamp(26px, 2.6vw, 34px)", lineHeight: "1.15", fontWeight: "800" }}>Khoản tiền sắp về</h2>
      <article className="card spot">
      <div className="pic"><img alt={`${spot.p.title} ${spot.p.listing_code}, ảnh ReFit chụp tại nhà người bán`} src={imageUrl(spot.p.image_id)} /></div>
      <div className="spot-body">
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 20px", alignItems: "flex-start", justifyContent: "space-between" }}>
      <div style={{ minWidth: "0", display: "flex", gap: "12px", alignItems: "flex-start" }}>
      <div className="pic spot-thumb" aria-hidden="true"><img alt="" src={imageUrl(spot.p.image_id)} /></div>
      <div style={{ minWidth: "0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 10px", alignItems: "center" }}>{spot.l?.grade && <span className={`stamp g${spot.l.grade}`}>Hạng {spot.l.grade}</span>}<span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{spot.p.listing_code} · Đơn {spot.p.order_code}</span></div>
      <h3 style={{ margin: "6px 0 0", fontSize: "22px", lineHeight: "1.25", fontWeight: "800" }}>{spot.p.title}</h3>
      </div>
      </div>
      <div className="spot-amt" style={{ textAlign: "right" }}><span style={{ display: "block", fontSize: "13px", color: "#4F5973" }}>Bạn sẽ nhận</span><span className="num" style={{ fontSize: "30px", fontWeight: "800", color: "#006B46", whiteSpace: "nowrap", lineHeight: "1.1" }}>{vnd(spot.p.amount)}</span></div>
      </div>
      <ol className="tl" aria-label={`Hành trình khoản tiền ${spot.p.listing_code}`}>
      <li className="done"><span className="tl-dot" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10"></path></svg></span><span className="sr">Đã xong: </span><strong>Đã giao</strong><span className="num">{date(spot.deliveredOn)}</span></li>
      <li className={spot.p.due ? "done" : "now"}><span className="tl-dot" aria-hidden="true">{spot.p.due && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10"></path></svg>}</span><span className="sr">{spot.p.due ? "Đã xong: " : "Đang diễn ra: "}</span><strong>Hết hạn đổi trả</strong><span className="num">{dayMonth(spot.returnUntil)}{spot.p.due ? "" : ` · còn ${spotLeft} ngày`}</span>{!spot.p.due && <div className="bar tl-bar" aria-hidden="true"><span style={{ width: spotBar }}></span></div>}</li>
      <li className={spot.p.due ? "now" : undefined}><span className="tl-dot" aria-hidden="true"></span><span className="sr">{spot.p.due ? "Đang diễn ra: " : "Sắp tới: "}</span><strong>ReFit chuyển khoản</strong><span className="num">{date(spot.p.release_on)}</span></li>
      </ol>
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", fontSize: "14px" }}><span style={{ color: "#4F5973" }}>Giá bạn đặt</span><strong className="num" style={{ whiteSpace: "nowrap" }}>{vnd(spot.p.seller_price)}</strong></div>
      <div className="split" role="img" aria-label={`${vnd(spot.p.seller_price)} gồm ${vnd(spot.p.amount)} bạn nhận và ${vnd(spot.p.commission)} hoa hồng ReFit`}><span className="split-you" style={{ width: pct(spot.p.amount, spot.p.seller_price) }}></span><span className="split-fee" style={{ width: pct(spot.p.commission, spot.p.seller_price) }}></span></div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 20px" }}><span className="key"><i style={{ background: "#1E3AC8" }}></i>Bạn nhận <strong className="num">{vnd(spot.p.amount)}</strong></span><span className="key"><i style={{ background: "#65708A" }}></i>Hoa hồng ReFit ({spot.pctText}) <strong className="num">{vnd(spot.p.commission)}</strong> ({spot.p.bonus ? "đã giảm 30% vì bán từ ngày 15" : `bán trong ${COMMIT_DAYS} ngày đầu`})</span></div>
      <p style={{ margin: "0", fontSize: "13px", color: "#4F5973" }}>Người mua đã trả giá đăng <span className="num">{vnd(spot.listed)}</span>, đã gồm 5% phí duy trì sàn do người mua trả.</p>
      </div>
      <div className="tem-ref">
      <span className="tem-ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="4" width="6" height="6"></rect><rect x="14" y="4" width="6" height="6"></rect><rect x="4" y="14" width="6" height="6"></rect><path d="M14 14h2v2M20 14v6h-6"></path></svg></span>
      <span style={{ flex: "1 1 220px", minWidth: "0", fontSize: "14px", color: "#2D354C" }}>Người mua chỉ đổi trả được lỗi ẩn không có trên Tem kiểm định QR và trong ảnh.</span>
      <Link className="btn btn-text btn-sm" to={`/tem/${spot.p.listing_code}`} style={{ padding: "0 4px", minHeight: "44px", color: "#1E3AC8" }}>Xem tem {spot.p.listing_code}</Link>
      </div>
      <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>{spot.info[0]}</p>
      </div>
      </article>
      </section>
      )}

      <section aria-labelledby="hist-h">
      <h2 id="hist-h" style={{ margin: "0 0 16px", fontSize: "clamp(26px, 2.6vw, 34px)", lineHeight: "1.15", fontWeight: "800" }}>Lịch sử chi trả theo từng món</h2>
      <div className="wrap-chips" role="group" aria-label="Lọc theo trạng thái chi trả" style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "16px" }}>
      {FILTERS.map(([k, label]) => (<Fragment key={k}><button type="button" className="chip" aria-pressed={tf(filter === k)} onClick={() => setFilter(k)}>{label} <span className="num" style={{ opacity: ".75" }}>{k === "all" ? all.length : all.filter((p) => p.status === k).length}</span></button></Fragment>))}
      </div>

      {shown.length > 0 && (
      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      {shown.map((r) => {
        const id = r.p.code;
        const isOpen = open === id;
        return (
      <article key={id} className="card prow" aria-labelledby={`row-${id}-h`}>
      <div className="prow-top">
      <div className="pic"><img alt={`${r.p.title} ${r.p.listing_code}, ảnh ReFit chụp tại nhà người bán`} src={imageUrl(r.p.image_id)} /></div>
      <div style={{ minWidth: "0", flex: "1 1 200px", display: "flex", flexDirection: "column", gap: "4px" }}>
      <span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>Mã chi trả: <strong style={{ color: "#0E1635" }}>{r.p.code}</strong></span>
      <h3 id={`row-${id}-h`} style={{ margin: "0", fontSize: "18px", lineHeight: "1.3", fontWeight: "800" }}>{r.p.title}</h3>
      <span style={{ display: "flex", flexWrap: "wrap", gap: "6px 8px", alignItems: "center" }}><span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{r.p.listing_code}</span>{r.l?.grade && <span className={`stamp g${r.l.grade}`} style={{ fontSize: "10px", padding: "1px 6px" }}>Hạng {r.l.grade}</span>}</span>
      </div>
      <div className="prow-sum">
      <span style={{ fontSize: "12px", fontWeight: "700", color: "#4F5973" }}>Tổng nhận</span>
      <span className="num" style={{ fontSize: "22px", fontWeight: "800", lineHeight: "1.1", color: TOTAL_COLOR[r.p.status], whiteSpace: "nowrap" }}>{vnd(r.p.amount)}</span>
      <span className={`pill ${r.view.tone}`}>{r.p.status === "paid" && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"></path></svg>}{r.p.status === "held" && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>}{r.view.label}</span>
      </div>
      </div>
      <dl className="prow-dl">
      <div><dt>Ngày giao</dt><dd className="num">{date(r.deliveredOn)}</dd></div>
      <div><dt>Hết hạn đổi trả</dt><dd className="num">{date(r.returnUntil)}</dd></div>
      <div><dt>Giá bạn đặt</dt><dd className="num" style={{ whiteSpace: "nowrap" }}>{vnd(r.p.seller_price)}</dd></div>
      <div><dt>Hoa hồng ReFit</dt><dd className="num" style={{ whiteSpace: "nowrap" }}>−{vnd(r.p.commission)}</dd></div>
      </dl>
      <button type="button" className="toggle" aria-expanded={tf(isOpen)} aria-controls={`row-${id}-detail`} aria-label={`Xem chi tiết khoản chi trả ${r.p.listing_code}`} onClick={() => setOpen(isOpen ? "" : id)}>{isOpen ? "Thu gọn" : "Xem chi tiết"}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg></button>
      <div id={`row-${id}-detail`}>
      {isOpen && (
      <div className="detail rise">
      <dl className="lines" style={{ flex: "1 1 300px", minWidth: "0" }}>
      <div><dt>Giá bạn đặt</dt><dd className="num">{vnd(r.p.seller_price)}</dd></div>
      <div><dt>Hoa hồng ReFit ({r.pctText})</dt><dd className="num" style={{ color: "#4F5973" }}>−{vnd(r.fullCommission)}</dd></div>
      <div><dt>Giảm hoa hồng từ ngày 15<small>{r.p.bonus ? "Giảm 30% hoa hồng vì bán từ ngày 15" : "Bán trong 14 ngày đầu"}</small></dt><dd className="num" style={{ color: r.p.bonus ? "#006B46" : "#0E1635" }}>{r.p.bonus ? "+" : ""}{vnd(r.p.bonus)}</dd></div>
      <div className="tot"><dt>Tổng nhận</dt><dd className="num">{vnd(r.p.amount)}</dd></div>
      </dl>
      <ul className="info" style={{ flex: "1 1 260px", minWidth: "0" }}>
      {r.info.map((line, i) => (<Fragment key={i}><li><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 8h.01M11 12h1v5h1"></path></svg><span>{line}</span></li></Fragment>))}
      </ul>
      </div>
      )}
      </div>
      </article>
        );
      })}
      <p className="hint" style={{ margin: "0" }}>Nếu món bán từ ngày 15 trở đi, khoản giảm 30% hoa hồng ReFit hiện ở dòng Giảm hoa hồng từ ngày 15 và cộng trực tiếp vào Tổng nhận.</p>
      </div>
      )}

      {all.length > 0 && shown.length === 0 && (
      <div className="empty" role="status">
      <span className="empty-art" aria-hidden="true"><svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path><path d="M9 12l2 2 4-4"></path></svg></span>
      <h3 style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>Không có dòng nào ở trạng thái này</h3>
      <p style={{ margin: "0", maxWidth: "520px", fontSize: "15px", color: "#2D354C" }}>Khi đơn được chấp nhận đổi trả vì lỗi ẩn không có trên Tem kiểm định QR, Giao vận hoàn trả món về cho bạn và khoản chi trả tương ứng sẽ hủy.</p>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFilter("all")} style={{ marginTop: "6px" }}>Xem tất cả</button>
      </div>
      )}

      {all.length === 0 && (
      <div className="empty">
      <span className="empty-art" aria-hidden="true"><svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18M12 3l9 5H3z"></path></svg></span>
      <h3 style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>Chưa có khoản chi trả nào</h3>
      <p style={{ margin: "0", maxWidth: "520px", fontSize: "15px", color: "#2D354C" }}>Khi món của bạn được bán và giao cho người mua, lịch sử chi trả sẽ hiển thị tại đây.</p>
      <Link className="btn btn-ink btn-sm" to="/sell" style={{ marginTop: "6px" }}>Đăng bán món mới</Link>
      </div>
      )}
      </section>
      </div>

      <aside aria-label="Tài khoản nhận tiền, tiền dự kiến và cách ReFit trả tiền" style={{ flex: "0 1 380px", minWidth: "0", display: "flex", flexDirection: "column", gap: "20px" }}>
      <section id="tai-khoan" className={`card ${editing ? "" : "acct-quiet"}`} aria-labelledby="ac-h" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
      <h2 id="ac-h" style={{ margin: "0", fontSize: "18px", lineHeight: "1.3", fontWeight: "800" }}>Tài khoản ngân hàng nhận tiền</h2>
      {account && (
      <div className="bank">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
      <span aria-hidden="true" style={{ width: "36px", height: "36px", borderRadius: "10px", background: "#1E2A55", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18M12 3l9 5H3z"></path></svg></span>
      {overview.data?.verified && <span className="ok"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"></path></svg>Đã xác minh</span>}
      </div>
      <dl style={{ margin: "0", display: "flex", flexDirection: "column", gap: "8px" }}>
      <div><dt>Ngân hàng</dt><dd>{BANK[account.bank_code]}</dd></div>
      <div><dt>Số tài khoản</dt><dd className="num" style={{ fontSize: "20px", letterSpacing: ".1em" }}>•••• {account.last4}</dd></div>
      <div><dt>Tên chủ tài khoản</dt><dd style={{ letterSpacing: ".04em" }}>{account.holder}</dd></div>
      </dl>
      </div>
      )}
      {saved && !editing && <p className="note-ok" role="status">Đã cập nhật tài khoản nhận tiền. Các khoản chi trả tiếp theo sẽ chuyển về tài khoản mới.</p>}
      {!editing && <button type="button" className="btn btn-ghost btn-sm" ref={cardBtn} aria-expanded="false" onClick={() => startEdit("card")} style={{ alignSelf: "flex-start", minHeight: "44px" }}>{account ? "Đổi tài khoản nhận tiền" : "Thêm tài khoản nhận tiền"}</button>}
      {editing && (
      <form className="rise" aria-labelledby="ed-h" onSubmit={onSave} onKeyDown={escEdit} noValidate style={{ display: "flex", flexDirection: "column", gap: "12px", paddingTop: "14px", borderTop: "1.5px solid #E9EEF5" }}>
      <h3 id="ed-h" style={{ margin: "0", fontSize: "16px", fontWeight: "800" }}>Cập nhật tài khoản ngân hàng</h3>
      <div><label className="label" htmlFor="b-bank">Chọn ngân hàng</label><select id="b-bank" className="field" style={{ minHeight: "46px" }} value={fBank} onChange={(e) => setFBank(e.target.value as BankCode | "")} aria-invalid={tf(tried && bankBad)}><option value="">Chọn ngân hàng tại Việt Nam</option>{(Object.keys(BANK) as BankCode[]).map((b) => <option key={b} value={b}>{BANK[b]}</option>)}</select>{tried && bankBad && <p className="err" style={{ margin: "6px 0 0" }}>Vui lòng chọn ngân hàng.</p>}</div>
      <div><label className="label" htmlFor="b-no">Số tài khoản</label><input id="b-no" className="field num" inputMode="numeric" autoComplete="off" placeholder="Nhập chính xác số tài khoản" value={fNo} onChange={(e) => setFNo(e.target.value)} aria-invalid={tf(tried && noBad)} />{tried && noBad && <p className="err" style={{ margin: "6px 0 0" }}>Số tài khoản chỉ gồm chữ số và dài từ 6 đến 20 ký tự.</p>}</div>
      <div><label className="label" htmlFor="b-name">Tên chủ tài khoản (in hoa, không dấu)</label><input id="b-name" className="field" autoComplete="off" placeholder="Ví dụ: TRAN VAN BINH" value={fName} onChange={(e) => setFName(e.target.value)} aria-invalid={tf(tried && nameBad)} aria-describedby="b-name-hint" style={{ textTransform: "uppercase" }} /><p id="b-name-hint" className="hint" style={{ margin: "6px 0 0" }}>Tên chủ tài khoản nên trùng với tên người bán để tránh chậm đối soát.</p>{tried && nameBad && <p className="err" style={{ margin: "6px 0 0" }}>Vui lòng nhập tên chủ tài khoản in hoa không dấu.</p>}</div>
      <div><label className="label" htmlFor="b-pw">Nhập mật khẩu đăng nhập để xác nhận</label><input id="b-pw" className="field" type="password" autoComplete="current-password" value={fPw} onChange={(e) => { setFPw(e.target.value); setPwBad(false); }} aria-invalid={tf(pwBad)} aria-describedby={pwBad ? "b-pw-err" : undefined} />{pwBad && <p id="b-pw-err" className="err" role="alert" style={{ margin: "6px 0 0" }}>Mật khẩu xác nhận chưa đúng, vui lòng thử lại.</p>}</div>
      <div className="m-stack" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}><button type="submit" className="btn btn-ink" disabled={save.isPending}>{save.isPending ? "Đang lưu..." : "Lưu tài khoản mới"}</button><button type="button" className="btn btn-ghost" onClick={closeEdit}>Hủy</button></div>
      </form>
      )}
      </section>

      {live.length > 0 && (
      <section aria-labelledby="fc-h" style={{ background: "#E9EEF5", borderRadius: "20px", padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
      <div><h2 id="fc-h" style={{ margin: "0", fontSize: "18px", lineHeight: "1.3", fontWeight: "800" }}>Tiền dự kiến từ món đang bán</h2><p style={{ margin: "4px 0 0", fontSize: "14px", color: "#4F5973" }}>Cam kết bán trong 14 ngày; nếu bán từ ngày 15, ReFit giảm 30% hoa hồng và cộng thẳng phần chênh cho bạn.</p></div>
      <ul className="fc">
      {live.map((l) => {
        const day = l.day ?? 0;
        return (
      <li key={l.code}>
      <span className="pic"><img alt={`${l.title} ${l.code}`} src={imageUrl(l.refit_photo_ids[0])} /></span>
      <div style={{ flex: "1 1 auto", minWidth: "0", display: "flex", flexDirection: "column", gap: "6px" }}>
      <strong style={{ fontSize: "14px", lineHeight: "1.3" }}>{l.title}</strong>
      <div className="bar" role="img" aria-label={l.reduced ? `Ngày ${day}, đã qua 14 ngày cam kết` : `Ngày ${day} trên 14 ngày cam kết`}><span style={l.reduced ? { width: "100%", background: "#008053" } : { width: pct(day, COMMIT_DAYS) }}></span></div>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "2px 8px", fontSize: "13px" }}><span className="num" style={{ color: "#4F5973" }}>{l.reduced ? `Ngày ${day} · hoa hồng đã giảm 30%` : `Ngày ${day}/${COMMIT_DAYS}`}</span><span>Sẽ nhận <strong className="num" style={{ whiteSpace: "nowrap" }}>{vnd(l.seller_gets)}</strong></span></div>
      {l.bonus > 0 && <span style={{ alignSelf: "flex-start", padding: "3px 9px", borderRadius: "8px", background: "#E3F9EF", color: "#005236", fontSize: "13px", fontWeight: "700", whiteSpace: "nowrap" }}>+<span className="num">{vnd(l.bonus)}</span> giảm hoa hồng</span>}
      </div>
      </li>
        );
      })}
      </ul>
      <Link className="btn btn-text" to="/partner" style={{ alignSelf: "flex-start", paddingLeft: "0" }}>Xem ở Kênh người bán</Link>
      </section>
      )}

      <section className={`how ${howOpen ? "" : "how-closed"}`} aria-labelledby="how-h" style={{ background: "#E9EEF5", borderRadius: "20px", padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
      <h2 id="how-h" style={{ margin: "0", fontSize: "18px", lineHeight: "1.3", fontWeight: "800" }}>Cách ReFit trả tiền cho người bán</h2>
      <button type="button" className="toggle how-toggle" aria-expanded={tf(howOpen)} aria-controls="how-body" onClick={() => setHowOpen(!howOpen)} style={{ flex: "none" }}>{howOpen ? "Thu gọn" : "Xem"}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg></button>
      </div>
      <div id="how-body" className="how-body" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <ol className="vsteps">
      <li><span className="vs-ic" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg></span><h3>1. ReFit giữ tiền thanh toán từ người mua</h3><p>Sau khi Giao vận giao hàng thành công, tiền đơn hàng được giữ an toàn trong suốt 7 ngày để đảm bảo quyền Đổi trả 7 ngày với lỗi ẩn.</p></li>
      <li><span className="vs-ic" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"></path></svg></span><h3>2. Chuyển khoản tự động trong 24 giờ</h3><p>Hết ngày thứ 7 mà không có yêu cầu lỗi ẩn, ReFit chuyển giá bạn đặt trừ hoa hồng (cộng phần giảm 30% hoa hồng nếu bán từ ngày 15) về ngân hàng của bạn trong vòng 24 giờ.</p></li>
      <li><span className="vs-ic" aria-hidden="true" style={{ background: "#0E1635" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="4" width="6" height="6"></rect><rect x="14" y="4" width="6" height="6"></rect><rect x="4" y="14" width="6" height="6"></rect><path d="M14 14h2v2M20 14v6h-6"></path></svg></span><h3>3. Trường hợp có khiếu nại lỗi ẩn</h3><p>ReFit đối chiếu với Tem kiểm định QR và ảnh lúc kiểm định. Nếu đúng là lỗi ẩn trước khi giao, Giao vận hoàn trả món về nhà bạn và không thanh toán cho món đó.</p></li>
      </ol>
      <p style={{ margin: "0", paddingTop: "12px", borderTop: "1.5px solid #C3CEDF", fontSize: "14px", color: "#2D354C" }}>Có thắc mắc về đối soát, liên hệ <a href="mailto:hotro@refit.vn" style={{ color: "#1E3AC8", fontWeight: "700" }}>hotro@refit.vn</a> hoặc Zalo <a className="num" href="tel:02437772026" style={{ color: "#1E3AC8", fontWeight: "700" }}>0243 777 2026</a> (8:00–21:00 mỗi ngày).</p>
      <Link className="btn btn-text" to="/about#thanh-toan" style={{ alignSelf: "flex-start", paddingLeft: "0" }}>Xem chính sách thanh toán</Link>
      </div>
      </section>
      </aside>
      </div>
      </main>
    </StoreLayout>
  );
}
