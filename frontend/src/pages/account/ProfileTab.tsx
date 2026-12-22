import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { addAddress, changePassword, deleteAddress, saveProfile, setDefaultAddress, useAddressChange, useAddresses } from "../../api/account";
import { ME_KEY, type Me } from "../../api/auth";
import { ApiError } from "../../api/client";
import { StatusPill } from "../../components/StatusPill";
import { useToast } from "../../components/Toast";
import { phone as fmtPhone } from "../../lib/format";
import { passwordOk, passwordStrength } from "../../lib/password";
import { DISTRICT_KEY, DISTRICTS, type District } from "../../lib/site";

const fail = (e: unknown) => (e instanceof ApiError ? e.detail : "Có lỗi xảy ra, vui lòng thử lại.");
const phoneDigits = (v: string) => v.replace(/[\s.]/g, "");
const isPhone = (v: string) => /^0\d{9}$/.test(phoneDigits(v));
const focus = (id: string) => document.getElementById(id)?.focus();

const CARD = { display: "flex", flexDirection: "column", gap: "18px" } as const;
const FORM = { display: "flex", flexDirection: "column", gap: "16px" } as const;
const H2 = { margin: "0", fontSize: "20px", fontWeight: "800" } as const;
const Err = ({ text }: { text?: string }) => (text ? <p className="err" role="alert">{text}</p> : null);

export function ProfileTab({ me }: { me: Me }) {
  return <><InfoCard me={me} /><AddressCard /><PasswordCard /></>;
}

type InfoErrors = Partial<Record<"name" | "phone" | "email", string>>;

function InfoCard({ me }: { me: Me }) {
  const [editing, setEditing] = useState(false);
  return (
    <section className="card" aria-labelledby="pf-info-h" style={CARD}>
      <div className="row-between" style={{ alignItems: "center" }}><h2 id="pf-info-h" style={H2}>Thông tin cá nhân</h2>
        {!editing && <button type="button" className="btn btn-ghost btn-sm" style={{ minHeight: "44px" }} onClick={() => setEditing(true)} aria-expanded="false">Sửa thông tin</button>}</div>
      {editing ? <InfoForm me={me} onClose={() => setEditing(false)} /> : (
        <dl className="pf-dl">
          <div><dt>Họ và tên</dt><dd>{me.name}</dd></div>
          <div><dt>Số điện thoại</dt><dd className="num">{me.phone ? fmtPhone(me.phone) : "Chưa thêm"}</dd></div>
          <div><dt>Email nhận thông báo</dt><dd style={me.email ? undefined : { fontWeight: "500", color: "#4F5973" }}>{me.email ?? "Chưa thêm"}</dd></div>
        </dl>
      )}
    </section>
  );
}

function InfoForm({ me, onClose }: { me: Me; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState(me.name);
  const [phone, setPhone] = useState(fmtPhone(me.phone ?? ""));
  const [email, setEmail] = useState(me.email ?? "");
  const [errs, setErrs] = useState<InfoErrors>({});

  const show = (next: InfoErrors) => {
    setErrs(next);
    const first = (["name", "phone", "email"] as const).find((k) => next[k]);
    if (first) focus(`pf-${first}`);
    return !first;
  };
  const save = useMutation({
    mutationFn: saveProfile,
    onSuccess: (user) => { qc.setQueryData(ME_KEY, user); toast("Đã cập nhật thông tin cá nhân."); onClose(); },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) show(e.detail.startsWith("Email") ? { email: e.detail } : { phone: e.detail });
      else toast(fail(e));
    },
  });
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const ok = show({
      ...(!name.trim() && { name: "Vui lòng nhập họ và tên." }),
      ...(!isPhone(phone) && { phone: "Số điện thoại chưa đúng định dạng." }),
      ...(email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && { email: "Địa chỉ email chưa đúng định dạng." }),
    });
    if (ok) save.mutate({ name: name.trim(), phone: phoneDigits(phone), email: email.trim() || null });
  };

  return (
    <form className="rise" noValidate onSubmit={submit} style={FORM}>
      <div className="grid2">
        <div><label className="label" htmlFor="pf-name">Họ và tên</label><input id="pf-name" className="field" autoComplete="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errs.name} /><Err text={errs.name} /></div>
        <div><label className="label" htmlFor="pf-phone">Số điện thoại</label><input id="pf-phone" className="field num" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!errs.phone} /><Err text={errs.phone} /></div>
      </div>
      <div><label className="label" htmlFor="pf-email">Email nhận thông báo (không bắt buộc)</label><input id="pf-email" className="field" type="email" autoComplete="email" maxLength={200} placeholder="Ví dụ: minhanh@example.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errs.email} /><Err text={errs.email} /></div>
      <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}><button type="submit" className="btn btn-ink" disabled={save.isPending}>Lưu thông tin</button><button type="button" className="btn btn-text" onClick={onClose}>Hủy</button></div>
    </form>
  );
}

