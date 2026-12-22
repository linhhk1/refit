// Tab "Tin đăng và combo": items that need a staff nudge today, the open item's tem and fee panel,
// the listings table with its filters, then the combos (ComboSection). Every price, fee and day comes
// from the backend; the page only lays the numbers out.
import { useRef, useState, type Ref } from "react";
import { Link } from "react-router";
import { imageUrl } from "../../api/client";
import { GradeStamp } from "../../components/GradeStamp";
import { QrCode } from "../../components/QrCode";
import { StatusPill } from "../../components/StatusPill";
import { useToast } from "../../components/Toast";
import { COMMIT_DAYS, date, dayMonth, vnd } from "../../lib/format";
import { LISTING_STATUS } from "../../lib/status";
import ComboSection from "./ComboSection";
import { onDispatchBoard, photoIn, useAdminAppointments, useAdminListings, useParam, type S } from "./shared";
import { Chips, Empty, I, Pic, SearchBox } from "./ui";

type Listing = S["AdminListing"];

export const GROUP_NAME: Record<S["Group"], string> = { hoc_tap: "Góc học tập", sua_soan: "Góc sửa soạn", compact: "Đồ nhỏ gọn" };

const STATUS_FILTERS = {
  all: { label: "Tất cả trạng thái", test: () => true },
  live: { label: "Đang bán", test: (l: Listing) => l.status === "live" && !l.reduced },
  wait: { label: "Chờ người bán đồng ý phí", test: (l: Listing) => l.status === "inspected" },
  over: { label: "Quá 14 ngày", test: (l: Listing) => l.status === "live" && l.reduced },
  sold: { label: "Đã bán", test: (l: Listing) => l.status === "sold" },
} as const;
type StatusKey = keyof typeof STATUS_FILTERS;
const isStatusKey = (v: string): v is StatusKey => v in STATUS_FILTERS;

/** Rows shown on a phone before "Hiện thêm". */
const PHONE_ROWS = 8;
/** The day bar spans three weeks; the marker sits at day 14. */
const BAR_DAYS = 21;
const pct = (v: number) => `${Math.max(0, Math.min(100, v)).toFixed(2)}%`;

export const photoOf = (l: { refit_photo_ids: string[]; photo_ids: string[] }) => imageUrl(l.refit_photo_ids[0] ?? l.photo_ids[0]);
export const altOf = (l: { title: string; code: string }) => `${l.title} ${l.code}, ảnh ReFit chụp tại nhà người bán`;
const SMALL = { display: "block", fontSize: "12px", fontWeight: "500", color: "#65708A" } as const;
/** The user's breakdown table, in order; each key is also the cell's grid area on a phone. */
const MONEY_COLS = [
  ["sp", "Giá gốc người bán"],
  ["ship", "Phí vận chuyển (Be)"],
  ["com", "Hoa hồng"],
  ["plat", "Phí sàn 5%"],
  ["listed", "Giá đăng"],
  ["gets", "Người bán nhận"],
  ["refit", "ReFit thu"],
] as const;

function moneyCell(l: Listing, key: (typeof MONEY_COLS)[number][0]) {
  switch (key) {
    case "sp": return vnd(l.seller_price);
    case "ship": return l.trip_fee === null ? <span title="Phí chuyến Be được tính khi món được đặt">—<small style={SMALL}>Tính khi có đơn</small></span> : <>{vnd(l.trip_fee)}<small style={SMALL}>cả chuyến</small></>;
    case "com": return <>{vnd(l.base_commission)}<small style={SMALL}>{l.commission_pct}%</small></>;
    case "plat": return vnd(l.platform_fee);
    case "listed": return vnd(l.listed_price);
    case "gets": return <>{vnd(l.seller_gets)}{l.reduced && <small style={{ ...SMALL, color: "#006B46" }}>+{vnd(l.bonus)} từ ngày 15</small>}</>;
    case "refit": return <>{vnd(l.commission)}{l.reduced && <s style={SMALL}>{vnd(l.base_commission)}</s>}</>;
  }
}

