// What each demo account opens on, shown beside the login form. The records are the seed's own.
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { api, imageUrl } from "../../api/client";
import type { components } from "../../api/schema";
import { GradeStamp } from "../../components/GradeStamp";
import { QrCode } from "../../components/QrCode";
import { StatusPill } from "../../components/StatusPill";
import { date, dayMonth, vnd } from "../../lib/format";
import type { Role, StaffRole } from "../../lib/roles";
import { ORDER_STATUS, ORDER_STEPS, type Tone } from "../../lib/status";
import { estimate, type Estimate } from "../sell/estimate";

type Tem = components["schemas"]["TemOut"];

/** Whose page the preview shows, as its title: "Kênh người bán · Trần Văn Bình". */
export const PREVIEW_OF: Record<Role, string> = {
  buyer: "Tài khoản người mua",
  seller: "Kênh người bán",
  admin: "Điều phối & phân quyền",
  ops: "Điều phối đơn & lịch hẹn",
  inspector: "Kiểm định & Tem kiểm định QR",
  courier: "Lấy hàng & giao hàng",
};

const TEM_CODE = "RF-KS-0170";
/** The seed inspects RF-KS-0170 this many days before the day it runs, and dates every other record from that day. */
const TEM_AGE = 15;
const DOW = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** The public tem of RF-KS-0170, and `day(n)`: n days after the seed ran. */
function useSeed() {
  const { data: tem } = useQuery({ queryKey: ["tem", TEM_CODE], queryFn: () => api.get<Tem>(`/tem/${TEM_CODE}`), staleTime: Infinity });
  const day = (n: number) => {
    const d = tem?.inspected_on ? new Date(`${tem.inspected_on}T00:00:00`) : new Date();
    d.setDate(d.getDate() + n + (tem?.inspected_on ? TEM_AGE : 0));
    return d;
  };
  return { tem, day, visit: `${DOW[day(2).getDay()]} ${dayMonth(day(2))}, 8:00–11:00` };
}

