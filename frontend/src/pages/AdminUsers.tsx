// Tài khoản và phân quyền (final/AdminUsers.dc.html): KPI tiles, the add-staff form, the seller bank
// verification queue, and the seller, buyer and staff lists, one line per account with details that
// fold open. Writes need the `accounts` permission; the API leaves out the actions nobody may take.
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { api } from "../api/client";
import { useMe } from "../api/auth";
import { AdminShell } from "../components/AdminShell";
import { useToast } from "../components/Toast";
import { COMMIT_DAYS, dayMonth, listingDay, phone, vnd } from "../lib/format";
import { can, STAFF_JOBS, STAFF_ROLES, type StaffRole } from "../lib/roles";
import { DISTRICT_NAME, DISTRICTS, type DistrictKey } from "../lib/site";
import { ORDER_STATUS, RETURN_STATUS, ROLE_LABEL } from "../lib/status";
import { adminKey, useAdminOrders, useAdminReturns, useCan, useFail, useRefreshAdmin, useSummary, type S } from "./admin/shared";
import { SearchBox, Tag, type Tone } from "./admin/ui";
import { BANK } from "./partner/shared";
import "./AdminUsers.css";

type Tab = "sellers" | "buyers" | "staff";
const TABS: readonly { id: Tab; label: string }[] = [
  { id: "sellers", label: "Người bán" },
  { id: "buyers", label: "Người mua" },
  { id: "staff", label: "Nhân viên" },
];

const DISTRICT_KEYS = Object.keys(DISTRICT_NAME) as DistrictKey[];

const ROLE_SCOPE: Record<StaffRole, string> = {
  admin: "Toàn quyền điều phối, kiểm định, quản lý tài khoản và phân quyền nhân viên.",
  ops: "Xác nhận đơn hàng, ghép combo, xác nhận lịch hẹn, xử lý Đổi trả 7 ngày với lỗi ẩn và theo dõi chi trả cho người bán.",
  inspector: "Kiểm định tại nhà người bán, làm sạch, chụp ảnh, ghi Lỗi đã ghi nhận, gửi phí và in Tem kiểm định QR.",
  courier: "Lấy hàng tại nhà người bán, giao tận nơi cho người mua và thu hồi món đổi trả.",
};

const STAFF_EMAIL = /^[^@\s]+@refit\.vn$/;
/** The backend's rule (pricing.is_phone): spaces and dots dropped, then 10 digits starting with 0. */
const PHONE = /^0\d{9}$/;
const BLANK = { name: "", email: "", phone: "", role: "" as StaffRole | "", districts: [] as S["District"][] };

/** "Vietcombank •••• 4821 · TRAN VAN BINH", or a dash when the seller has not saved an account. */
const bankText = (a: S["SellerRow"]["account"]) => (a ? `${BANK[a.bank_code]} •••• ${a.last4} · ${a.holder}` : "Chưa nhập tài khoản");

type Status = "ok" | "pending" | "active" | "locked" | "invited";
const STATUS_TAG: Record<Status, [Tone, string]> = {
  ok: ["green", "Đã xác minh"],
  pending: ["sky", "Chờ xác minh"],
  active: ["green", "Hoạt động"],
  invited: ["sky", "Chưa kích hoạt"],
  locked: ["red", "Tạm khóa"],
};
const sellerStatus = (u: S["SellerRow"]): Status => (u.status === "locked" ? "locked" : u.verified ? "ok" : "pending");
const accountStatus = (u: { status: S["UserStatus"] }): Status => (u.status === "locked" ? "locked" : u.status === "active" ? "active" : "invited");

/** Name and email match as typed; a query of digits also matches the phone, so "0912 345" finds 0912345678. */
function matcher(raw: string) {
  const q = raw.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, "");
  const byPhone = qDigits.length >= 3 && /^[\d\s.]+$/.test(q);
  return (u: { name: string; email?: string | null; phone?: string | null }) =>
    !q || [u.name, u.email].some((v) => v?.toLowerCase().includes(q)) || (byPhone && !!u.phone?.includes(qDigits));
}

const areaText = (d: S["District"][] | null) => (!d || d.length === 0 || d.length === DISTRICT_KEYS.length ? "Toàn bộ 8 quận Hà Nội" : d.map((k) => DISTRICT_NAME[k]).join(", "));
const pct = (n: number) => `${(n * 100).toFixed(2)}%`;

const CHEVRON = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>;
const CHECK = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>;