const defectText = (l: Listing) => (l.defects.length ? l.defects.join("; ") : "Không có lỗi nào được ghi nhận");
const defectLine = (l: Listing) => (l.defects.length ? `Lỗi đã ghi nhận: ${defectText(l).charAt(0).toLowerCase()}${defectText(l).slice(1)}` : defectText(l));
const defectColor = (l: Listing) => (l.defects.length ? "#2D354C" : "#006B46");

function dayLabel(l: Listing) {
  if (l.status === "live" && l.day !== null) return `Ngày ${l.day}/${COMMIT_DAYS}${l.reduced ? " · tuần 3" : ""}`;
  if (l.status === "inspected") return `Chưa mở đồng hồ ${COMMIT_DAYS} ngày`;
  if (l.status === "sold") return l.return_until ? "Đã bán · chờ hết đổi trả" : "Đã bán";
  return LISTING_STATUS.staff[l.status].label;
}

function DayBar({ day, large }: { day: number; large?: boolean }) {
  return (
    <div className={`dbar${large ? " dbar-lg" : ""}`}>
      <span className="f" style={{ width: pct((Math.min(day, COMMIT_DAYS) / BAR_DAYS) * 100) }}></span>
      <span className="o" style={{ width: pct(((Math.max(0, Math.min(day, BAR_DAYS) - COMMIT_DAYS)) / BAR_DAYS) * 100) }}></span>
      <span className="m"></span>
    </div>
  );
}