function AddressCard() {
  const toast = useToast();
  const { data: addresses, isError } = useAddresses();
  const [adding, setAdding] = useState(false);
  const [delArm, setDelArm] = useState<number | null>(null);
  const makeDefault = useAddressChange(setDefaultAddress);
  const remove = useAddressChange(deleteAddress);
  const busy = makeDefault.isPending || remove.isPending;

  const onDefault = (id: number) => {
    setDelArm(null);
    makeDefault.mutate(id, { onError: (e) => toast(fail(e)) });
  };
  const onDelete = (id: number) => {
    if (delArm !== id) return setDelArm(id);
    setDelArm(null);
    remove.mutate(id, { onSuccess: () => toast("Đã xóa địa chỉ."), onError: (e) => toast(fail(e)) });
  };

  return (
    <section className="card" aria-labelledby="pf-addr-h" style={{ ...CARD, gap: "16px" }}>
      <div className="row-between" style={{ alignItems: "center" }}><h2 id="pf-addr-h" style={H2}>Địa chỉ nhận hàng</h2>
        {!adding && <button type="button" className="btn btn-ghost btn-sm" style={{ minHeight: "44px" }} onClick={() => setAdding(true)} aria-expanded="false">Thêm địa chỉ mới</button>}</div>
      {isError && <p className="err" role="alert" style={{ margin: "0" }}>Không tải được địa chỉ. Tải lại trang để thử lại.</p>}
      {addresses?.length === 0 && !adding && <p className="muted" style={{ margin: "0" }}>Bạn chưa lưu địa chỉ nào. Địa chỉ mặc định được điền sẵn khi đặt hàng.</p>}
      {!!addresses?.length && (
        <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "10px" }}>
          {addresses.map((a) => (
            <li key={a.id} style={{ display: "flex", flexWrap: "wrap", gap: "10px 16px", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderRadius: "12px", background: "#FAFBFA", border: "1.5px solid #D9E0EA" }}>
              <div style={{ minWidth: "0", flex: "1 1 260px" }}><strong style={{ display: "block" }}>{a.name} · <span className="num">{fmtPhone(a.phone)}</span>{a.is_default && <StatusPill tone="st-done" style={{ marginLeft: "8px" }}>Mặc định</StatusPill>}</strong><span className="muted" style={{ fontSize: "15px", overflowWrap: "anywhere" }}>{a.detail}, {a.district_name}, Hà Nội</span></div>
              {!a.is_default && <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}><button type="button" className="btn btn-ghost btn-sm" style={{ minHeight: "44px" }} disabled={busy} onClick={() => onDefault(a.id)} aria-label={`Đặt ${a.detail} làm mặc định`}>Đặt làm mặc định</button><button type="button" className="btn btn-text" style={{ color: "#B91C2E" }} disabled={busy} onClick={() => onDelete(a.id)} aria-label={delArm === a.id ? `Bấm lần nữa để xóa ${a.detail}` : `Xóa ${a.detail}`}>{delArm === a.id ? "Bấm lần nữa để xóa" : "Xóa"}</button></div>}
            </li>
          ))}
        </ul>
      )}
      {adding && <AddressForm onClose={() => setAdding(false)} />}
    </section>
  );
}