export default function AdminUsers() {
  const toast = useToast();
  const fail = useFail();
  const refresh = useRefreshAdmin();
  const canAdmin = useCan("accounts");
  const meId = useMe().data?.id;
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find((t) => t.id === params.get("tab"))?.id ?? "sellers";
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("");
  const [st, setSt] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [roleErr, setRoleErr] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [tried, setTried] = useState(false);
  const [f, setF] = useState(BLANK);

  const pickTab = (t: Tab) => {
    setParams((p) => (p.set("tab", t), p), { replace: true });
    setFilter("");
    setSt("");
    setOpen(null);
    setConfirm(null);
    setRoleErr(null);
  };

  const accounts = useQuery({ queryKey: adminKey("users"), queryFn: () => api.get<S["Accounts"]>("/admin/users") });
  // The seller details (14-day clocks, sold items, payouts) come from the listings.
  const listings = useQuery({ queryKey: adminKey("users-listings"), queryFn: () => api.get<S["AdminListing"][]>("/admin/listings"), enabled: tab === "sellers" });
  const data = accounts.data;
  const summary = data?.summary;
  const bySeller = new Map<string, S["AdminListing"][]>();
  for (const l of listings.data ?? []) bySeller.set(l.seller_code, [...(bySeller.get(l.seller_code) ?? []), l]);

  const patch = useMutation({
    mutationFn: ({ id, body }: { id: number; body: S["AccountPatch"]; done: string }) => api.patch<S["AccountOut"]>(`/admin/users/${id}`, body),
    onSuccess: (_, { done }) => {
      toast(done);
      refresh();
    },
    onError: fail,
  });
  const invite = useMutation({
    mutationFn: (body: S["InviteIn"]) => api.post<S["StaffRow"]>("/admin/staff", body),
    onSuccess: () => {
      toast("Đã lưu thông tin và phân quyền nhân viên.");
      closeAdd();
      pickTab("staff");
      setQ("");
      refresh();
    },
    onError: fail,
  });

  const hit = matcher(q);
  const stHit = (s: Status) => !st || s === st;
  const sellers = (data?.sellers ?? [])
    .filter((u) => hit(u) && (!filter || u.district_name === filter) && stHit(sellerStatus(u)))
    // Verified sellers first: the pending ones already sit in the Cần xử lý queue above.
    .sort((a, b) => Number(!a.verified) - Number(!b.verified));
  const buyers = (data?.buyers ?? []).filter((u) => hit(u) && (!filter || u.district_name === filter) && stHit(accountStatus(u)));
  const staff = (data?.staff ?? []).filter((u) => hit(u) && (!filter || u.role === filter) && stHit(accountStatus(u)));
  const rowCount = { sellers: sellers.length, buyers: buyers.length, staff: staff.length }[tab];
  const queue = (data?.sellers ?? []).filter((u) => !u.verified && u.status !== "locked");
  const activeAdmins = (data?.staff ?? []).filter((u) => u.role === "admin" && u.status !== "locked").length;
  const isLastAdmin = (u: S["StaffRow"]) => u.role === "admin" && u.status !== "locked" && activeAdmins <= 1;

  const toggle = (id: number) => {
    setOpen(open === id ? null : id);
    setConfirm(null);
  };
  // Two presses lock: "Tạm khóa" arms the red confirm card, its button locks. Unlock is one press.
  const lock = (u: { id: number; name: string; actions: S["AccountAction"][] }, guard = false) => {
    if (u.actions.includes("unlock")) return patch.mutate({ id: u.id, body: { action: "unlock" }, done: "Đã mở khóa tài khoản." });
    if (guard) return (setRoleErr(u.id), setConfirm(null));
    if (confirm !== u.id) return setConfirm(u.id);
    setConfirm(null);
    patch.mutate({ id: u.id, body: { action: "lock" }, done: "Đã tạm khóa tài khoản." });
  };
  const setRole = (u: S["StaffRow"], role: StaffRole) => {
    if (isLastAdmin(u) && role !== "admin") return setRoleErr(u.id);
    setRoleErr(null);
    patch.mutate({ id: u.id, body: { role }, done: "Đã lưu thông tin và phân quyền nhân viên." });
  };

  const mail = f.email.trim().toLowerCase();
  const nameBad = !f.name.trim();
  const mailFmt = !STAFF_EMAIL.test(mail);
  const mailDup = !mailFmt && (data?.staff ?? []).some((u) => u.email?.toLowerCase() === mail);
  const roleBad = !f.role;
  const tel = f.phone.replace(/[\s.]/g, "");
  const telFmt = !!tel && !PHONE.test(tel);
  const telDup = !!tel && !telFmt && [...(data?.staff ?? []), ...(data?.sellers ?? []), ...(data?.buyers ?? [])].some((u) => u.phone === tel);
  const err = { name: tried && nameBad, mail: tried && (mailFmt || mailDup), tel: tried && (telFmt || telDup), role: tried && roleBad };
  function closeAdd() {
    setAdding(false);
    setTried(false);
    setF(BLANK);
  }
  const save = (ev: FormEvent) => {
    ev.preventDefault();
    if (nameBad || mailFmt || mailDup || telFmt || telDup || !f.role) return setTried(true);
    const all = f.districts.length === 0 || f.districts.length === DISTRICT_KEYS.length;
    invite.mutate({ name: f.name.trim(), email: mail, phone: tel || null, role: f.role, districts: all ? null : DISTRICT_KEYS.filter((k) => f.districts.includes(k)) });
  };
  const flipDistrict = (k: S["District"]) => setF({ ...f, districts: f.districts.includes(k) ? f.districts.filter((x) => x !== k) : [...f.districts, k] });

  const returnsNew = useSummary().data?.returns_new;
  const kpi = (n: number | undefined) => (n === undefined ? "—" : String(n));
  const kpis = [
    { label: "Người mua hoạt động", value: kpi(summary && summary.buyers - summary.buyers_locked), sub: `${returnsNew ?? 0} yêu cầu đổi trả đang xem xét`, color: "#0E1635" },
    { label: "Người bán đã xác minh", value: kpi(data && data.sellers.length - data.summary.sellers_unverified), sub: "Người mua chỉ thấy quận của người bán", color: "#0E1635" },
    { label: "Nhân viên nội bộ", value: kpi(data?.staff.filter((u) => u.status !== "locked").length), sub: "Quản trị, Vận hành, Kiểm định viên, Giao vận", color: "#0E1635" },
    { label: "Chờ xác minh ngân hàng", value: kpi(data && queue.length), sub: "Xác minh trước khi chuyển tiền bán hàng", color: queue.length ? "#1E3AC8" : "#006B46" },
  ];
  const stOpts: [string, string][] =
    tab === "sellers"
      ? [["", "Tất cả trạng thái"], ["ok", "Đã xác minh"], ["pending", "Chờ xác minh"], ["locked", "Tạm khóa"]]
      : [["", "Tất cả trạng thái"], ["active", "Hoạt động"], ["locked", "Tạm khóa"]];
  const filterOpts: [string, string][] = tab === "staff" ? [["", "Tất cả vai trò"], ...STAFF_ROLES.map((r): [string, string] => [r, ROLE_LABEL[r]])] : [["", "Tất cả 8 quận"], ...DISTRICTS.map((d): [string, string] => [d, d])];

  const toggleButton = (u: { id: number; name: string }) => (
    <button type="button" className="u-tog" aria-expanded={open === u.id} aria-controls={`m-${u.id}`} aria-label={`Chi tiết tài khoản ${u.name}`} onClick={() => toggle(u.id)}>Chi tiết{CHEVRON}</button>
  );
  const confirmCard = (u: { id: number; name: string; actions: S["AccountAction"][] }, consequence: string) => (
    <div className="u-confirm" role="alertdialog" aria-labelledby={`lk-${u.id}`}>
      <div style={{ minWidth: "0", flex: "1 1 420px" }}><strong id={`lk-${u.id}`} style={{ display: "block", fontSize: "16px", color: "#B91C2E" }}>Xác nhận tạm khóa tài khoản {u.name}</strong><span style={{ fontSize: "14px", color: "#2D354C" }}>Tài khoản bị tạm khóa sẽ không thể đăng nhập. {consequence}</span></div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}><button type="button" className="btn btn-sm u-del-solid" onClick={() => lock(u)} disabled={patch.isPending}>Tạm khóa tài khoản</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirm(null)}>Hủy</button></div>
    </div>
  );
  const lockButton = (u: { id: number; name: string; actions: S["AccountAction"][] }, guard = false) =>
    canAdmin && u.actions.length > 0 && (
      <button type="button" className={`btn btn-sm ${u.actions.includes("unlock") ? "btn-ghost" : "u-del"}`} onClick={() => lock(u, guard)} disabled={patch.isPending}>{u.actions.includes("unlock") ? "Mở khóa" : "Tạm khóa"}</button>
    );
  const tag = (s: Status) => <Tag tone={STATUS_TAG[s][0]}>{STATUS_TAG[s][1]}</Tag>;

  return (
    <AdminShell page="admin-users" title="Tài khoản và phân quyền · Pre-loved ReFit Nội bộ">
      <div className="u-page">
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "14px 24px", alignItems: "flex-end", justifyContent: "space-between" }}>
            <div style={{ minWidth: "0", maxWidth: "760px" }}>
              <nav aria-label="Đường dẫn" style={{ fontSize: "14px", color: "#4F5973", marginBottom: "10px" }}><Link to="/admin/listings" style={{ color: "#1E3AC8", fontWeight: "700" }}>Điều phối</Link><span aria-hidden="true" style={{ margin: "0 8px" }}>/</span><span aria-current="page">Tài khoản và phân quyền</span></nav>
              <h1 style={{ margin: "0", fontSize: "clamp(30px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Tài khoản và phân quyền</h1>
              <p style={{ margin: "8px 0 0", color: "#2D354C" }}>Quản lý tài khoản Người mua, Người bán và phân quyền nhân viên nội bộ ReFit.</p>
            </div>
            {canAdmin && !adding && <button type="button" className="btn btn-ghost add-btn" onClick={() => (setAdding(true), setTried(false))}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>Thêm nhân viên</button>}
          </div>

          <ul className="kpis" aria-label="Tóm tắt tài khoản">
            {kpis.map((k) => (
              <li key={k.label} className="card" style={{ padding: "14px 18px", display: "flex", flexDirection: "column", gap: "2px", minWidth: "0" }}><span style={{ fontSize: "13px", color: "#2D354C", fontWeight: "700" }}>{k.label}</span><span className="num kpi-v" style={{ color: k.color }}>{k.value}</span><span className="kpi-sub" style={{ fontSize: "13px", color: "#4F5973" }}>{k.sub}</span></li>
            ))}
          </ul>

          {adding && (
            <form className="card" onSubmit={save} noValidate aria-labelledby="add-h" style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "18px", border: "2px solid #1E3AC8" }}>
              <div>
                <h2 id="add-h" style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>Thêm tài khoản nhân viên</h2>
                <p className="hint" style={{ margin: "4px 0 0" }}>Chỉ tài khoản có vai trò Quản trị mới được thêm nhân viên, thay đổi phân quyền hoặc khóa tài khoản nội bộ. Nhân viên nhận email kích hoạt và tự đặt mật khẩu.</p>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
                <div><label className="label" htmlFor="f-name">Họ và tên</label><input id="f-name" className="field" value={f.name} onChange={(ev) => setF({ ...f, name: ev.target.value })} placeholder="Nhập họ tên đầy đủ" aria-invalid={err.name} aria-describedby={err.name ? "f-name-err" : undefined} />{err.name && <p id="f-name-err" className="err" style={{ margin: "6px 0 0" }}>Nhập họ tên nhân viên.</p>}</div>
                <div><label className="label" htmlFor="f-mail">Email công việc</label><input id="f-mail" className="field" type="email" value={f.email} onChange={(ev) => setF({ ...f, email: ev.target.value })} placeholder="ten@refit.vn" aria-invalid={err.mail} aria-describedby={err.mail ? "f-mail-err" : undefined} />{err.mail && <p id="f-mail-err" className="err" style={{ margin: "6px 0 0" }}>{mailDup ? "Email này đã tồn tại trong danh sách nhân viên." : "Nhập đúng định dạng email công việc (@refit.vn)."}</p>}</div>
                <div><label className="label" htmlFor="f-phone">Số điện thoại liên hệ</label><input id="f-phone" className="field" type="tel" inputMode="numeric" value={f.phone} onChange={(ev) => setF({ ...f, phone: ev.target.value })} placeholder="09xx xxx xxx" aria-invalid={err.tel} aria-describedby={err.tel ? "f-phone-err" : undefined} />{err.tel && <p id="f-phone-err" className="err" style={{ margin: "6px 0 0" }}>{telDup ? "Số điện thoại này đã có tài khoản." : "Nhập số điện thoại 10 chữ số, bắt đầu bằng 0."}</p>}</div>
                <div>
                  <label className="label" htmlFor="f-role">Vai trò</label>
                  <select id="f-role" className="field" value={f.role} onChange={(ev) => setF({ ...f, role: ev.target.value as StaffRole | "" })} aria-invalid={err.role} aria-describedby={err.role ? "f-role-err" : f.role ? "f-role-hint" : undefined}><option value="">Chọn vai trò</option>{STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
                  {err.role && <p id="f-role-err" className="err" style={{ margin: "6px 0 0" }}>Chọn vai trò cho nhân viên.</p>}
                  {f.role && <p id="f-role-hint" className="hint" style={{ margin: "6px 0 0" }}>{ROLE_LABEL[f.role]}: {ROLE_SCOPE[f.role]}</p>}
                </div>
              </div>
              <fieldset style={{ border: "0", margin: "0", padding: "0", minWidth: "0" }}>
                <legend className="label" style={{ padding: "0" }}>Khu vực phụ trách (8 quận Hà Nội)</legend>
                <div role="group" aria-label="Khu vực phụ trách" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>{DISTRICT_KEYS.map((k) => <button key={k} type="button" className="chip" aria-pressed={f.districts.includes(k)} onClick={() => flipDistrict(k)}>{DISTRICT_NAME[k]}</button>)}</div>
                <p className="hint" style={{ margin: "6px 0 0" }}>Không chọn quận nào nghĩa là phụ trách cả 8 quận.</p>
              </fieldset>
              <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}><button type="submit" className="btn btn-ink" disabled={invite.isPending}>Lưu tài khoản</button><button type="button" className="btn btn-ghost" onClick={closeAdd}>Hủy</button></div>
            </form>
          )}
        </div>

        <section id="can-xu-ly" aria-labelledby="q-h" className="card q-card" style={{ padding: "24px 28px" }}>
          <div style={{ maxWidth: "760px", marginBottom: "6px" }}>
            <p style={{ margin: "0 0 4px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Cần xử lý</p>
            <h2 id="q-h" style={{ margin: "0", fontSize: "24px", lineHeight: "1.2", fontWeight: "800" }}>{queue.length ? `${queue.length} người bán chờ xác minh ngân hàng` : "Chờ xác minh ngân hàng"}</h2>
          </div>
          {queue.length > 0 && (
            <>
              <p style={{ margin: "0 0 6px", fontSize: "14px", color: "#4F5973" }}>Đối chiếu tên chủ tài khoản với họ tên người bán trước khi xác minh. ReFit chỉ chuyển tiền bán hàng vào tài khoản đã xác minh.</p>
              <ul style={{ listStyle: "none", margin: "0", padding: "0" }}>
                {queue.map((u) => (
                  <li key={u.id} className="q-row">
                    <div style={{ minWidth: "0" }}><strong style={{ display: "block" }}>{u.name}</strong>{u.phone ? <a className="num" href={`tel:${u.phone}`} style={{ fontSize: "14px", color: "#4F5973" }}>{phone(u.phone)}</a> : <span style={{ fontSize: "14px", color: "#4F5973" }}>{u.email}</span>}</div>
                    <div style={{ minWidth: "0", fontSize: "14px" }}><span style={{ display: "block", color: "#4F5973" }}>Quận</span><span style={{ fontWeight: "700" }}>{u.district_name ?? "—"}</span></div>
                    <div style={{ minWidth: "0", fontSize: "14px" }}><span style={{ display: "block", color: "#4F5973" }}>Tài khoản nhận tiền</span><span className="num" style={{ fontWeight: "700", overflowWrap: "anywhere", color: u.account ? undefined : "#B91C2E" }}>{bankText(u.account)}</span></div>
                    <div className="q-act">{canAdmin && <button type="button" className="btn btn-ink btn-sm" onClick={() => patch.mutate({ id: u.id, body: { verified: true }, done: `Đã xác minh tài khoản nhận tiền cho ${u.name}.` })} disabled={patch.isPending} aria-label={`Xác minh ngân hàng cho ${u.name}`}>{CHECK}Xác minh ngân hàng</button>}</div>
                  </li>
                ))}
              </ul>
            </>
          )}
          {data && queue.length === 0 && <p className="q-done">{CHECK}Mọi tài khoản nhận tiền đã được xác minh. Không còn việc chờ.</p>}
        </section>

        <section aria-labelledby="acc-h" style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <h2 id="acc-h" className="sr">Danh sách tài khoản</h2>
          <div className="tools">
            <div role="tablist" aria-label="Nhóm tài khoản hệ thống" className="seg" style={{ background: "#E9EEF5" }}>{TABS.map((t) => <button key={t.id} type="button" role="tab" className="seg-btn" aria-selected={tab === t.id} onClick={() => pickTab(t.id)}>{t.label}</button>)}</div>
            <div className="tools-r">
              <SearchBox label="Tìm kiếm tài khoản" value={q} onChange={setQ} placeholder="Tìm theo tên, số điện thoại hoặc email" style={{ flex: "1 1 280px", minWidth: "0" }} />
              <label className="a-sel"><span className="sr">{tab === "staff" ? "Vai trò" : "Quận"}</span><select className="field" value={filter} onChange={(ev) => setFilter(ev.target.value)}>{filterOpts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
              <label className="a-sel"><span className="sr">Trạng thái</span><select className="field" value={st} onChange={(ev) => setSt(ev.target.value)}>{stOpts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
            </div>
          </div>

          {accounts.isPending && <p role="status" style={{ margin: "0", color: "#4F5973" }}>Đang tải danh sách tài khoản…</p>}
          {accounts.isError && (
            <div className="card" role="alert" style={{ padding: "24px", display: "flex", flexWrap: "wrap", gap: "12px 24px", alignItems: "center", justifyContent: "space-between" }}>
              <p style={{ margin: "0", fontWeight: "700" }}>Không tải được danh sách tài khoản.</p>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => accounts.refetch()}>Thử lại</button>
            </div>
          )}

          {tab === "sellers" && (
            <>
              <p className="u-note"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg><span>Người mua chỉ thấy “Người bán ở Cầu Giấy”. Họ tên, số điện thoại và tài khoản nhận tiền chỉ nhân viên ReFit thấy.</span></p>
              {sellers.length > 0 && (
                <div>
                  <div className="u-cols u-s" aria-hidden="true"><span>Người bán</span><span>Quận</span><span className="u-n">Đang bán</span><span className="u-n">Đã bán</span><span className="u-n">Đã chi trả</span><span>Xác minh</span><span /></div>
                  <ul className="u-list" aria-label="Danh sách Người bán">
                    {sellers.map((u) => {
                      const items = bySeller.get(u.code);
                      const lives = (items ?? []).filter((l) => l.status === "live");
                      const waiting = (items ?? []).filter((l) => l.status === "inspected");
                      const sold = (items ?? []).filter((l) => l.status === "sold");
                      const paid = (items ?? []).filter((l) => l.payout?.status === "paid");
                      const held = (items ?? []).filter((l) => l.payout?.status === "held");
                      const paidSum = paid.reduce((n, l) => n + (l.payout?.amount ?? 0), 0);
                      const heldSum = held.reduce((n, l) => n + (l.payout?.amount ?? 0), 0);
                      const total = paidSum + heldSum;
                      const combos = [...new Set(lives.flatMap((l) => l.combo_codes))].map((c) => `${lives.filter((l) => l.combo_codes.includes(c)).map((l) => l.code).join(" và ")} nằm trong ${c}`);
                      return (
                        <li key={u.id} className="u-item" data-open={open === u.id}>
                          <div className="u-row u-s">
                            <div className="u-c u-name"><strong style={{ display: "block" }}>{u.name}</strong><span className="num" style={{ fontSize: "14px", color: "#4F5973" }}>{u.phone ? phone(u.phone) : u.email}</span></div>
                            <div className="u-c" data-label="Quận" style={{ fontSize: "15px" }}>{u.district_name ?? "—"}</div>
                            <div className="u-c u-n num" data-label="Tin đang bán" style={{ fontWeight: "700" }}>{u.live}</div>
                            <div className="u-c u-n num" data-label="Món đã bán" style={{ fontWeight: "700" }}>{items ? sold.length : "—"}</div>
                            <div className="u-c u-n num" data-label="Đã chi trả" style={{ whiteSpace: "nowrap", fontWeight: "700", color: u.paid_total ? "#0E1635" : "#65708A" }}>{vnd(u.paid_total)}</div>
                            <div className="u-c">{tag(sellerStatus(u))}</div>
                            {toggleButton(u)}
                          </div>
                          {open === u.id && (
                            <div className="u-more" id={`m-${u.id}`}>
                              {!items && <p role="status" style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>{listings.isError ? "Không tải được tin đăng của người bán." : "Đang tải tin đăng…"}</p>}
                              {items && (
                                <div className="u-split">
                                  <div style={{ flex: "1 1 480px", minWidth: "0" }}>
                                    <h3 className="u-h">Tin đang bán và đồng hồ 14 ngày</h3>
                                    <p style={{ margin: "0 0 10px", fontSize: "13px", color: "#4F5973" }}>Ngày 1 là ngày lên sàn. Vạch đen là mốc cam kết ngày 14; phần xanh lá là từ ngày 15, hoa hồng ReFit giảm 30% và phần chênh trả thêm cho người bán.</p>
                                    {lives.length === 0 && <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>Không có tin đang bán.</p>}
                                    <ul style={{ margin: "0", padding: "0" }}>
                                      {lives.map((l) => {
                                        const day = l.day ?? 1;
                                        return (
                                          <li key={l.code} className="lv">
                                            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "2px 16px", fontSize: "14px" }}><span style={{ minWidth: "0" }}><span className="num" style={{ color: "#4F5973" }}>{l.code}</span> · <strong>{l.title}</strong></span><span className="num" style={{ fontWeight: "700", whiteSpace: "nowrap", color: l.reduced ? "#006B46" : "#0E1635" }}>{l.reduced ? `Ngày ${day} · hoa hồng đã giảm 30%` : listingDay(day)}</span></div>
                                            <div className="clock" role="img" aria-label={`Ngày ${day} kể từ khi lên sàn, mốc cam kết là ngày ${COMMIT_DAYS}`}><span className="c1" style={{ width: pct(Math.min(day, COMMIT_DAYS) / 21) }} /><span className="c2" style={{ width: pct(Math.min(Math.max(day - COMMIT_DAYS, 0), 7) / 21) }} /><span className="mk" /></div>
                                            <span className="num" style={{ fontSize: "13px", color: "#4F5973" }}>Giá gốc {vnd(l.seller_price)} · hoa hồng {l.commission_pct}% {vnd(l.commission)}{l.reduced ? ` (từ ${vnd(l.base_commission)})` : ""} · phí sàn {vnd(l.platform_fee)} · giá đăng {vnd(l.listed_price)} · người bán nhận {vnd(l.seller_gets)}</span>
                                            {l.reduced && <span className="u-bonus">Thêm {vnd(l.bonus)} từ ngày 15, đã gồm trong tiền người bán nhận</span>}
                                          </li>
                                        );
                                      })}
                                    </ul>
                                    {waiting.map((l) => (
                                      <p key={l.code} style={{ margin: "10px 0 0", fontSize: "14px", display: "flex", flexWrap: "wrap", gap: "6px 10px", alignItems: "center" }}><span className="pill st-prep">Chờ người bán đồng ý phí</span><span className="num">{l.code} {l.title} · hoa hồng {l.commission_pct}% {vnd(l.commission)} · giá đăng {vnd(l.listed_price)} · {l.appointment_code}</span></p>
                                    ))}
                                  </div>
                                  <div style={{ flex: "1 1 340px", minWidth: "0", display: "flex", flexDirection: "column", gap: "14px" }}>
                                    <div>
                                      <h3 className="u-h">Đã chi trả và sắp chi trả</h3>
                                      {total > 0 ? (
                                        <>
                                          <div className="split" role="img" aria-label={`Đã chi trả ${vnd(paidSum)}${heldSum ? `, chờ trả ${vnd(heldSum)}` : ""}`}><span style={{ background: "#008053", width: pct(paidSum / total) }} /><span style={{ background: "#8CCEE8", width: pct(heldSum / total) }} /></div>
                                          <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginTop: "8px", fontSize: "13px" }}>
                                            <span><span className="key" style={{ background: "#008053" }} />Đã chi trả <strong className="num">{vnd(paidSum)}</strong> <span style={{ color: "#4F5973" }}>{paid.map((l) => ` · ${l.payout!.code} · ${l.payout!.paid_at ? dayMonth(l.payout!.paid_at) : dayMonth(l.payout!.release_on)} · ${l.code}`).join("")}</span></span>
                                            {heldSum > 0 && <span><span className="key" style={{ background: "#8CCEE8" }} />Chờ trả <strong className="num">{vnd(heldSum)}</strong> <span style={{ color: "#4F5973" }}>{held.map((l) => ` · ngày ${dayMonth(l.payout!.release_on)} · ${l.code}${l.return_until ? `, hết hạn đổi trả ${dayMonth(l.return_until)}` : ""}`).join("")}</span></span>}
                                          </div>
                                        </>
                                      ) : (
                                        <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>Chưa có khoản chi trả. Tiền bán hàng được chuyển trong 24 giờ sau khi hết 7 ngày đổi trả.</p>
                                      )}
                                    </div>
                                    <dl className="u-dl">
                                      <div><dt>Món đã bán</dt><dd className="num">{sold.length ? `${sold.length} món (${sold.map((l) => l.code).join(" · ")})` : "Chưa có món đã bán"}</dd></div>
                                      <div><dt>Tài khoản nhận tiền</dt><dd className="num">{bankText(u.account)}</dd></div>
                                      <div style={{ gridColumn: "1 / -1" }}><dt>Combo</dt><dd>{combos.length ? `${combos.join("; ")}.` : "Không có món nào trong combo."}</dd></div>
                                    </dl>
                                  </div>
                                </div>
                              )}
                              {confirm === u.id ? confirmCard(u, "Các đơn hàng và khoản chi trả đã phát sinh vẫn được xử lý theo quy định.") : (
                                <div className="u-acts">
                                  <Link className="btn btn-ghost btn-sm" to="/admin/listings">Xem tin đăng</Link>
                                  {sellerStatus(u) === "pending" && <a className="btn btn-text btn-sm" href="#can-xu-ly">Xác minh ở mục Cần xử lý</a>}
                                  {lockButton(u)}
                                </div>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </>
          )}

          {tab === "buyers" && buyers.length > 0 && (
            <div>
              <div className="u-cols u-b" aria-hidden="true"><span>Người mua</span><span>Khu vực nhận hàng</span><span className="u-n">Đơn hàng</span><span className="u-n">Đổi trả</span><span>Trạng thái</span><span /></div>
              <ul className="u-list" aria-label="Danh sách Người mua">
                {buyers.map((u) => (
                  <li key={u.id} className="u-item" data-open={open === u.id}>
                    <div className="u-row u-b">
                      <div className="u-c u-name"><strong style={{ display: "block" }}>{u.name}</strong><span className="num" style={{ fontSize: "14px", color: "#4F5973" }}>{u.phone ? phone(u.phone) : u.email}</span></div>
                      <div className="u-c u-wide" data-label="Khu vực nhận hàng" style={{ fontSize: "15px" }}>{u.district_name ?? "—"}</div>
                      <div className="u-c u-n num" data-label="Đơn hàng" style={{ fontWeight: "700" }}>{u.orders} đơn</div>
                      <div className="u-c u-n num" data-label="Yêu cầu đổi trả" style={{ fontWeight: "700" }}>{u.returns ? `${u.returns} yêu cầu` : "Không có"}</div>
                      <div className="u-c">{tag(accountStatus(u))}</div>
                      {toggleButton(u)}
                    </div>
                    {open === u.id && (
                      <div className="u-more" id={`m-${u.id}`}>
                        <BuyerHistory code={u.code} />
                        {u.email && u.phone && <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>Email: {u.email}</p>}
                        {confirm === u.id ? confirmCard(u, "Các đơn hàng và khoản chi trả đã phát sinh vẫn được xử lý theo quy định.") : (
                          <div className="u-acts">
                            <Link className="btn btn-ghost btn-sm" to="/admin/orders">Xem đơn</Link>
                            <Link className="btn btn-ghost btn-sm" to="/admin/returns">Xem đổi trả</Link>
                            {lockButton(u)}
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {tab === "staff" && (
            <>
              <p className="u-note"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg><span>Chỉ tài khoản có vai trò Quản trị mới được thêm nhân viên, thay đổi phân quyền hoặc khóa tài khoản nội bộ.</span></p>
              {staff.length > 0 && (
                <div>
                  <div className="u-cols u-f" aria-hidden="true"><span>Nhân viên</span><span>Vai trò</span><span>Khu vực phụ trách</span><span>Trạng thái</span><span /></div>
                  <ul className="u-list" aria-label="Danh sách Nhân viên nội bộ">
                    {staff.map((u) => {
                      const role = u.role as StaffRole;
                      const me = u.id === meId;
                      return (
                        <li key={u.id} className="u-item" data-open={open === u.id}>
                          <div className="u-row u-f">
                            <div className="u-c u-name"><strong style={{ display: "block" }}>{me ? `${u.name} (bạn)` : u.name}</strong><span style={{ fontSize: "14px", color: "#4F5973", overflowWrap: "anywhere" }}>{u.email}</span></div>
                            <div className="u-c u-wide" data-label="Vai trò"><select className="field rf-sel" value={role} disabled={!canAdmin || me || patch.isPending} onChange={(ev) => setRole(u, ev.target.value as StaffRole)} aria-label={`Đổi phân quyền ${u.name}`}>{STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></div>
                            <div className="u-c u-wide" data-label="Khu vực phụ trách"><span className="sr">{areaText(u.districts)}</span><div className="dists" aria-hidden="true">{DISTRICT_KEYS.map((k) => <span key={k} className={!u.districts?.length || u.districts.includes(k) ? "dz on" : "dz"}>{DISTRICT_NAME[k]}</span>)}</div></div>
                            <div className="u-c">{tag(accountStatus(u))}</div>
                            {toggleButton(u)}
                          </div>
                          {roleErr === u.id && <p className="err" role="alert" style={{ margin: "0", padding: "0 20px 14px" }}>Không thể hạ quyền hoặc khóa tài khoản Quản trị đang hoạt động duy nhất.</p>}
                          {open === u.id && (
                            <div className="u-more" id={`m-${u.id}`}>
                              <dl className="u-dl">
                                <div><dt>Phạm vi quyền</dt><dd style={{ fontWeight: "500" }}>{ROLE_SCOPE[role]}</dd></div>
                                <div><dt>Khu vực phụ trách</dt><dd>{areaText(u.districts)}</dd></div>
                                <div><dt>Số điện thoại</dt><dd className="num">{u.phone ? <a href={`tel:${u.phone}`}>{phone(u.phone)}</a> : "Chưa có"}</dd></div>
                              </dl>
                              {confirm === u.id ? confirmCard(u, "Các việc đã giao cho nhân viên này cần được chuyển cho người khác.") : u.actions.length > 0 && <div className="u-acts">{lockButton(u, isLastAdmin(u))}</div>}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              <details className="u-fold">
                <summary>Phạm vi quyền theo vai trò · {STAFF_JOBS.length} việc × {STAFF_ROLES.length} vai trò<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginLeft: "auto" }}><path d="m6 9 6 6 6-6" /></svg></summary>
                <div style={{ overflowX: "auto", paddingBottom: "20px" }}>
                  <table className="mx" style={{ minWidth: "640px" }}>
                    <caption className="sr">Việc mỗi vai trò được làm</caption>
                    <thead><tr><th scope="col" style={{ textAlign: "left" }}>Công việc</th>{STAFF_ROLES.map((r) => <th key={r} scope="col">{ROLE_LABEL[r]}</th>)}</tr></thead>
                    <tbody>
                      {STAFF_JOBS.map(([label, perm]) => (
                        <tr key={label}>
                          <th scope="row">{label}</th>
                          {STAFF_ROLES.map((r) => (
                            <td key={r}>{can(r, perm) ? <span className="yes" role="img" aria-label={`${ROLE_LABEL[r]}: có quyền`}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span> : <span className="no" role="img" aria-label={`${ROLE_LABEL[r]}: không có quyền`} />}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}

          {data && rowCount === 0 && (
            <div className="card" style={{ padding: "40px 24px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#65708A" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <p style={{ margin: "0", fontWeight: "800", fontSize: "18px" }}>{{ sellers: "Không tìm thấy tài khoản Người bán nào", buyers: "Không tìm thấy tài khoản Người mua nào", staff: "Không có nhân viên nào khớp bộ lọc" }[tab]}</p>
              <p style={{ margin: "0", color: "#4F5973", fontSize: "15px" }}>{{ sellers: "Thử đổi quận, trạng thái xác minh hoặc từ khóa tìm kiếm.", buyers: "Thử đổi từ khóa, khu vực hoặc trạng thái.", staff: "Thử chọn lại vai trò, trạng thái hoặc xóa từ khóa tìm kiếm." }[tab]}</p>
              <button type="button" className="btn btn-text" onClick={() => (setQ(""), setFilter(""), setSt(""))}>Xóa từ khóa và bộ lọc</button>
            </div>
          )}
        </section>
      </div>
    </AdminShell>
  );
}

/** "RF2426 · 416.000 ₫ · QR · Đã giao 12/12, đổi trả đến 19/12" */
function orderLine(o: S["OrderOut"]) {
  const combos = [...new Set(o.lines.flatMap((l) => l.combo_code ?? []))].map((c) => `Combo ${c}`);
  const status = o.completed ? "Hoàn tất"
    : o.status === "cancelled" ? `Đã hủy${o.cancelled_at ? ` ${dayMonth(o.cancelled_at)}` : ""}`
    : o.status === "delivered" ? `Đã giao${o.delivered_on ? ` ${dayMonth(o.delivered_on)}` : ""}${o.return_open && o.return_until ? `, đổi trả đến ${dayMonth(o.return_until)}` : ""}`
    : `${ORDER_STATUS[o.status].label}, giao dự kiến ${dayMonth(o.delivery_date)}`;
  return [o.code, ...combos, vnd(o.total), o.payment.toUpperCase(), status].join(" · ");
}

/** "DT-1046 · RF-DB-0158 đèn không sáng · Chấp nhận, đã hoàn 176.000 ₫" */
function returnLine(r: S["ReturnOut"]) {
  const words = r.description.trim().replace(/\.$/, "");
  const status = r.status === "refunded" ? (r.resolution === "swap" ? "Chấp nhận, đã đổi món" : `Chấp nhận, đã hoàn ${vnd(r.refund_amount ?? r.listed_price)}`)
    : r.status === "accepted" ? "Chấp nhận, chờ thu hồi" : RETURN_STATUS[r.status].label;
  return `${r.code} · ${r.listing.code} ${words.charAt(0).toLowerCase()}${words.slice(1)} · ${status}`;
}

function BuyerHistory({ code }: { code: string }) {
  const orders = useAdminOrders();
  const returns = useAdminReturns();
  const note = { margin: "0", fontSize: "14px", color: "#4F5973" };
  if (orders.isError || returns.isError) return <p role="alert" style={note}>Không tải được đơn hàng của người mua này. <button type="button" className="btn btn-text btn-sm" onClick={() => { orders.refetch(); returns.refetch(); }}>Thử lại</button></p>;
  if (!orders.data || !returns.data) return <p role="status" style={note}>Đang tải đơn hàng…</p>;
  const mine = orders.data.orders.filter((o) => o.buyer_code === code);
  const codes = new Set(mine.map((o) => o.code));
  const asked = returns.data.returns.filter((r) => codes.has(r.order_code));
  if (mine.length === 0) return <p style={note}>Chưa có đơn hàng nào.</p>;
  const list = (rows: string[]) => <ul style={{ margin: "0", padding: "0 0 0 18px", fontSize: "14px", display: "flex", flexDirection: "column", gap: "4px" }}>{rows.map((r) => <li key={r} className="num">{r}</li>)}</ul>;
  return (
    <div className="u-split">
      <div style={{ flex: "1 1 420px", minWidth: "0" }}><h3 className="u-h">Đơn hàng</h3>{list(mine.map(orderLine))}</div>
      <div style={{ flex: "1 1 360px", minWidth: "0" }}><h3 className="u-h">Yêu cầu Đổi trả 7 ngày</h3>{asked.length ? list(asked.map(returnLine)) : <p style={note}>Chưa có yêu cầu đổi trả.</p>}</div>
    </div>
  );
}