const Pic = ({ id, alt, sq }: { id: string; alt: string; sq?: boolean }) => <div className={sq ? "pic sq" : "pic"}><img alt={alt} src={imageUrl(id)} /></div>;
const CODE = { fontSize: "13px", fontWeight: "800" } as const;
const WRAP = { display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" } as const;
const COLUMN = { display: "flex", flexDirection: "column", gap: "12px" } as const;

/** Seller-facing breakdown: Giá bạn đặt − Hoa hồng ReFit = Bạn nhận được. */
export function FeeRows({ e }: { e: Estimate }) {
  const rows = [
    { cls: "calc-row", op: "", opCls: "calc-op none", label: "Giá bạn đặt", value: e.seller },
    { cls: "calc-row", op: "−", opCls: "calc-op", label: `Hoa hồng ReFit (${e.pct}%)`, value: e.commission },
    { cls: "calc-row calc-total", op: "=", opCls: "calc-op", label: "Bạn nhận được", value: e.receive },
  ];
  return (
    <dl className="calc-rows">
      {rows.map((r) => <div key={r.label} className={r.cls}><span className={r.opCls} aria-hidden="true">{r.op}</span><dt>{r.label}</dt><dd className="num">{vnd(r.value)}</dd></div>)}
    </dl>
  );
}

export function RolePreview({ role }: { role: Role }) {
  if (role === "buyer") return <BuyerPreview />;
  if (role === "seller") return <SellerPreview />;
  if (role === "inspector") return <InspectorPreview />;
  return <StaffPreview role={role} />;
}

function BuyerPreview() {
  const { day } = useSeed();
  const at = ORDER_STEPS.indexOf("picking");
  return (
    <div className="rise" style={COLUMN}>
      <div className="pv-card">
        <div className="row-img"><Pic id="combo-ht03" alt="Combo C-HT03 Góc học tập tối giản: bàn trắng 80 cm, ghế kim loại đen và đèn bàn" />
          <div style={{ minWidth: "0", flex: "1 1 auto" }}><div className="num" style={{ fontSize: "12px", color: "#4F5973" }}>Đơn RF2431 · đặt {dayMonth(day(0))}</div><div style={{ fontSize: "15px", fontWeight: "800", lineHeight: "1.3" }}>Combo C-HT03 Góc học tập tối giản</div><div style={{ ...WRAP, marginTop: "4px" }}><span className="num" style={{ fontSize: "17px", fontWeight: "800", color: "#1E3AC8", whiteSpace: "nowrap" }}>{vnd(1_056_000)}</span><StatusPill tone="st-done">Miễn phí giao</StatusPill><StatusPill tone="st-prep">COD</StatusPill></div></div></div>
        <ol className="trk" aria-label="Trạng thái đơn RF2431">
          {ORDER_STEPS.map((s, i) => <li key={s} className={i < at ? "done" : i === at ? "now" : ""} aria-current={i === at ? "step" : undefined}><span className="trk-dot">{i < at && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>}</span><span>{ORDER_STATUS[s].label}</span></li>)}
        </ol>
        <p style={{ margin: "0", fontSize: "13px", color: "#2D354C", display: "flex", gap: "6px", alignItems: "center" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"></path><path d="M5 18.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M15 18.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0"></path></svg><span>Giao dự kiến <strong className="num">{dayMonth(day(2))}, 13:00–16:00</strong></span></p>
      </div>
      <div className="pv-card">
        <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", alignItems: "baseline", flexWrap: "wrap" }}><span style={{ fontSize: "14px", fontWeight: "800" }}><span className="num">Đơn RF2426</span> · giao {dayMonth(day(-1))}</span><span className="num" style={{ fontSize: "13px", fontWeight: "800", color: "#006B46" }}>Còn 6 ngày đổi trả · đến {dayMonth(day(6))}</span></div>
        <div className="bar" role="img" aria-label="Đã qua 1 trong 7 ngày đổi trả"><span className="bar-fill" style={{ width: "14.3%", background: "#008053" }}></span></div>
        <div className="row-img"><Pic sq id="return-dt-1052" alt="Ngăn kéo tủ nhựa RF-TN-0219 bị kẹt ray, ảnh người mua gửi" /><div style={{ minWidth: "0" }}><div style={WRAP}><span className="num" style={CODE}>DT-1052</span><StatusPill tone="st-wait">Đang xem xét</StatusPill></div><div style={{ fontSize: "14px", marginTop: "2px" }}>RF-TN-0219 ngăn kéo kẹt ray, không kéo ra được</div><div style={{ fontSize: "12px", color: "#4F5973" }}>ReFit trả lời trong 48 giờ</div></div></div>
      </div>
    </div>
  );
}

/** Two live listings of Trần Văn Bình on the 14-day clock; the bar spans 21 days. */
const SELLER_LISTINGS = [
  { code: "RF-BH-0142", name: "Bàn học gỗ sồi 100×50", img: "listing-rf-bh-0142", price: 600_000, day: 9 },
  { code: TEM_CODE, name: "Kệ sách gỗ 4 tầng tháo lắp", img: "listing-rf-ks-0170", price: 300_000, day: 16 },
];

function SellerPreview() {
  const { day, visit } = useSeed();
  return (
    <div className="rise" style={COLUMN}>
      {SELLER_LISTINGS.map((l) => {
        const e = estimate(l.price);
        const late = l.day >= 15;
        return (
          <div key={l.code} className="pv-card">
            <div className="row-img"><Pic id={l.img} alt={`${l.name} ${l.code}, ảnh ReFit chụp tại nhà người bán`} />
              <div style={{ minWidth: "0", flex: "1 1 auto" }}><div style={WRAP}><span className="num" style={{ fontSize: "12px", color: "#4F5973" }}>{l.code}</span><StatusPill tone="st-wait">Đang bán</StatusPill></div><div style={{ fontSize: "15px", fontWeight: "800", lineHeight: "1.3" }}>{l.name}</div><div className="num" style={{ fontSize: "13px", fontWeight: "700", color: late ? "#006B46" : "#1E3AC8" }}>{late ? `Ngày ${l.day} · hoa hồng đã giảm 30%` : `Ngày ${l.day}/14`}</div></div></div>
            <div className="bar" role="img" aria-label={`Đã đăng ${l.day} ngày trong mốc 21 ngày`}><span className="bar-late"></span><span className="bar-fill" style={{ width: `${((l.day / 21) * 100).toFixed(1)}%`, background: late ? "#008053" : "#1E3AC8" }}></span></div>
            <div className="bar-scale" aria-hidden="true"><span>Ngày 1–14</span><span>Từ ngày 15 · hoa hồng −30%</span></div>
            <p className={late ? "jade" : ""} style={{ margin: "0", fontSize: "14px", fontWeight: "700" }}>{late ? `Sẽ nhận ${vnd(e.lateGets)} (thêm ${vnd(e.bonus)})` : `Sẽ nhận ${vnd(e.receive)}`}</p>
          </div>
        );
      })}
      <div className="pv-card">
        <div className="row-img"><Pic id="listing-rf-bg-0250" alt="Bàn gấp mini mặt gỗ RF-BG-0250, ảnh ReFit chụp tại nhà người bán" />
          <div style={{ minWidth: "0", flex: "1 1 auto" }}><div style={WRAP}><span className="num" style={{ fontSize: "12px", color: "#4F5973" }}>RF-BG-0250</span><StatusPill tone="st-prep">Chờ bạn đồng ý phí</StatusPill></div><div style={{ fontSize: "15px", fontWeight: "800", lineHeight: "1.3" }}>Bàn gấp mini mặt gỗ</div><div style={{ fontSize: "13px", color: "#4F5973" }}>Kiểm định {dayMonth(day(-1))} · Hạng A</div></div></div>
        <FeeRows e={estimate(180_000)} />
      </div>
      <p style={{ margin: "0", fontSize: "14px", color: "#2D354C", display: "flex", gap: "8px", alignItems: "center" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", color: "#1E3AC8" }}><rect x="4" y="5" width="16" height="16" rx="2"></rect><path d="M4 10h16M8 3v4M16 3v4"></path></svg><span>Lịch hẹn <strong className="num">LH-2415</strong>: {visit} · 2 món chờ kiểm định</span></p>
    </div>
  );
}

function InspectorPreview() {
  const { tem, visit } = useSeed();
  const facts: [string, ReactNode][] = tem ? [["Ngày kiểm định", tem.inspected_on && date(tem.inspected_on)], ["Kiểm định viên", tem.inspector_name]] : [];
  return (
    <div className="rise" style={COLUMN}>
      {tem && (
        <div style={{ background: "#008053", borderRadius: "20px", padding: "12px" }}>
          <div style={{ background: "#FFFFFF", borderRadius: "14px", padding: "18px", display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}><span style={{ fontSize: "13px", fontWeight: "800", color: "#006B46" }}>Tem kiểm định QR</span><StatusPill tone="st-wait">Đang bán</StatusPill></div>
            <div style={{ display: "flex", gap: "16px", alignItems: "flex-start" }}>
              <QrCode code={tem.code} size={96} style={{ flex: "none", border: "1.5px solid #D9E0EA", borderRadius: "6px" }} />
              <div style={{ minWidth: "0" }}>{tem.grade && <GradeStamp grade={tem.grade} />}<div style={{ fontSize: "18px", fontWeight: "800", lineHeight: "1.25", marginTop: "8px" }}>{tem.title}</div><div className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{tem.code}</div></div>
            </div>
            <dl style={{ margin: "0", display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "10px 16px", fontSize: "14px" }}>
              {facts.map(([label, value]) => <div key={label}><dt style={{ color: "#4F5973" }}>{label}</dt><dd className="num" style={{ margin: "0", fontWeight: "700" }}>{value}</dd></div>)}
              <div style={{ gridColumn: "1 / -1", paddingTop: "10px", borderTop: "1.5px solid #D9E0EA" }}><dt style={{ color: "#4F5973" }}>Lỗi đã ghi nhận</dt><dd style={{ margin: "0", fontWeight: "700" }}>{tem.defects.join("; ")}</dd></div>
            </dl>
          </div>
        </div>
      )}
      <div className="pv-card">
        <div style={{ ...WRAP, justifyContent: "space-between" }}><span style={{ fontSize: "14px", fontWeight: "800" }}>Lịch kiểm định <span className="num">LH-2415</span></span><StatusPill tone="st-prep">Chờ kiểm định</StatusPill></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "8px" }}>
          {([["seller-lh-2415-rack", "Giá treo quần áo gỗ"], ["seller-lh-2415-boxes", "Hộp đựng đồ"]] as const).map(([id, name]) => <div key={id} className="pic" style={{ aspectRatio: "4 / 3", borderRadius: "10px" }}><img alt={`${name}, ảnh người bán gửi khi đặt lịch LH-2415`} src={imageUrl(id)} /></div>)}
        </div>
        <div style={{ fontSize: "14px" }}><strong className="num">{visit}</strong> · Cầu Giấy · Giá treo quần áo gỗ, Hộp đựng đồ</div>
      </div>
    </div>
  );
}

type Dispatcher = Exclude<StaffRole, "inspector">;

function StaffPreview({ role }: { role: Dispatcher }) {
  const { day, visit } = useSeed();
  const rows: { code: string; pill: string; tone: Tone; title: string; meta: string; img: string; alt: string; courier?: true }[] = [
    { code: "LH-2415", pill: "Chờ kiểm định", tone: "st-prep", title: "Lịch hẹn kiểm định · 2 món", meta: `${visit} · Cầu Giấy`, img: "seller-lh-2415-rack", alt: "Giá treo quần áo gỗ, ảnh người bán gửi cho lịch LH-2415" },
    { code: "RF2431", pill: ORDER_STATUS.picking.label, tone: "st-ship", title: "Combo C-HT03 Góc học tập tối giản", meta: `Giao ${dayMonth(day(2))}, 13:00–16:00 · Nam Từ Liêm · COD`, img: "combo-ht03", alt: "Combo C-HT03 Góc học tập tối giản", courier: true },
    { code: "DT-1052", pill: "Đang xem xét", tone: "st-wait", title: "RF-TN-0219 ngăn kéo kẹt ray", meta: `Gửi ${dayMonth(day(0))} · trả lời trong 48 giờ`, img: "return-dt-1052", alt: "Ngăn kéo tủ nhựa RF-TN-0219 bị kẹt ray" },
    { code: TEM_CODE, pill: "Ngày 16/14", tone: "st-prep", title: "Kệ sách gỗ 4 tầng tháo lắp", meta: "Quá 14 ngày · hoa hồng đã giảm 30%", img: "listing-rf-ks-0170", alt: `Kệ sách gỗ 4 tầng tháo lắp ${TEM_CODE}` },
  ];
  return (
    <ul className="rise" style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "10px" }}>
      {rows.filter((r) => role !== "courier" || r.courier).map((r) => (
        <li key={r.code} className="pv-card"><div className="row-img"><Pic sq id={r.img} alt={r.alt} /><div style={{ minWidth: "0", flex: "1 1 auto" }}><div style={WRAP}><span className="num" style={CODE}>{r.code}</span><StatusPill tone={r.tone}>{r.pill}</StatusPill></div><div style={{ fontSize: "14px", fontWeight: "700", lineHeight: "1.3", marginTop: "2px" }}>{r.title}</div><div className="num" style={{ fontSize: "12px", color: "#4F5973" }}>{r.meta}</div></div></div></li>
      ))}
    </ul>
  );
}
