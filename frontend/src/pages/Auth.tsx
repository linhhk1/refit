import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import * as auth from "../api/auth";
import { CART_KEY } from "../api/cart";
import { ApiError, api, imageUrl } from "../api/client";
import type { components } from "../api/schema";
import { GradeStamp } from "../components/GradeStamp";
import { StoreLayout } from "../components/StoreLayout";
import { useToast } from "../components/Toast";
import { phone as formatPhone, vnd } from "../lib/format";
import { asRole, roleHome, type Role } from "../lib/roles";
import { DEMO_PASSWORD, DEMO_STAFF, HOTLINE, HOTLINE_TEL, HOURS, DISTRICT_NAME, type District } from "../lib/site";
import { ROLE_LABEL } from "../lib/status";
import { estimate, type Estimate } from "./sell/estimate";
import "./Auth.css";

type ApiDistrict = components["schemas"]["District"];
type ComboCard = components["schemas"]["ComboCard"];
type ListingCard = components["schemas"]["ListingCard"];
type Tab = "login" | "register";
type RegRole = "buyer" | "seller";
type RegStep = 1 | 2 | 3;
/** What the card shows. Signing in leaves the page, so only a new account reaches "done". */
type View = { kind: "form" } | { kind: "forgot" } | { kind: "done"; me: auth.Me; role: RegRole };

/** The register form's district select, in service-list order. */
const DISTRICT_OPTIONS = Object.entries(DISTRICT_NAME) as [ApiDistrict, District][];

const ICONS: Record<Role, string> = {
  buyer: "M6 7h12l-1 13H7L6 7zM9 7a3 3 0 0 1 6 0",
  seller: "M3 12V4h8l10 10-8 8L3 12zM7.5 7.5h.01",
  admin: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z",
  ops: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  inspector: "M9 3h6v3H9zM7 4.5H5V21h14V4.5h-2M9 13l2 2 4-4",
  courier: "M3 7h11v9H3zM14 10h4l3 3v3h-7M5 18.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M15 18.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0",
};

/** Seeded demo logins (backend-report.md); picking one only fills the form. */
const DEMOS: { role: Role; login: string; name: string }[] = [
  { role: "buyer", login: "0912345678", name: "Nguyễn Minh Anh" },
  { role: "seller", login: "0987654321", name: "Trần Văn Bình" },
  ...DEMO_STAFF.map((s) => ({ role: s.role, login: s.login, name: s.name })),
];

const REG: Record<RegRole, { img: string; title: string; lead: string; to: string; cta: string; to2: string; cta2: string }> = {
  buyer: { img: "site-hero", title: "Tài khoản Người mua đã sẵn sàng", lead: "Bạn có thể bắt đầu chọn Combo góc học tập, Combo góc sửa soạn hoặc Món lẻ ngay bây giờ.", to: "/", cta: "Về Trang chủ mua sắm", to2: "/account", cta2: "Xem Tài khoản của tôi" },
  seller: { img: "site-seller", title: "Tài khoản Người bán đã sẵn sàng", lead: "Vào Kênh người bán để theo dõi tin đăng, hoặc đặt lịch Đăng bán món đầu tiên tại nhà.", to: "/partner", cta: "Vào Kênh người bán", to2: "/sell", cta2: "Đăng bán món đầu tiên" },
};

const OTP_SECONDS = 60;
const SERVER_DOWN = "Không kết nối được máy chủ. Vui lòng thử lại sau.";
const detailOf = (error: ApiError) => (error.status >= 500 ? SERVER_DOWN : error.detail);

const norm = (v: string) => {
  const t = v.trim().toLowerCase();
  return t.includes("@") ? t : t.replace(/[\s.]/g, "");
};
const isPhone = (v: string) => /^0\d{9}$/.test(v);
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const pwOk = (v: string) => v.length >= 8 && /\d/.test(v) && /[a-zA-Z]/.test(v);
/** 0 empty, 1 short, 2 no mix of letters and digits, 3 ok, 4 long. */
const pwScore = (v: string) => (!v ? 0 : v.length < 8 ? 1 : !pwOk(v) ? 2 : v.length >= 12 ? 4 : 3);
/** Only a path on this site: "//host" would leave it. */
const safeNext = (next: string | null) => (next?.startsWith("/") && !next.startsWith("//") ? next : null);

const CHECK = (size: number, stroke = "3.5") => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>;
const ARROW = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>;
const BACK = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"></path></svg>;
const H2 = { margin: "0", fontSize: "24px", fontWeight: "800", lineHeight: "1.2" } as const;

function PasswordInput({ id, value, onChange, invalid, autoComplete, placeholder }: { id: string; value: string; onChange: (v: string) => void; invalid: boolean; autoComplete: string; placeholder: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div style={{ position: "relative" }}>
      <input id={id} className="field" type={shown ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid} placeholder={placeholder} autoComplete={autoComplete} style={{ paddingRight: "64px" }} />
      <button type="button" className="pw-toggle" onClick={() => setShown(!shown)} aria-label="Hiện hoặc ẩn mật khẩu" aria-pressed={shown} aria-controls={id}>{shown ? "Ẩn" : "Hiện"}</button>
    </div>
  );
}

function Err({ id, children }: { id?: string; children: ReactNode }) {
  return <div id={id} className="err">{children}</div>;
}