function AddressForm({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [district, setDistrict] = useState<District | "">("");
  const [detail, setDetail] = useState("");
  const [tried, setTried] = useState(false);
  const add = useAddressChange(addAddress);
  const bad = { name: !name.trim(), phone: !isPhone(phone), district: !district, detail: !detail.trim() };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const first = (["name", "phone", "district", "detail"] as const).find((k) => bad[k]);
    if (first || !district) {
      setTried(true);
      return focus(`ad-${first}`);
    }
    add.mutate({ name: name.trim(), phone: phoneDigits(phone), district: DISTRICT_KEY[district], detail: detail.trim() }, {
      onSuccess: () => { toast("Đã thêm địa chỉ nhận hàng mới."); onClose(); },
      onError: (e) => toast(fail(e)),
    });
  };

  return (
    <form className="rise" noValidate onSubmit={submit} aria-labelledby="addr-f-h" style={{ ...FORM, paddingTop: "16px", borderTop: "1px solid #E9EEF5" }}>
      <h3 id="addr-f-h" style={{ margin: "0", fontSize: "17px", fontWeight: "800" }}>Thêm địa chỉ nhận hàng mới</h3>
      <div className="grid2">
        <div><label className="label" htmlFor="ad-name">Tên người nhận</label><input id="ad-name" className="field" autoComplete="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && bad.name} /></div>
        <div><label className="label" htmlFor="ad-phone">Số điện thoại người nhận</label><input id="ad-phone" className="field num" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={tried && bad.phone} /></div>
      </div>
      <div className="grid2">
        <div><label className="label" htmlFor="ad-district">Quận tại Hà Nội</label><select id="ad-district" className="field" value={district} onChange={(e) => setDistrict(DISTRICTS.find((d) => d === e.target.value) ?? "")} aria-invalid={tried && bad.district}><option value="">Chọn quận</option>{DISTRICTS.map((d) => <option key={d}>{d}</option>)}</select></div>
        <div><label className="label" htmlFor="ad-detail">Địa chỉ chi tiết</label><input id="ad-detail" className="field" autoComplete="street-address" maxLength={300} value={detail} onChange={(e) => setDetail(e.target.value)} aria-invalid={tried && bad.detail} /></div>
      </div>
      <p className="hint" style={{ margin: "0" }}>ReFit hiện giao hàng tại 8 quận nội thành Hà Nội: {DISTRICTS.join(", ")}.</p>
      {tried && Object.values(bad).some(Boolean) && <p className="err" role="alert" style={{ margin: "0" }}>Vui lòng nhập đủ thông tin địa chỉ nhận hàng.</p>}
      <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}><button type="submit" className="btn btn-ink" disabled={add.isPending}>Lưu địa chỉ</button><button type="button" className="btn btn-text" onClick={onClose}>Hủy</button></div>
    </form>
  );
}

const NO_PASSWORDS = { cur: "", next: "", again: "" };
type PasswordErrors = Partial<Record<keyof typeof NO_PASSWORDS, string>>;

function PasswordCard() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState(NO_PASSWORDS);
  const [errs, setErrs] = useState<PasswordErrors>({});
  const strength = passwordStrength(pw.next);

  const show = (next: PasswordErrors) => {
    setErrs(next);
    const first = (["cur", "next", "again"] as const).find((k) => next[k]);
    if (first) focus(`pw-${first}`);
    return !first;
  };
  const save = useMutation({
    mutationFn: changePassword,
    onSuccess: () => { setPw(NO_PASSWORDS); setOpen(false); toast("Đã đổi mật khẩu thành công."); },
    onError: (e) => (e instanceof ApiError && e.status === 403 ? show({ cur: e.detail }) : toast(fail(e))),
  });
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const ok = show({
      ...(!pw.cur && { cur: "Vui lòng nhập mật khẩu hiện tại." }),
      ...(!passwordOk(pw.next) ? { next: "Mật khẩu mới cần có ít nhất 8 ký tự, gồm cả chữ và số." } : pw.next !== pw.again && { again: "Mật khẩu nhập lại chưa khớp." }),
    });
    if (ok) save.mutate({ current: pw.cur, new: pw.next });
  };

  return (
    <details className="fold card" style={{ padding: "8px 24px" }} open={open}>
      <summary onClick={(e) => { e.preventDefault(); setOpen(!open); setErrs({}); }}>Đổi mật khẩu<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg></summary>
      <form noValidate onSubmit={submit} style={{ ...FORM, padding: "12px 0 18px", borderTop: "1px solid #E9EEF5" }}>
        <div style={{ maxWidth: "420px" }}><label className="label" htmlFor="pw-cur">Mật khẩu hiện tại</label><input id="pw-cur" className="field" type="password" autoComplete="current-password" value={pw.cur} onChange={(e) => setPw({ ...pw, cur: e.target.value })} aria-invalid={!!errs.cur} /><Err text={errs.cur} /></div>
        <div className="grid2">
          <div><label className="label" htmlFor="pw-next">Mật khẩu mới</label><input id="pw-next" className="field" type="password" autoComplete="new-password" aria-describedby="pw-hint" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} aria-invalid={!!errs.next} /><div className="meter" aria-hidden="true">{[1, 2, 3].map((n) => <span key={n} className={n <= strength.bars ? "on" : ""}></span>)}</div><p id="pw-hint" className="hint">Tối thiểu 8 ký tự, gồm cả chữ và số.{pw.next && <strong style={{ color: "#0E1635" }}> Độ mạnh: {strength.label}</strong>}</p><Err text={errs.next} /></div>
          <div><label className="label" htmlFor="pw-again">Nhập lại mật khẩu mới</label><input id="pw-again" className="field" type="password" autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} aria-invalid={!!errs.again} /><Err text={errs.again} /></div>
        </div>
        <div className="m-stack" style={{ display: "flex" }}><button type="submit" className="btn btn-ink" disabled={save.isPending}>Cập nhật mật khẩu</button></div>
      </form>
    </details>
  );
}