export default function ListingsTab() {
  const toast = useToast();
  const { data, isError, refetch } = useAdminListings();
  const [q, setQ] = useParam("q", "");
  const [group, setGroup] = useParam("nhom", "all");
  const [grade, setGrade] = useParam("hang", "all");
  const [rawStatus, setStatus] = useParam("f", "all");
  const status: StatusKey = isStatusKey(rawStatus) ? rawStatus : "all";
  const [more, setMore] = useState(false);
  const [sel, setSel] = useState("");
  const [sent, setSent] = useState<Record<string, true>>({});
  const selRef = useRef<HTMLDivElement>(null);

  const all = (data ?? []).filter(onDispatchBoard);
  const needle = q.trim().toLowerCase();
  const shown = all.filter(
    (l) =>
      (group === "all" || l.group === group) &&
      (grade === "all" || l.grade === grade) &&
      STATUS_FILTERS[status].test(l) &&
      (!needle || `${l.code} ${l.title} ${l.seller_name} ${l.district_name}`.toLowerCase().includes(needle)),
  );
  const open = (code: string) => {
    setSel(code);
    requestAnimationFrame(() => selRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };
  const selected = all.find((l) => l.code === sel);

  // A nudge to the seller: ReFit's seller channel is outside this demo, so the page confirms and marks it sent.
  const nudge = (l: Listing) => {
    setSent((s) => ({ ...s, [l.code]: true }));
    toast(l.status === "inspected" ? `Đã gửi nhắc duyệt phí cho mã tin ${l.code}.` : l.suggest_cut ? `Đã gửi gợi ý giảm giá cho ${l.seller_name}.` : `Đã báo ${l.seller_name}: hoa hồng ${l.code} đã giảm 30%.`);
  };
  const todo = all.filter((l) => l.status === "inspected" || (l.status === "live" && l.reduced));

  return (
    <section aria-labelledby="lst-h" style={{ marginTop: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
      {todo.length > 0 && (
        <section aria-labelledby="todo-h" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <h2 id="todo-h" className="sec-h" style={{ display: "flex", alignItems: "center", gap: "10px" }}>Cần xử lý hôm nay <span className="num a-count">{todo.filter((l) => !sent[l.code]).length}</span></h2>
          <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "10px" }}>
            {todo.map((l) => <TodoRow key={l.code} l={l} sent={!!sent[l.code]} onView={() => open(l.code)} onAct={() => nudge(l)} />)}
          </ul>
        </section>
      )}

      {selected && <Detail ref={selRef} l={selected} sent={!!sent[selected.code]} onClose={() => setSel("")} onAct={() => nudge(selected)} />}

      <div className="card card-pad" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 24px", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div><h2 id="lst-h" className="sec-h">Danh sách tin đăng</h2><p className="sec-p">Mỗi tin là một món duy nhất đang đặt tại nhà người bán. Hoa hồng trừ vào tiền người bán: 15% khi giá gốc đến 200.000 ₫, 20% khi trên 200.000 ₫, không có mức tối thiểu; từ ngày 15 hoa hồng giảm 30% và phần chênh cộng cho người bán. Giá đăng cộng thêm 5% phí duy trì sàn do người mua trả. Mọi khoản làm tròn 1.000 ₫. Phí vận chuyển Be tính theo chuyến khi món được đặt.</p></div>
          <div style={{ display: "flex", gap: "14px", flexWrap: "wrap" }}><span className="key"><i style={{ background: "#1E3AC8" }}></i>Trong 14 ngày</span><span className="key"><i style={{ background: "#B91C2E" }}></i>Tuần 3 · giảm 30% hoa hồng từ ngày 15</span></div>
        </div>
        <div className="l-tools" style={{ display: "flex", flexWrap: "wrap", gap: "10px 12px", alignItems: "center" }}>
          <SearchBox label="Tìm kiếm tin đăng" value={q} onChange={setQ} placeholder="Tìm mã RF, tên món, quận" style={{ flex: "1 1 260px", maxWidth: "380px" }} />
          <label className="l-sel"><span className="sr">Nhóm đồ</span><select className="field" value={group} onChange={(ev) => setGroup(ev.target.value)}><option value="all">Tất cả nhóm</option>{Object.entries(GROUP_NAME).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="l-sel"><span className="sr">Hạng</span><select className="field" value={grade} onChange={(ev) => setGrade(ev.target.value)}><option value="all">Tất cả hạng</option><option value="A">Hạng A</option><option value="B">Hạng B</option><option value="C">Hạng C</option></select></label>
        </div>
        <Chips label="Trạng thái" className="l-chips" value={status} onPick={setStatus} options={(Object.keys(STATUS_FILTERS) as StatusKey[]).map((k) => ({ key: k, label: STATUS_FILTERS[k].label, n: all.filter(STATUS_FILTERS[k].test).length }))} />

        {isError && <p role="alert" style={{ margin: "0" }}>Không tải được danh sách tin đăng. <button type="button" className="btn btn-text btn-sm" onClick={() => refetch()}>Thử lại</button></p>}
        {!data && !isError && <p role="status" style={{ margin: "0", color: "#4F5973" }}>Đang tải tin đăng…</p>}
        {data && shown.length > 0 && (
          <>
            <div style={{ overflowX: "auto", position: "relative" }}>
              <table className="t t-cards t-lst" style={{ minWidth: "1700px" }}>
                <thead><tr>
                  <th scope="col" style={{ width: "19%" }}>Món</th><th scope="col" style={{ width: "10%" }}>Người bán và quận</th><th scope="col" style={{ width: "4%" }}>Hạng</th>
                  {MONEY_COLS.map(([key, label]) => <th key={key} scope="col" style={{ width: "7%", textAlign: "right" }}>{label}</th>)}
                  <th scope="col" style={{ width: "9%" }}>Ngày trên sàn</th><th scope="col" style={{ width: "7%" }}>Trạng thái</th><th scope="col" style={{ width: "6%" }}><span className="sr">Thao tác</span></th>
                </tr></thead>
                <tbody>
                  {shown.map((l, i) => {
                    const badge = l.whole_set_only ? "Chỉ bán cả bộ" : l.combo_codes[0] ? `Trong combo ${l.combo_codes[0]}` : "";
                    return (
                      <tr key={l.code} data-sel={l.code === sel} data-more={i >= PHONE_ROWS && !more}>
                        <td style={{ gridArea: "item" }}><div style={{ display: "flex", gap: "12px", alignItems: "center" }}><Pic className="thumb" src={photoOf(l)} alt={altOf(l)} /><div style={{ minWidth: "0" }}>
                          <button type="button" className="row-btn" onClick={() => open(l.code)} aria-label={`Xem chi tiết và tem QR ${l.code}`}>{l.title}</button>
                          <span style={{ display: "block", fontSize: "12px", color: "#4F5973" }}><span className="num">{l.code}</span> · {GROUP_NAME[l.group]}</span>
                          <span style={{ display: "block", fontSize: "12px", color: defectColor(l) }}>{defectLine(l)}</span>
                          {badge && <span className="a-tag a-blue" style={{ marginTop: "4px" }}>{badge}</span>}
                        </div></div></td>
                        <td style={{ gridArea: "seller", fontSize: "13px" }}><strong style={{ display: "block", fontSize: "14px" }}>{l.seller_name}</strong><span style={{ display: "inline-flex", gap: "4px", alignItems: "center", color: "#4F5973" }}>{I.pin}{l.district_name}</span></td>
                        <td className="c-end" style={{ gridArea: "grade" }}>{l.grade && <GradeStamp grade={l.grade} style={{ fontSize: "11px", padding: "1px 7px" }} />}</td>
                        {MONEY_COLS.map(([key, label]) => <td key={key} className="num" data-label={label} style={{ gridArea: key, textAlign: "right", whiteSpace: "nowrap", fontWeight: key === "listed" ? "800" : undefined }}>{moneyCell(l, key)}</td>)}
                        <td data-label="Ngày trên sàn" style={{ gridArea: "day" }}><span style={{ display: "block", fontSize: "13px", fontWeight: "700", color: l.reduced ? "#B91C2E" : "#0E1635", marginBottom: "5px" }}>{dayLabel(l)}</span>{l.status === "live" && l.day !== null && <DayBar day={l.day} />}</td>
                        <td style={{ gridArea: "stat" }}><StatusPill view={LISTING_STATUS.staff[l.status]} /></td>
                        <td className="c-end" style={{ gridArea: "act", textAlign: "right" }}><button type="button" className="btn btn-text btn-sm tem-btn" onClick={() => open(l.code)} aria-label={`Xem tem QR và phí của ${l.code}`}>Xem tem QR{I.next}</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {shown.length > PHONE_ROWS && !more && <button type="button" className="btn btn-ghost l-more" onClick={() => setMore(true)}>Hiện thêm {shown.length - PHONE_ROWS} tin</button>}
          </>
        )}
        {data && shown.length === 0 && (
          <Empty icon={I.emptyTag} title="Không có tin đăng nào khớp bộ lọc" hint="Thử đổi nhóm đồ, trạng thái hoặc xóa từ khóa tìm kiếm." resetLabel="Xóa lọc" reset={() => { setQ(""); setGroup("all"); setGrade("all"); setStatus("all"); }} />
        )}
      </div>

      <ComboSection listings={all} />
    </section>
  );
}

function TodoRow({ l, sent, onView, onAct }: { l: Listing; sent: boolean; onView: () => void; onAct: () => void }) {
  const wait = l.status === "inspected";
  const why = wait
    ? `Đã kiểm định ${l.inspected_on ? dayMonth(l.inspected_on) : ""} (${l.appointment_code}). Chờ ${l.seller_name} đồng ý hoa hồng ${vnd(l.commission)} (${l.commission_pct}%) → giá đăng ${vnd(l.listed_price)}.`
    : `Hoa hồng giảm 30% còn ${vnd(l.commission)}. ${l.seller_name} nhận ${vnd(l.seller_gets)} (thêm ${vnd(l.bonus)}). ${l.suggest_cut ? "Đã quá ngày 21, nên gợi ý giảm giá." : "Gợi ý giảm giá sau ngày 21."}`;
  return (
    <li className="card todo" style={{ padding: "14px 16px", display: "flex", flexWrap: "wrap", gap: "12px 18px", alignItems: "center" }}>
      <Pic src={photoOf(l)} alt={altOf(l)} style={{ width: "64px", height: "64px", borderRadius: "10px", flex: "none" }} />
      <div className="todo-txt" style={{ flex: "1 1 320px", minWidth: "0" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", alignItems: "center" }}>
          <strong style={{ fontSize: "16px" }}>{l.title}</strong><span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{l.code}</span>
          <span className={wait ? "a-tag a-sky" : "a-tag a-red"}>{wait ? "Chờ đồng ý phí" : `Ngày ${l.day}/${COMMIT_DAYS} · tuần 3`}</span>
        </div>
        <p style={{ margin: "2px 0 0", fontSize: "14px", color: "#2D354C" }}>{why}</p>
      </div>
      <div className="todo-act" style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
        <button type="button" className="btn btn-text btn-sm" onClick={onView}>Xem tem và phí</button>
        {!sent && <button type="button" className="btn btn-ghost btn-sm" onClick={onAct} style={{ minHeight: "44px" }}>{wait ? "Nhắc duyệt phí" : l.suggest_cut ? "Gợi ý giảm giá" : "Báo người bán hoa hồng đã giảm"}</button>}
        {sent && <span role="status" style={{ display: "inline-flex", alignItems: "center", gap: "6px", minHeight: "44px", fontSize: "14px", fontWeight: "700", color: "#006B46" }}>{I.done}{wait ? "Đã nhắc qua Zalo" : "Đã báo người bán"}</span>}
      </div>
    </li>
  );
}

function Detail({ ref, l, sent, onClose, onAct }: { ref: Ref<HTMLDivElement>; l: Listing; sent: boolean; onClose: () => void; onAct: () => void }) {
  const inspector = useAdminAppointments().data?.find((a) => a.code === l.appointment_code)?.inspector_name;
  const defImg = l.defects.length ? imageUrl(photoIn(l, "defect")) : undefined;
  const live = l.status === "live" && l.day !== null;
  const comNote = l.reduced ? `${l.commission_pct}% giá gốc, giảm 30% từ ngày 15` : `${l.commission_pct}% giá gốc, trừ vào tiền người bán`;
  const w = (v: number) => pct((v / l.listed_price) * 100);
  const dayNote = live ? (l.reduced ? "Tuần 3 · giảm 30% hoa hồng từ ngày 15" : `Còn ${COMMIT_DAYS - (l.day ?? 0)} ngày trong cam kết`) : l.status === "inspected" ? "Mở khi người bán đồng ý phí" : LISTING_STATUS.staff[l.status].label;
  const getsNote = l.reduced ? ` (thêm ${vnd(l.bonus)} phần giảm hoa hồng)` : l.status === "sold" ? " sau khi hết 7 ngày đổi trả" : ` nếu bán trong ${COMMIT_DAYS} ngày`;
  const dateField = l.live_on ? { label: "Ngày lên sàn", value: date(l.live_on) } : { label: "Ngày kiểm định", value: l.inspected_on ? date(l.inspected_on) : "—" };
  const canAct = !sent && (l.status === "inspected" || (live && l.reduced));
  return (
    <div ref={ref} className="card card-pad rise" role="region" aria-label={`Chi tiết tin ${l.code}`} style={{ padding: "20px", display: "flex", flexWrap: "wrap", gap: "20px", alignItems: "stretch" }}>
      <div style={{ flex: "1 1 280px", minWidth: "0", display: "flex", flexDirection: "column", gap: "10px" }}>
        <Pic src={photoOf(l)} alt={altOf(l)} style={{ aspectRatio: "4 / 3", borderRadius: "14px" }}>{l.grade && <GradeStamp grade={l.grade} style={{ position: "absolute", top: "10px", left: "10px" }} />}</Pic>
        {defImg ? (
          <div style={{ display: "flex", gap: "10px", alignItems: "center", background: "#F2F4F3", borderRadius: "12px", padding: "8px" }}><Pic className="thumb-sq" src={defImg} alt={`Cận lỗi đã ghi nhận của ${l.code}`} /><span style={{ fontSize: "13px", color: "#2D354C" }}><strong style={{ display: "block", color: "#0E1635" }}>Ảnh cận lỗi đã ghi</strong>{defectText(l)}</span></div>
        ) : (
          <p style={{ margin: "0", fontSize: "13px", fontWeight: "700", color: defectColor(l) }}>{defectText(l)}</p>
        )}
      </div>

      <div className="tem" style={{ flex: "0 1 380px", alignSelf: "flex-start", minWidth: "0", background: "#008053", borderRadius: "20px", padding: "10px" }}>
        <div style={{ background: "#FFFFFF", borderRadius: "14px", padding: "18px", display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}><span style={{ fontSize: "13px", fontWeight: "800", color: "#006B46" }}>Tem kiểm định QR</span><StatusPill view={LISTING_STATUS.staff[l.status]} /></div>
          <div style={{ display: "flex", gap: "14px", alignItems: "flex-start" }}>
            <QrCode code={l.code} size={84} style={{ flex: "none", border: "1.5px solid #D9E0EA", borderRadius: "6px" }} />
            <div style={{ minWidth: "0" }}>{l.grade && <GradeStamp grade={l.grade} />}<div style={{ fontSize: "17px", fontWeight: "800", lineHeight: "1.25", marginTop: "8px" }}>{l.title}</div><div className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{l.code}</div></div>
          </div>
          <dl style={{ margin: "0", display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "8px 14px", fontSize: "13px" }}>
            <div><dt style={{ color: "#4F5973" }}>Giá đăng</dt><dd className="num" style={{ margin: "0", fontWeight: "700" }}>{vnd(l.listed_price)}</dd></div>
            <div><dt style={{ color: "#4F5973" }}>Khu vực người bán</dt><dd style={{ margin: "0", fontWeight: "700" }}>{l.district_name}</dd></div>
            <div><dt style={{ color: "#4F5973" }}>{dateField.label}</dt><dd className="num" style={{ margin: "0", fontWeight: "700" }}>{dateField.value}</dd></div>
            <div><dt style={{ color: "#4F5973" }}>Kiểm định viên</dt><dd style={{ margin: "0", fontWeight: "700" }}>{inspector ?? "—"}</dd></div>
            <div style={{ gridColumn: "1 / -1", paddingTop: "8px", borderTop: "1.5px solid #D9E0EA" }}><dt style={{ color: "#4F5973" }}>Lỗi đã ghi nhận</dt><dd style={{ margin: "0", fontWeight: "700", color: defectColor(l) }}>{defectText(l)}</dd></div>
          </dl>
          <Link className="btn btn-ghost btn-sm" to={`/tem/${l.code}`} style={{ marginTop: "auto" }}>Xem trang Tem kiểm định QR</Link>
        </div>
      </div>

      <div style={{ flex: "1 1 300px", minWidth: "0", display: "flex", flexDirection: "column", gap: "12px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", alignItems: "flex-start" }}>
          <div><p className="eyebrow" style={{ margin: "0" }}>Phí và giá · {l.code}</p><strong style={{ fontSize: "15px" }}>{l.seller_name} · {l.district_name}</strong></div>
          <button type="button" className="icon-btn" aria-label="Đóng chi tiết" onClick={onClose} style={{ borderColor: "transparent", flex: "none" }}>{I.close}</button>
        </div>
        <dl className="calc-rows">
          <div className="calc-row"><span className="calc-op" aria-hidden="true" style={{ background: "transparent" }}></span><dt>Giá gốc người bán<small>Người bán tự đặt</small></dt><dd className="num">{vnd(l.seller_price)}</dd></div>
          <div className="calc-row"><span className="calc-op" aria-hidden="true">+</span><dt>Phí sàn 5%<small>Phí duy trì sàn, người mua trả</small></dt><dd className="num">{vnd(l.platform_fee)}</dd></div>
          <div className="calc-row calc-total"><span className="calc-op" aria-hidden="true">=</span><dt>Giá đăng<small>Người mua trả, không đổi từ ngày 15</small></dt><dd className="num">{vnd(l.listed_price)}</dd></div>
          <div className="calc-row"><span className="calc-op" aria-hidden="true">−</span><dt>Hoa hồng ({l.commission_pct}%)<small>{comNote}</small></dt><dd className="num">{vnd(l.commission)}{l.reduced && <s>{vnd(l.base_commission)}</s>}</dd></div>
          <div className="calc-row"><span className="calc-op" aria-hidden="true" style={{ background: "transparent" }}></span><dt>Người bán nhận<small>Giá gốc trừ hoa hồng</small></dt><dd className="num">{vnd(l.seller_gets)}</dd></div>
          <div className="calc-row"><span className="calc-op" aria-hidden="true" style={{ background: "transparent" }}></span><dt>ReFit thu<small>Hoa hồng thực thu</small></dt><dd className="num">{vnd(l.commission)}</dd></div>
          <div className="calc-row"><span className="calc-op" aria-hidden="true" style={{ background: "transparent" }}></span><dt>Phí vận chuyển (Be)<small>{l.trip_fee === null ? "Tính theo chuyến khi món được đặt" : "Cả chuyến chở món này"}</small></dt><dd className="num">{l.trip_fee === null ? "—" : vnd(l.trip_fee)}</dd></div>
        </dl>
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <div className="fstack" role="img" aria-label={`Giá đăng ${vnd(l.listed_price)}: người bán nhận ${vnd(l.seller_gets)}, ReFit thu ${vnd(l.commission)}, phí sàn ${vnd(l.platform_fee)}`}>
            <span style={{ width: w(l.seller_gets - l.bonus), background: "#1E3AC8" }}></span><span style={{ width: w(l.bonus), background: "#008053" }}></span><span style={{ width: w(l.commission), background: "#2CE69B" }}></span><span style={{ width: w(l.platform_fee), background: "#8CCEE8" }}></span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px" }}><span className="key"><i style={{ background: "#1E3AC8" }}></i>Người bán nhận</span>{l.reduced && <span className="key"><i style={{ background: "#008053" }}></i>Phần giảm hoa hồng</span>}<span className="key"><i style={{ background: "#2CE69B" }}></i>ReFit thu</span><span className="key"><i style={{ background: "#8CCEE8" }}></i>Phí sàn 5%</span></div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", fontSize: "13px", fontWeight: "700" }}><span>{dayLabel(l)}</span><span style={{ color: l.reduced ? "#B91C2E" : "#0E1635" }}>{dayNote}</span></div>
          <DayBar day={live ? (l.day ?? 0) : 0} large />
          <div style={{ position: "relative", height: "18px", fontSize: "12px", fontWeight: "700", color: "#4F5973" }}><span style={{ position: "absolute", left: "0" }}>Ngày 1</span><span style={{ position: "absolute", left: "66.67%", transform: "translateX(-50%)" }}>Ngày 14</span><span style={{ position: "absolute", right: "0" }}>21</span></div>
        </div>
        <p className="gain">Người bán nhận <span className="num">{vnd(l.seller_gets)}</span>{getsNote}</p>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {canAct && <button type="button" className="btn btn-ink btn-sm" onClick={onAct}>{l.status === "inspected" ? "Nhắc duyệt phí" : l.suggest_cut ? "Gợi ý giảm giá" : "Báo người bán hoa hồng đã giảm"}</button>}
          {l.combo_codes.map((c) => <span key={c} className="a-tag a-blue">Trong combo {c}</span>)}
        </div>
      </div>
    </div>
  );
}