/** Seller-facing breakdown: Giá bạn đặt − Hoa hồng ReFit = Bạn nhận được. */
function FeeRows({ e }: { e: Estimate }) {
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

function IntroPanel({ tab, onOpenDemo }: { tab: Tab; onOpenDemo: () => void }) {
  // The floating tem: a live grade A listing with nothing recorded against it.
  const { data: listings } = useQuery({ queryKey: ["listings", { grade: "A" }], queryFn: () => api.get<ListingCard[]>("/listings?grade=A") });
  const clean = listings?.find((l) => l.defects.length === 0);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <div className="intro-fig">
        <div className="pic" style={{ aspectRatio: "16 / 10", borderRadius: "16px" }}><img alt="Phòng nhỏ ở Hà Nội với góc học tập và góc sửa soạn bằng đồ cũ đã kiểm định" src={imageUrl("site-hero")} /></div>
        {clean && (
          <div className="float-tem">
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}><GradeStamp grade="A" small>Hạng A</GradeStamp><span style={{ fontSize: "13px", fontWeight: "800", color: "#006B46" }}>Tem kiểm định QR</span></div>
            <strong style={{ fontSize: "15px", lineHeight: "1.25" }}>{clean.title}</strong>
            <span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>{clean.code} · Người bán ở {clean.district_name}</span>
            <span style={{ fontSize: "13px", fontWeight: "700", color: "#006B46" }}>Không có lỗi nào được ghi nhận</span>
          </div>
        )}
      </div>
      <ul className="facts">
        <li><strong>8 quận</strong><span>Phục vụ tại nội thành Hà Nội</span></li>
        <li><strong>10 tiêu chí</strong><span>Kiểm định tại nhà người bán trước khi đăng</span></li>
        <li><strong>15–20% hoa hồng</strong><span>Chỉ trừ vào tiền người bán khi món đã bán</span></li>
        <li><strong>14 ngày</strong><span>Cam kết bán; từ ngày 15 hoa hồng giảm 30%</span></li>
        <li><strong>Miễn phí giao</strong><span>Cho combo hoặc đơn từ 500.000 ₫; còn lại tính theo giá Be</span></li>
        <li><strong>7 ngày</strong><span>Đổi trả lỗi ẩn; ReFit giữ tiền đến hết hạn</span></li>
      </ul>
      {tab === "login"
        ? <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>Dùng một tài khoản mẫu để vào thử trang của từng vai trò. <button type="button" className="link-btn" onClick={onOpenDemo} style={{ fontSize: "14px" }}>Mở tài khoản mẫu</button></p>
        : <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>Chọn Người mua hoặc Người bán để xem các bước tiếp theo.</p>}
    </div>
  );
}

function BuyerJourney() {
  return (
    <div className="rise" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <div className="pic" style={{ aspectRatio: "16 / 9", borderRadius: "16px" }}><img alt="Người mua quét Tem kiểm định QR trên món đồ để xem hạng và lỗi đã ghi nhận" src={imageUrl("site-qr-scan")} /><span className="pill st-done" style={{ position: "absolute", left: "12px", bottom: "12px", background: "#FFFFFF" }}>Miễn phí giao cho combo và đơn từ 500.000 ₫</span></div>
      <ol className="tl pv-card" style={{ padding: "16px" }}>
        <li><strong>Chọn combo hoặc món lẻ</strong>Xem ảnh ReFit chụp, hạng và lỗi đã ghi nhận của từng món.</li>
        <li><strong>Đặt hàng, chọn ngày và khung giờ giao</strong>Thanh toán chuyển khoản QR hoặc khi nhận hàng.</li>
        <li><strong>ReFit lấy hàng từ người bán, giao tận phòng</strong>Mang lên phòng, lắp lại phần đã tháo để chở.</li>
        <li><strong>Đổi trả 7 ngày với lỗi ẩn</strong>ReFit giữ tiền đến khi hết 7 ngày rồi mới trả người bán.</li>
      </ol>
    </div>
  );
}

function SellerJourney() {
  const ex = estimate(600_000);
  return (
    <div className="rise" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <div className="pic" style={{ aspectRatio: "16 / 9", borderRadius: "16px" }}><img alt="Kiểm định viên ReFit kiểm tra mối nối bàn học tại nhà người bán" src={imageUrl("site-inspect")} /><span className="pill st-done" style={{ position: "absolute", left: "12px", bottom: "12px", background: "#FFFFFF" }}>Giữ đồ tại nhà đến khi bán</span></div>
      <ol className="tl pv-card" style={{ padding: "16px" }}>
        <li><strong>Đăng bán và chọn lịch hẹn</strong>Tên, mô tả, ảnh, kích thước và giá bạn đặt từng món, khung giờ 8:00–11:00, 13:00–16:00 hoặc 18:00–21:00.</li>
        <li><strong>ReFit xác nhận lịch</strong>Qua Zalo hoặc điện thoại.</li>
        <li><strong>Kiểm định tại nhà</strong>Kiểm tra, làm sạch, chụp ảnh và dán Tem kiểm định QR.</li>
        <li><strong>Đồng ý phí, tin lên sàn</strong>Bắt đầu tính 14 ngày cam kết từ ngày đăng.</li>
        <li><strong>Bán xong, nhận tiền</strong>ReFit lấy hàng giao người mua, chuyển tiền trong 24 giờ sau 7 ngày đổi trả.</li>
      </ol>
      <div className="pv-card">
        <p style={{ margin: "0", fontSize: "13px", fontWeight: "800", color: "#4F5973" }}>Ví dụ một món giá {vnd(ex.seller)}</p>
        <FeeRows e={ex} />
        <div className="bar" aria-hidden="true"><span className="bar-late"></span></div>
        <div className="bar-scale" aria-hidden="true"><span>Ngày 1–14</span><span>Từ ngày 15 · hoa hồng −30%</span></div>
        <p className="jade">Bán từ ngày 15: bạn nhận {vnd(ex.lateGets)} (giảm 30% hoa hồng).</p>
      </div>
    </div>
  );
}

/** Two buyable combos, one per corner, for a buyer who just signed up. */
function ComboTiles() {
  const { data } = useQuery({ queryKey: ["combos"], queryFn: () => api.get<ComboCard[]>("/combos") });
  const picks = (data ?? []).filter((c) => c.buyable).filter((c, i, all) => all.findIndex((o) => o.group === c.group) === i).slice(0, 2);
  if (!picks.length) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px", paddingTop: "16px", borderTop: "1.5px solid #E9EEF5" }}>
      <h3 style={{ margin: "0", fontSize: "16px", fontWeight: "800" }}>Hai combo đang bán cho phòng nhỏ</h3>
      <div className="ctiles" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px" }}>
        {picks.map((c) => (
          <Link key={c.code} className="ctile" to={`/combos/${c.code}`}>
            <span className="pic" style={{ display: "block", aspectRatio: "16 / 9" }}><img alt={`Combo ${c.code} ${c.name}`} src={imageUrl(c.image_id)} /></span>
            <span style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: "4px" }}>
              <strong style={{ fontSize: "15px", lineHeight: "1.3" }}>{c.name}</strong>
              <span style={{ fontSize: "13px", color: "#4F5973" }}>{c.code} · {c.item_count} món · {c.source === "refit" ? "ReFit ghép" : "Bộ của người bán"}</span>
              <span className="num" style={{ fontSize: "20px", fontWeight: "800", color: "#1E3AC8", whiteSpace: "nowrap" }}>{vnd(c.price)}</span>
              <span className="pill st-done" style={{ alignSelf: "flex-start" }}>Miễn phí giao</span>
            </span>
          </Link>
        ))}
      </div>
      <p style={{ margin: "0", fontSize: "13px", color: "#4F5973" }}>Combo được miễn phí giao; giá hiện trên thẻ là giá món, không có phí ẩn.</p>
    </div>
  );
}

function SellerAccepts() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px", paddingTop: "16px", borderTop: "1.5px solid #E9EEF5" }}>
      <h3 style={{ margin: "0", fontSize: "16px", fontWeight: "800" }}>ReFit nhận những món này</h3>
      <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px" }}>
        <li style={{ background: "#E9EEF5", borderRadius: "12px", padding: "12px 14px" }}><strong style={{ display: "block", fontSize: "15px" }}>Góc học tập</strong><span style={{ fontSize: "13px", color: "#4F5973" }}>Bàn học, bàn làm việc, ghế, đèn bàn, kệ hoặc tủ sách tháo lắp được</span></li>
        <li style={{ background: "#E9EEF5", borderRadius: "12px", padding: "12px 14px" }}><strong style={{ display: "block", fontSize: "15px" }}>Góc sửa soạn</strong><span style={{ fontSize: "13px", color: "#4F5973" }}>Giá hoặc cây treo quần áo, gương toàn thân, gương để bàn, kệ giày, ghế xếp</span></li>
        <li style={{ background: "#E9EEF5", borderRadius: "12px", padding: "12px 14px" }}><strong style={{ display: "block", fontSize: "15px" }}>Đồ nhỏ gọn</strong><span style={{ fontSize: "13px", color: "#4F5973" }}>Bàn gấp, tủ nhựa, hộc kéo nhỏ, hộp đựng đồ, móc treo</span></li>
      </ul>
      <Link className="auth-link" to="/about#tieu-chi" style={{ alignSelf: "flex-start", minHeight: "44px", display: "inline-flex", alignItems: "center" }}>Xem tiêu chí nhận đồ</Link>
    </div>
  );
}

type RegErrors = Partial<Record<"name" | "phone" | "email" | "district" | "rpw" | "rpw2" | "agree", string>>;

export default function Auth() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const tab: Tab = pathname === "/register" ? "register" : "login";
  const next = safeNext(params.get("next"));
  const search = next ? `?next=${encodeURIComponent(next)}` : "";

  const [view, setView] = useState<View>({ kind: "form" });
  const [busy, setBusy] = useState(false);

  // Login
  const [demoOpen, setDemoOpen] = useState(false);
  const [picked, setPicked] = useState<Role | null>(null);
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [remember, setRemember] = useState(true);
  const [loginErr, setLoginErr] = useState<{ id?: string; pw?: boolean; cred?: string }>({});
  const [fPhone, setFPhone] = useState("");
  const [fErr, setFErr] = useState("");
  const [fSent, setFSent] = useState("");

  // Register
  const [step, setStep] = useState<RegStep>(1);
  const [role, setRole] = useState<RegRole | null>(null);
  const [eRole, setERole] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [district, setDistrict] = useState<ApiDistrict | "">("");
  const [rpw, setRpw] = useState("");
  const [rpw2, setRpw2] = useState("");
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState<RegErrors>({});
  const [otpPhone, setOtpPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpMsg, setOtpMsg] = useState("");
  const [seconds, setSeconds] = useState(OTP_SECONDS);

  const onOtpStep = tab === "register" && step === 3 && view.kind === "form";
  useEffect(() => {
    if (!onOtpStep || seconds <= 0) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [onOtpStep, seconds]);

  // A new step replaces a long form: bring the card's top back into view.
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const card = cardRef.current;
    if (card && card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: "start" });
  }, [step, view.kind]);

  const toTab = (t: Tab) => {
    setView({ kind: "form" });
    navigate(`/${t}${search}`, { replace: true });
  };

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      toast(detailOf(error));
    } finally {
      setBusy(false);
    }
  }

  async function storeMe(me: auth.Me) {
    queryClient.setQueryData(auth.ME_KEY, me);
    await Promise.all([queryClient.invalidateQueries({ queryKey: auth.ME_KEY }), queryClient.invalidateQueries({ queryKey: CART_KEY })]);
  }

  function pickDemo(d: (typeof DEMOS)[number]) {
    setPicked(d.role);
    setId(d.login);
    setPw(DEMO_PASSWORD);
    setLoginErr({});
  }

  function doLogin(ev: FormEvent) {
    ev.preventDefault();
    const v = norm(id);
    const e: typeof loginErr = {};
    if (!v) e.id = "Vui lòng nhập số điện thoại hoặc email.";
    else if (!isPhone(v) && !isEmail(v)) e.id = "Số điện thoại cần 10 chữ số, hoặc nhập email đúng định dạng.";
    if (!pw) e.pw = true;
    setLoginErr(e);
    if (e.id || e.pw) return;
    void run(async () => {
      try {
        const me = await auth.login({ login: v, password: pw, remember });
        await storeMe(me);
        const r = asRole(me.role);
        navigate(next ?? (r ? roleHome(r) : "/"), { replace: true });
      } catch (error) {
        if (!(error instanceof ApiError) || error.status >= 500) throw error;
        setLoginErr({ cred: error.status === 401 ? "Số điện thoại, email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại." : error.detail });
      }
    });
  }

  function toForgot() {
    setFPhone(isPhone(norm(id)) ? id : fPhone);
    setFErr("");
    setFSent("");
    setView({ kind: "forgot" });
  }

  function doForgot(ev: FormEvent) {
    ev.preventDefault();
    const v = norm(fPhone);
    if (!isPhone(v)) {
      setFErr("Số điện thoại chưa đúng định dạng 10 số.");
      setFSent("");
      return;
    }
    void run(async () => {
      await auth.resetPassword({ login: v });
      setFSent("Đã gửi mã OTP qua SMS/Zalo. Vui lòng kiểm tra điện thoại của bạn.");
    });
  }

  function toStep2() {
    if (!role) {
      setERole(true);
      return;
    }
    setERole(false);
    setStep(2);
  }

  function doInfo(ev: FormEvent) {
    ev.preventDefault();
    if (!role) return;
    const p = norm(phone);
    const e: RegErrors = {};
    if (!name.trim()) e.name = "Vui lòng nhập họ và tên của bạn.";
    if (!isPhone(p)) e.phone = "Số điện thoại chưa đúng định dạng 10 số.";
    if (!isEmail(email.trim())) e.email = "Email chưa đúng định dạng.";
    if (role === "seller" && !district) e.district = "Vui lòng chọn quận tại Hà Nội để ReFit xếp lịch kiểm định.";
    if (!pwOk(rpw)) e.rpw = "Mật khẩu cần ít nhất 8 ký tự, có cả chữ và số.";
    if (!rpw2 || rpw2 !== rpw) e.rpw2 = "Mật khẩu nhập lại chưa khớp.";
    if (!agree) e.agree = "Vui lòng đồng ý với điều khoản và chính sách trước khi tiếp tục.";
    setErr(e);
    if (Object.keys(e).length) return;
    const toOtp = (to: string) => {
      setOtpPhone(to);
      setOtp("");
      setOtpMsg("");
      setSeconds(OTP_SECONDS);
      setStep(3);
    };
    void run(async () => {
      try {
        const res = await auth.register({ role, name: name.trim(), phone: p, email: email.trim(), password: rpw, agree, district: district || null });
        toOtp(res.phone);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 409) throw error;
        // Back from the OTP step with the same number: the account is already waiting for its code.
        if (p === otpPhone) toOtp(otpPhone);
        else setErr(error.detail.startsWith("Email") ? { email: "Email này đã có tài khoản. Bạn hãy chuyển sang mục Đăng nhập." } : { phone: "Số điện thoại này đã có tài khoản. Bạn hãy chuyển sang mục Đăng nhập." });
      }
    });
  }

  function doOtp(ev: FormEvent) {
    ev.preventDefault();
    if (!/^\d{6}$/.test(otp)) {
      setOtpMsg("Mã OTP chưa đúng, vui lòng kiểm tra lại.");
      return;
    }
    void run(async () => {
      try {
        const me = await auth.verifyOtp({ phone: otpPhone, code: otp });
        await storeMe(me);
        if (next) {
          navigate(next, { replace: true });
          return;
        }
        setView({ kind: "done", me, role: role ?? "buyer" });
      } catch (error) {
        if (!(error instanceof ApiError) || error.status >= 500) throw error;
        setOtpMsg(error.detail);
      }
    });
  }

  function resend() {
    void run(async () => {
      await auth.resendOtp({ phone: otpPhone });
      setSeconds(OTP_SECONDS);
      setOtp("");
      setOtpMsg("");
    });
  }

  function signOut() {
    void run(async () => {
      await auth.logout();
      queryClient.setQueryData(auth.ME_KEY, null);
      await queryClient.invalidateQueries({ queryKey: CART_KEY });
      setStep(1);
      setPicked(null);
      setId("");
      setPw("");
      setOtp("");
      setLoginErr({});
      toTab("login");
    });
  }

  // The side panel follows the chosen role: a demo account on the login tab, the new role on the register tab.
  const done = view.kind === "done" ? view : null;
  const panelRole: RegRole | null = done ? done.role : tab === "register" ? role : picked === "buyer" || picked === "seller" ? picked : null;
  const panelTitle = panelRole === "buyer" ? "Mua đồ cũ trên ReFit diễn ra thế nào" : panelRole === "seller" ? "Bán đồ cũ trên ReFit diễn ra thế nào" : "Mỗi món đều được kiểm định tại nhà người bán";
  const panelEyebrow = !panelRole ? "Pre-loved ReFit" : done ? "Bước tiếp theo" : `Vai trò ${ROLE_LABEL[panelRole]}`;
  const pickedDemo = DEMOS.find((d) => d.role === picked);
  const score = pwScore(rpw);
  const meterColor = score <= 1 ? "#B91C2E" : score === 2 ? "#B45309" : "#008053";
  const showTabs = view.kind === "form";
  const otpDigits = otp.split("");

  return (
    <StoreLayout page="auth" title={tab === "register" ? "Pre-loved ReFit · Đăng ký" : "Pre-loved ReFit · Đăng nhập"}>
      <main id="noi-dung">
        <section className="auth-sec" aria-labelledby="auth-h" style={{ padding: "32px 0 72px" }}>
          <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "0 24px" }}>
            <nav aria-label="Đường dẫn"><ol className="crumb"><li><Link to="/">Trang chủ</Link></li><li aria-hidden="true">/</li><li aria-current="page">{tab === "login" ? "Đăng nhập" : "Đăng ký"}</li></ol></nav>
            <div style={{ maxWidth: "760px", margin: "12px 0 24px" }}>
              <h1 id="auth-h" style={{ margin: "0", fontSize: "clamp(34px, 4vw, 54px)", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.02em" }}>{tab === "login" ? "Đăng nhập" : "Tạo tài khoản"} <span style={{ whiteSpace: "nowrap" }}>Pre-loved ReFit</span></h1>
              <p className="auth-lead" style={{ margin: "8px 0 0", fontSize: "17px", color: "#4F5973" }}>{tab === "login" ? "Theo dõi đơn hàng, yêu cầu đổi trả hoặc quản lý tin đăng trong Kênh người bán." : "Chọn vai trò phù hợp để mua đồ cũ đã kiểm định hoặc Đăng bán đồ tại nhà ở Hà Nội."}</p>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "flex-start" }}>
              <div ref={cardRef} className="auth-card" style={{ flex: "1.15 1 520px", minWidth: "0", display: "flex", flexDirection: "column", gap: "22px" }}>
                {showTabs && (
                  <div className="seg" role="group" aria-label="Chọn Đăng nhập hoặc Đăng ký" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", background: "#E9EEF5" }}>
                    <button type="button" className="seg-btn" aria-pressed={tab === "login"} onClick={() => toTab("login")}>Đăng nhập</button>
                    <button type="button" className="seg-btn" aria-pressed={tab === "register"} onClick={() => toTab("register")}>Đăng ký</button>
                  </div>
                )}

                {view.kind === "form" && tab === "login" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                    <form onSubmit={doLogin} noValidate style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                      {loginErr.cred && <p role="alert" style={{ margin: "0", background: "#FDE2E6", color: "#8F1424", borderRadius: "10px", padding: "10px 12px", fontSize: "14px", fontWeight: "700" }}>{loginErr.cred}</p>}
                      <div>
                        <label className="label" htmlFor="li-id">Số điện thoại hoặc email</label>
                        <input id="li-id" className="field" type="text" value={id} onChange={(e) => { setId(e.target.value); setPicked(null); setLoginErr({}); }} aria-invalid={!!(loginErr.id || loginErr.cred)} aria-describedby={loginErr.id ? "li-id-err" : undefined} placeholder="Ví dụ: 0912345678 hoặc ten@refit.vn" autoComplete="username" />
                        {loginErr.id && <Err id="li-id-err">{loginErr.id}</Err>}
                      </div>
                      <div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}><label className="label" htmlFor="li-pw" style={{ margin: "0" }}>Mật khẩu</label><button type="button" className="link-btn" onClick={toForgot} style={{ fontSize: "14px", minHeight: "44px" }}>Quên mật khẩu</button></div>
                        <PasswordInput id="li-pw" value={pw} onChange={(v) => { setPw(v); setLoginErr({}); }} invalid={!!(loginErr.pw || loginErr.cred)} placeholder="Nhập mật khẩu" autoComplete="current-password" />
                        {loginErr.pw && <Err>Vui lòng nhập mật khẩu.</Err>}
                      </div>
                      <label style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "15px", cursor: "pointer", minHeight: "44px" }}><input type="checkbox" checked={remember} onChange={() => setRemember(!remember)} style={{ width: "18px", height: "18px", accentColor: "#1E3AC8" }} />Duy trì đăng nhập trên thiết bị này</label>
                      <button type="submit" className="btn btn-ink btn-lg" style={{ width: "100%" }} disabled={busy}>Đăng nhập</button>
                    </form>

                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      <button type="button" className="demo-toggle" aria-expanded={demoOpen} aria-controls="demo-panel" onClick={() => setDemoOpen(!demoOpen)}><span style={{ display: "flex", flexDirection: "column" }}><strong style={{ fontSize: "15px" }}>Tài khoản mẫu để trải nghiệm nhanh</strong><span style={{ fontSize: "13px", color: "#2D354C" }}>{DEMOS.length} vai trò · mật khẩu chung <strong className="num">{DEMO_PASSWORD}</strong></span></span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg></button>
                      {demoOpen && (
                        <div id="demo-panel" className="rise" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                          <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>Chọn một vai trò để tự điền thông tin đăng nhập.</p>
                          <div className="demo-grid" role="group" aria-label="Chọn tài khoản mẫu theo vai trò">
                            {DEMOS.map((d) => (
                              <button key={d.role} type="button" className="demo" aria-pressed={picked === d.role} onClick={() => pickDemo(d)} aria-label={`${ROLE_LABEL[d.role]}, ${d.login}, ${d.name}`}><span className="demo-ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[d.role]}></path></svg></span><span className="demo-tx"><strong>{ROLE_LABEL[d.role]}</strong><span className="num">{d.login}</span></span></button>
                            ))}
                          </div>
                        </div>
                      )}
                      {pickedDemo && <div className="rise" role="status" style={{ display: "flex", gap: "8px", alignItems: "flex-start", background: "#E3F9EF", color: "#005236", borderRadius: "10px", padding: "10px 12px", fontSize: "14px", fontWeight: "700" }}><span style={{ flex: "none", marginTop: "2px", display: "flex" }}>{CHECK(18, "2.4")}</span><span>Đã điền sẵn tài khoản {ROLE_LABEL[pickedDemo.role]} của {pickedDemo.name}. Bấm Đăng nhập để tiếp tục.</span></div>}
                    </div>

                    <p style={{ margin: "0", textAlign: "center", color: "#2D354C" }}>Chưa có tài khoản? <button type="button" className="link-btn" onClick={() => toTab("register")}>Đăng ký ngay</button></p>
                  </div>
                )}

                {view.kind === "forgot" && (
                  <form className="rise" onSubmit={doForgot} noValidate style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                    <button type="button" className="link-btn" onClick={() => setView({ kind: "form" })} style={{ alignSelf: "flex-start", gap: "6px", fontSize: "14px", textDecoration: "none" }}>{BACK}Quay lại đăng nhập</button>
                    <div style={{ display: "flex", gap: "14px", alignItems: "flex-start" }}>
                      <span style={{ width: "48px", height: "48px", flex: "none", borderRadius: "14px", background: "#E9EEF5", color: "#1E3AC8", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path><path d="M12 15v2"></path></svg></span>
                      <div>
                        <h2 style={{ margin: "0", fontSize: "26px", fontWeight: "800", lineHeight: "1.15" }}>Khôi phục mật khẩu</h2>
                        <p style={{ margin: "6px 0 0", color: "#4F5973" }}>Nhập số điện thoại bạn đã đăng ký. ReFit sẽ gửi mã xác thực OTP để đặt lại mật khẩu.</p>
                      </div>
                    </div>
                    <div>
                      <label className="label" htmlFor="fg-phone">Số điện thoại đã đăng ký</label>
                      <input id="fg-phone" className="field num" type="tel" inputMode="numeric" value={fPhone} onChange={(e) => { setFPhone(e.target.value); setFErr(""); setFSent(""); }} aria-invalid={!!fErr} placeholder="Ví dụ: 0912 345 678" autoComplete="tel" />
                      {fErr && <Err>{fErr}</Err>}
                    </div>
                    {fSent && <p className="rise" role="status" style={{ margin: "0", background: "#E3F9EF", color: "#005236", borderRadius: "10px", padding: "10px 12px", fontSize: "14px", fontWeight: "700" }}>{fSent}</p>}
                    <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}><button type="submit" className="btn btn-ink btn-lg" style={{ flex: "1 1 200px" }} disabled={busy}>Gửi mã OTP</button><button type="button" className="btn btn-ghost btn-lg" onClick={() => setView({ kind: "form" })} style={{ flex: "1 1 200px" }}>Quay lại đăng nhập</button></div>
                  </form>
                )}

                {view.kind === "form" && tab === "register" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      <p className="num" style={{ margin: "0", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>{["Bước 1 / 3 · Chọn vai trò", "Bước 2 / 3 · Thông tin tài khoản", "Bước 3 / 3 · Xác thực số điện thoại"][step - 1]}</p>
                      <ol className="stepbar" aria-label="Tiến trình đăng ký">
                        {["Vai trò", "Thông tin", "Xác thực"].map((label, i) => <li key={label} className={i + 1 < step ? "done" : i + 1 === step ? "now" : ""} aria-current={i + 1 === step ? "step" : undefined}>{label}</li>)}
                      </ol>
                    </div>

                    {step === 1 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                        <h2 style={H2}>Bạn muốn dùng Pre-loved ReFit để làm gì</h2>
                        <div role="group" aria-label="Chọn vai trò" style={{ display: "flex", flexWrap: "wrap", gap: "14px" }}>
                          <button type="button" className="role-card" aria-pressed={role === "buyer"} onClick={() => { setRole("buyer"); setERole(false); }}><span className="pic"><img alt="" src={imageUrl(REG.buyer.img)} /></span><span className="role-dot">{CHECK(14)}</span><span className="role-body"><strong style={{ fontSize: "18px" }}>Người mua</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Mua Combo góc học tập, Combo góc sửa soạn hoặc Món lẻ đã kiểm định, làm sạch và có Đổi trả 7 ngày với lỗi ẩn.</span><span className="pill st-wait role-badge" style={{ whiteSpace: "normal" }}>Miễn phí giao cho combo và đơn từ 500.000 ₫</span></span></button>
                          <button type="button" className="role-card" aria-pressed={role === "seller"} onClick={() => { setRole("seller"); setERole(false); }}><span className="pic"><img alt="" src={imageUrl(REG.seller.img)} /></span><span className="role-dot">{CHECK(14)}</span><span className="role-body"><strong style={{ fontSize: "18px" }}>Người bán</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Đăng bán đồ cũ ngay tại nhà. Kiểm định viên đến làm sạch, chụp ảnh và dán Tem kiểm định QR. Có cam kết bán trong 14 ngày và giảm 30% phí từ ngày 15.</span><span className="pill st-wait role-badge" style={{ whiteSpace: "normal" }}>Giữ đồ tại nhà đến khi bán</span></span></button>
                        </div>
                        {eRole && <div className="err" role="alert" style={{ margin: "0" }}>Vui lòng chọn vai trò Người mua hoặc Người bán.</div>}
                        <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>Sau khi tạo tài khoản, bạn vẫn có thể vừa mua vừa đăng bán bằng cùng một số điện thoại.</p>
                        <button type="button" className="btn btn-ink btn-lg" onClick={toStep2} style={{ width: "100%" }}>Tiếp tục{ARROW}</button>
                        <p style={{ margin: "0", textAlign: "center", color: "#2D354C" }}>Đã có tài khoản? <button type="button" className="link-btn" onClick={() => toTab("login")}>Đăng nhập</button></p>
                      </div>
                    )}

                    {step === 2 && role && (
                      <form className="rise" onSubmit={doInfo} noValidate style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                        <div style={{ display: "flex", gap: "12px", alignItems: "center", background: "#E9EEF5", borderRadius: "14px", padding: "8px 14px 8px 8px" }}>
                          <span className="pic" style={{ width: "72px", height: "54px", flex: "none", borderRadius: "10px" }}><img alt="" src={imageUrl(REG[role].img)} /></span>
                          <div style={{ flex: "1 1 auto", minWidth: "0" }}><div style={{ fontSize: "13px", color: "#4F5973" }}>Vai trò đã chọn</div><div style={{ fontSize: "17px", fontWeight: "800" }}>{ROLE_LABEL[role]}</div></div>
                          <button type="button" className="link-btn" onClick={() => setStep(1)} style={{ fontSize: "14px", minHeight: "44px" }}>Đổi vai trò</button>
                        </div>
                        <div>
                          <label className="label" htmlFor="rg-name">Họ và tên</label>
                          <input id="rg-name" className="field" type="text" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!err.name} placeholder="Ví dụ: Nguyễn Minh Anh" autoComplete="name" />
                          {err.name && <Err>{err.name}</Err>}
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "16px" }}>
                          <div style={{ flex: "1 1 220px", minWidth: "0" }}>
                            <label className="label" htmlFor="rg-phone">Số điện thoại</label>
                            <input id="rg-phone" className="field num" type="tel" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!err.phone} aria-describedby="rg-phone-hint" placeholder="Ví dụ: 0912 345 678" autoComplete="tel" />
                            {err.phone && <Err>{err.phone}</Err>}
                            <div id="rg-phone-hint" className="hint">Dùng để đăng nhập và nhận mã xác thực OTP qua SMS hoặc Zalo.</div>
                          </div>
                          <div style={{ flex: "1 1 220px", minWidth: "0" }}>
                            <label className="label" htmlFor="rg-email">Email</label>
                            <input id="rg-email" className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!err.email} placeholder="Ví dụ: ten@email.com" autoComplete="email" />
                            {err.email && <Err>{err.email}</Err>}
                          </div>
                        </div>
                        <div>
                          <label className="label" htmlFor="rg-district">{role === "seller" ? "Quận nơi để đồ tại Hà Nội" : "Quận sinh sống tại Hà Nội (không bắt buộc)"}</label>
                          <select id="rg-district" className="field" value={district} onChange={(e) => setDistrict(DISTRICT_OPTIONS.find(([k]) => k === e.target.value)?.[0] ?? "")} aria-invalid={!!err.district}>
                            <option value="">Chọn quận</option>
                            {DISTRICT_OPTIONS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                          </select>
                          {err.district && <Err>{err.district}</Err>}
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "16px" }}>
                          <div style={{ flex: "1 1 220px", minWidth: "0" }}>
                            <label className="label" htmlFor="rg-pw">Mật khẩu</label>
                            <PasswordInput id="rg-pw" value={rpw} onChange={setRpw} invalid={!!err.rpw} placeholder="Tối thiểu 8 ký tự, có chữ và số" autoComplete="new-password" />
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "4px", marginTop: "8px" }} aria-hidden="true">{[1, 2, 3, 4].map((n) => <span key={n} style={{ height: "4px", borderRadius: "999px", background: n <= score ? meterColor : "#E9EEF5" }}></span>)}</div>
                            {err.rpw && <Err>{err.rpw}</Err>}
                          </div>
                          <div style={{ flex: "1 1 220px", minWidth: "0" }}>
                            <label className="label" htmlFor="rg-pw2">Nhập lại mật khẩu</label>
                            <PasswordInput id="rg-pw2" value={rpw2} onChange={setRpw2} invalid={!!err.rpw2} placeholder="Nhập lại mật khẩu vừa tạo" autoComplete="new-password" />
                            {err.rpw2 && <Err>{err.rpw2}</Err>}
                          </div>
                        </div>
                        <div>
                          <label style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "14px", cursor: "pointer", minHeight: "44px", paddingTop: "4px" }}><input type="checkbox" checked={agree} onChange={() => setAgree(!agree)} aria-invalid={!!err.agree} style={{ width: "20px", height: "20px", marginTop: "1px", accentColor: "#1E3AC8", flex: "none" }} /><span>Tôi đồng ý với <Link className="auth-link" to="/about">Điều khoản sử dụng</Link>, <Link className="auth-link" to="/about#doi-tra">Chính sách Đổi trả 7 ngày với lỗi ẩn</Link> và <Link className="auth-link" to="/about">Chính sách bảo mật</Link> của Pre-loved ReFit.</span></label>
                          {err.agree && <Err>{err.agree}</Err>}
                        </div>
                        <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}><button type="button" className="btn btn-ghost btn-lg" onClick={() => setStep(1)} style={{ flex: "0 1 160px" }}>Quay lại</button><button type="submit" className="btn btn-ink btn-lg" style={{ flex: "1 1 260px" }} disabled={busy}>Tiếp tục &amp; nhận mã OTP</button></div>
                      </form>
                    )}

                    {step === 3 && (
                      <form className="rise" onSubmit={doOtp} noValidate style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                        <div style={{ display: "flex", gap: "14px", alignItems: "flex-start" }}>
                          <span style={{ width: "48px", height: "48px", flex: "none", borderRadius: "14px", background: "#E9EEF5", color: "#1E3AC8", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2.5"></rect><path d="M10 18h4"></path><path d="M9 9h.01M12 9h.01M15 9h.01"></path></svg></span>
                          <div>
                            <h2 style={H2}>Nhập mã xác thực 6 chữ số</h2>
                            <p style={{ margin: "6px 0 0", color: "#4F5973" }}>Mã OTP đã được gửi đến số <strong className="num" style={{ color: "#0E1635", whiteSpace: "nowrap" }}>{formatPhone(otpPhone)}</strong> qua SMS/Zalo.</p>
                          </div>
                        </div>
                        <div>
                          <label className="label" htmlFor="rg-otp">Mã OTP (6 số)</label>
                          <div className={otpMsg ? "otp bad" : "otp"}>
                            <div className="otp-boxes" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className={"otp-box" + (otpDigits[i] ? " filled" : "") + (i === Math.min(otpDigits.length, 5) ? " next" : "")}>{otpDigits[i] ?? ""}</span>)}</div>
                            <input id="rg-otp" className="otp-input num" inputMode="numeric" maxLength={6} value={otp} onChange={(e) => { setOtp(e.target.value.replace(/\D/g, "").slice(0, 6)); setOtpMsg(""); }} aria-invalid={!!otpMsg} aria-describedby="rg-otp-hint" placeholder="Nhập 6 chữ số" autoComplete="one-time-code" />
                          </div>
                          {otpMsg && <div className="err" role="alert">{otpMsg}</div>}
                          <div id="rg-otp-hint" className="hint">Trong bản trải nghiệm, bạn có thể nhập mã <strong className="num">123456</strong> để hoàn tất.</div>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "420px" }}>
                          <div className="bar" aria-hidden="true"><span className="bar-fill" style={{ width: `${((seconds / OTP_SECONDS) * 100).toFixed(1)}%`, background: "#1E3AC8" }}></span></div>
                          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "4px 16px", fontSize: "14px" }}>
                            {seconds > 0
                              ? <span className="num" role="timer" style={{ color: "#4F5973", minHeight: "32px", display: "inline-flex", alignItems: "center" }}>Gửi lại mã sau {seconds} giây</span>
                              : <button type="button" className="link-btn" onClick={resend}>Gửi lại mã OTP</button>}
                            <button type="button" className="link-btn" onClick={() => setStep(2)}>Đổi số điện thoại</button>
                          </div>
                        </div>
                        <button type="submit" className="btn btn-ink btn-lg" style={{ width: "100%" }} disabled={busy}>Xác nhận &amp; hoàn tất</button>
                      </form>
                    )}
                  </div>
                )}

                {done && (
                  <div className="rise" role="status" style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                    <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
                      <span style={{ width: "64px", height: "64px", flex: "none", borderRadius: "999px", background: "#E3F9EF", color: "#006B46", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 0 8px #F1FCF7" }}>{CHECK(32, "2.75")}</span>
                      <div style={{ display: "flex", flexDirection: "column", gap: "6px", alignItems: "flex-start" }}><span className="pill st-done">Đăng ký thành công</span><span className="num" style={{ fontSize: "14px", color: "#4F5973" }}>{ROLE_LABEL[done.role]} · {formatPhone(done.me.phone ?? otpPhone)}</span></div>
                    </div>
                    <div>
                      <h2 style={{ margin: "0", fontSize: "30px", fontWeight: "800", lineHeight: "1.15" }}>{REG[done.role].title}</h2>
                      <p style={{ margin: "8px 0 0", fontSize: "16px", color: "#2D354C" }}>Chào {done.me.name}. {REG[done.role].lead}</p>
                    </div>
                    <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}><Link className="btn btn-ink btn-lg" to={REG[done.role].to} style={{ flex: "1 1 240px" }}>{REG[done.role].cta}{ARROW}</Link><Link className="btn btn-ghost btn-lg" to={REG[done.role].to2} style={{ flex: "1 1 200px" }}>{REG[done.role].cta2}</Link></div>
                    {done.role === "buyer" ? <ComboTiles /> : <SellerAccepts />}
                    <button type="button" className="link-btn" onClick={signOut} style={{ alignSelf: "flex-start", fontSize: "14px" }}>Đăng xuất</button>
                  </div>
                )}

                <p style={{ margin: "0", paddingTop: "16px", borderTop: "1.5px solid #E9EEF5", fontSize: "13px", color: "#4F5973", display: "flex", gap: "8px", alignItems: "flex-start" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "2px" }}><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"></path></svg><span>Gặp khó khăn khi đăng nhập, liên hệ hotline hoặc Zalo <a className="num" href={HOTLINE_TEL} style={{ color: "#1E3AC8", fontWeight: "700", whiteSpace: "nowrap" }}>{HOTLINE}</a> ({HOURS}).</span></p>
              </div>

              <aside id="auth-panel" className="panel" aria-label={panelTitle} style={{ flex: "1 1 440px", minWidth: "0" }}>
                <div>
                  <p style={{ margin: "0 0 2px", fontSize: "13px", fontWeight: "800", color: "#1E3AC8" }}>{panelEyebrow}</p>
                  <h2 style={{ margin: "0", fontSize: "22px", fontWeight: "800", lineHeight: "1.2" }}>{panelTitle}</h2>
                </div>
                {panelRole === "buyer" ? <BuyerJourney /> : panelRole === "seller" ? <SellerJourney /> : <IntroPanel tab={tab} onOpenDemo={() => setDemoOpen(true)} />}
              </aside>
            </div>
          </div>
        </section>
      </main>
    </StoreLayout>
  );
}
