import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, Fragment } from "react";
import { Link, useNavigate } from "react-router";
import { useMe } from "../api/auth";
import { api, imageUrl, uploadImage } from "../api/client";
import type { components } from "../api/schema";
import { QrCode } from "../components/QrCode";
import { StoreLayout } from "../components/StoreLayout";
import { useToast } from "../components/Toast";
import { isoDate, phone as formatPhone, vnd } from "../lib/format";
import { DISTRICT_KEY, DISTRICT_NAME, type District } from "../lib/site";
import { SLOTS } from "../lib/status";
import { addDays, errorText, localDate, SLOT_ORDER, weekday, type Appointment, type Slot } from "./partner/shared";
import { estimate, parsePrice, priceError } from "./sell/estimate";
import { isBulky, MAX_CM, MAX_KG, parseCm, parseKg } from "../lib/size";
import { comboCheck, CORE, GROUPS, typeLabel, type Group, type ItemType } from "./sell/items";
import "./Sell.css";

type SellIn = components["schemas"]["SellIn"];

const MAX_PHOTOS = 6;
const COMBO_IMG: Record<"hoc_tap" | "sua_soan", string> = { hoc_tap: "combo-ht01", sua_soan: "combo-ss01" };
const SLOT_KIND: Record<Slot, "am" | "pm" | "eve"> = { morning: "am", afternoon: "pm", evening: "eve" };
/** The money rule's worked examples: one above and one at the 200.000 ₫ step, one below. */
const EXAMPLES = [600_000, 200_000, 140_000];
/** The seller price behind the sample tem's numbers. */
const TEM_PRICE = 300_000;

interface Photo {
  key: number;
  url: string;
  /** Resolves to the uploaded image id. */
  id: Promise<string>;
}
interface Row {
  k: number;
  group: Group | "";
  type: ItemType | "";
  name: string;
  desc: string;
  price: string;
  length: string;
  width: string;
  height: string;
  weight: string;
  material: string;
  photos: Photo[];
  photoErr: string;
}

const blankRow = (k: number): Row => ({ k, group: "", type: "", name: "", desc: "", price: "", length: "", width: "", height: "", weight: "", material: "", photos: [], photoErr: "" });
/** aria-pressed / aria-invalid values. */
const tf = (b: boolean): "true" | "false" => (b ? "true" : "false");
const pct = (a: number, b: number) => (b > 0 ? ((a / b) * 100).toFixed(2) + "%" : "0%");

export default function Sell() {
  const toast = useToast();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const [rowsState, setRows] = useState<Row[]>([blankRow(1)]);
  const nextK = useRef(2);
  const [bundleOn, setBundle] = useState(false);
  const photoSeq = useRef(0);
  const [desc, setDesc] = useState("");
  const [fullname, setFullname] = useState("");
  const [phone, setPhone] = useState("");
  const [district, setDistrict] = useState("");
  const [address, setAddress] = useState("");
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState<Slot | "">("");
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentAppt, setSent] = useState<Appointment | null>(null);
  const [late, setLate] = useState(false);

  // A signed-in seller sells as themselves: prefill what the account already knows.
  useEffect(() => {
    if (!me) return;
    setFullname((v) => v || me.name);
    setPhone((v) => v || (me.phone ? formatPhone(me.phone) : ""));
    const known = me.district;
    if (known) setDistrict((v) => v || DISTRICT_NAME[known]);
  }, [me]);

  // After a failed submit the error summary sits at the top of the form; after success the confirmation replaces it.
  useEffect(() => {
    if (tried || sentAppt) document.getElementById("dang-ban")?.scrollIntoView({ block: "start" });
  }, [tried, sentAppt]);

  const upd = (k: number, patch: Partial<Row>) => setRows((list) => list.map((r) => (r.k === k ? { ...r, ...patch } : r)));

  const attr = (b: boolean) => tf(tried && b);

  /** Upload the picked files into row `k`, keeping its photos at 6 or fewer. */
  const onFiles = (k: number, have: number) => (e: ChangeEvent<HTMLInputElement>) => {
    const room = MAX_PHOTOS - have;
    let err = "";
    const good: Photo[] = [];
    for (const f of Array.from(e.target.files ?? [])) {
      if (!/^image\/(jpeg|png)$/.test(f.type)) { err = "Chỉ hỗ trợ ảnh định dạng JPG hoặc PNG."; continue; }
      if (f.size > 5 * 1024 * 1024) { err = "Ảnh vượt quá 5 MB, vui lòng chọn ảnh nhẹ hơn."; continue; }
      if (good.length >= room) continue;
      const key = ++photoSeq.current;
      const id = uploadImage(f);
      id.catch((x) => { setRows((list) => list.map((r) => ({ ...r, photos: r.photos.filter((p) => p.key !== key) }))); toast(errorText(x)); });
      good.push({ key, url: URL.createObjectURL(f), id });
    }
    setRows((list) => list.map((r) => (r.k === k ? { ...r, photos: [...r.photos, ...good], photoErr: err } : r)));
    e.target.value = "";
  };

  const rows = rowsState.map((r, i) => {
    const n = parsePrice(r.price);
    const priceErr = priceError(n);
    const est = priceErr ? null : estimate(n);
    const sides = [r.length, r.width, r.height];
    const sidesOk = sides.every((s) => parseCm(s) !== null);
    const weightOk = parseKg(r.weight) !== null;
    const bad = { group: !r.group, type: !r.type, name: !r.name.trim(), desc: !r.desc.trim(), price: !!priceErr, size: !sidesOk, weight: !weightOk, photos: r.photos.length === 0 };
    const sideTooBig = sides.some((s) => Number(s) > MAX_CM);
    const field = (key: "length" | "width" | "height" | "weight" | "material") => (e: ChangeEvent<HTMLInputElement>) => upd(r.k, { [key]: e.target.value });
    return {
      k: r.k, n: i + 1, group: r.group, type: r.type, name: r.name, desc: r.desc, price: r.price,
      length: r.length, width: r.width, height: r.height, weight: r.weight, material: r.material,
      groupLabel: r.group ? GROUPS[r.group].label + (r.type ? " · " + typeLabel(r.type) : "") : "Chưa chọn nhóm",
      types: r.group ? GROUPS[r.group].types.map(([v, label]) => ({ v, label })) : [],
      noGroup: !r.group,
      canRemove: rowsState.length > 1,
      eGroup: tried && bad.group, eGroupAttr: attr(bad.group),
      eType: tried && bad.type, eTypeAttr: attr(bad.type),
      eName: tried && bad.name, eNameAttr: attr(bad.name),
      eDesc: tried && bad.desc, eDescAttr: attr(bad.desc),
      ePrice: tried && bad.price, ePriceAttr: attr(bad.price),
      eSize: tried && bad.size, sideAttr: (s: string) => attr(parseCm(s) === null),
      eWeight: tried && bad.weight, eWeightAttr: attr(bad.weight),
      ePhoto: tried && bad.photos, ePhotoAttr: attr(bad.photos),
      sizeErr: sideTooBig ? `Mỗi cạnh tối đa ${MAX_CM} cm.` : "Vui lòng nhập đủ dài, rộng, cao (lớn hơn 0 cm).",
      weightErr: Number(r.weight.replace(",", ".")) > MAX_KG ? `Cân nặng tối đa ${MAX_KG} kg.` : "Vui lòng nhập cân nặng hợp lệ (lớn hơn 0 kg).",
      bulky: isBulky({ length_cm: Number(r.length), width_cm: Number(r.width), height_cm: Number(r.height), weight_kg: Number(r.weight.replace(",", ".")) }),
      priceErr: priceErr ?? "",
      est,
      wReceive: est ? pct(est.receive, est.seller) : "0%", wCommission: est ? pct(est.commission, est.seller) : "0%",
      bad,
      photos: r.photos.map((ph, j) => ({ key: ph.key, url: ph.url, n: j + 1, remove: () => upd(r.k, { photos: r.photos.filter((x) => x.key !== ph.key), photoErr: "" }) })),
      photoCountText: `(${r.photos.length}/${MAX_PHOTOS})`,
      canAddPhoto: r.photos.length < MAX_PHOTOS,
      photoErr: r.photoErr,
      onPhotos: onFiles(r.k, r.photos.length),
      onGroup: (e: ChangeEvent<HTMLSelectElement>) => upd(r.k, { group: e.target.value as Group | "", type: "" }),
      onType: (e: ChangeEvent<HTMLSelectElement>) => upd(r.k, { type: e.target.value as ItemType | "" }),
      onName: (e: ChangeEvent<HTMLInputElement>) => upd(r.k, { name: e.target.value }),
      onDesc: (e: ChangeEvent<HTMLTextAreaElement>) => upd(r.k, { desc: e.target.value }),
      onLength: field("length"), onWidth: field("width"), onHeight: field("height"), onWeight: field("weight"), onMaterial: field("material"),
      onPrice: (e: ChangeEvent<HTMLInputElement>) => upd(r.k, { price: e.target.value }),
      onPriceBlur: () => upd(r.k, { price: n ? n.toLocaleString("vi-VN") : "" }),
      remove: () => setRows((list) => list.filter((x) => x.k !== r.k)),
    };
  });

  // Whole set: core items and at least 3 of one group (backend combo rule).
  const types = rowsState.flatMap((r) => (r.type ? [r.type] : []));
  const combo = comboCheck(types);
  const comboGroup = combo.kind === "valid" ? combo.group : null;
  let comboHintText = "";
  if (combo.kind === "partial") {
    const parts = [];
    if (combo.missing.length) parts.push("thêm " + combo.missing.map((t) => typeLabel(t).toLowerCase()).join(" và "));
    if (combo.more > combo.missing.length) parts.push("đủ từ 3 món cùng nhóm");
    comboHintText = "Muốn bán nguyên " + GROUPS[combo.group].label.toLowerCase().replace("combo ", "") + "? Hãy " + parts.join(", ") + " để có thể chọn Chỉ bán cả bộ.";
  }
  const bundle = !!comboGroup && bundleOn;

  const priced = rows.flatMap((r) => (r.est ? [r.est] : []));
  const sum = (f: (e: (typeof priced)[number]) => number) => priced.reduce((a, e) => a + f(e), 0);
  const sumSellerN = sum((e) => e.seller);
  const sumCommissionN = sum((e) => e.commission);
  const sumReceiveN = sum((e) => e.receive);
  const sumListedN = sum((e) => e.listed);

  const phoneDigits = phone.replace(/\D/g, "");
  const ok = {
    items: rows.length > 0 && rows.every((r) => !r.bad.group && !r.bad.type && !r.bad.name && !r.bad.desc && !r.bad.price && !r.bad.size && !r.bad.weight),
    photos: rows.length > 0 && rows.every((r) => !r.bad.photos),
    name: !!fullname.trim(),
    phone: /^0\d{9}$/.test(phoneDigits),
    district: !!district,
    addr: !!address.trim(),
    date: !!date,
    slot: !!slot,
  };
  const phoneErr = phoneDigits ? "Số điện thoại chưa đúng định dạng 10 số tại Việt Nam." : "Vui lòng nhập số điện thoại liên hệ.";
  const errors: { text: string; href: string }[] = [];
  if (rows.length === 0) errors.push({ text: "Vui lòng thêm ít nhất 1 món để đăng bán.", href: "#f-items" });
  rows.forEach((r) => {
    if (r.bad.group) errors.push({ text: "Món #" + r.n + ": Vui lòng chọn nhóm đồ.", href: "#grp-" + r.k });
    else if (r.bad.type) errors.push({ text: "Món #" + r.n + ": Vui lòng chọn loại món.", href: "#typ-" + r.k });
    if (r.bad.name) errors.push({ text: "Món #" + r.n + ": Vui lòng nhập tên món.", href: "#nm-" + r.k });
    if (r.bad.desc) errors.push({ text: "Món #" + r.n + ": Vui lòng nhập mô tả tình trạng món đồ.", href: "#ds-" + r.k });
    if (r.bad.price) errors.push({ text: "Món #" + r.n + ": " + r.priceErr, href: "#pr-" + r.k });
    if (r.bad.size) errors.push({ text: "Món #" + r.n + ": " + r.sizeErr, href: "#ln-" + r.k });
    if (r.bad.weight) errors.push({ text: "Món #" + r.n + ": " + r.weightErr, href: "#wt-" + r.k });
    if (r.bad.photos) errors.push({ text: "Món #" + r.n + ": Vui lòng thêm ít nhất 1 ảnh cho món đồ.", href: "#ph-" + r.k });
  });
  if (!ok.name) errors.push({ text: "Vui lòng nhập họ và tên của bạn.", href: "#fullname" });
  if (!ok.phone) errors.push({ text: phoneErr, href: "#phone" });
  if (!ok.district) errors.push({ text: "Vui lòng chọn quận thuộc khu vực phục vụ của ReFit.", href: "#district" });
  if (!ok.addr) errors.push({ text: "Vui lòng nhập địa chỉ chi tiết để Kiểm định viên tìm nhà.", href: "#address" });
  if (!ok.date) errors.push({ text: "Vui lòng chọn ngày hẹn kiểm định.", href: "#f-date" });
  if (!ok.slot) errors.push({ text: "Vui lòng chọn khung giờ kiểm định.", href: "#f-slot" });

  const progress = [
    { label: "Món & giá", done: ok.items, href: "#f-items", note: priced.length + "/" + rows.length + " món có giá" },
    { label: "Ảnh", done: ok.photos, href: "#f-items", note: rows.filter((r) => !r.bad.photos).length + "/" + rows.length + " món có ảnh" },
    { label: "Liên hệ", done: ok.name && ok.phone && ok.district && ok.addr, href: "#f-contact", note: ok.addr ? "Đã có địa chỉ" : "Thiếu địa chỉ" },
    { label: "Lịch hẹn", done: ok.date && ok.slot, href: "#f-schedule", note: ok.date && ok.slot ? "Đã chọn" : "Chưa chọn" },
  ].map((p) => ({ ...p, bar: p.done ? "#008053" : "#C3CEDF", noteColor: p.done ? "#006B46" : "#4F5973", note: p.done ? "Xong · " + p.note : p.note }));

  // Schedule: the 3 days after today.
  const today = isoDate(new Date());
  const dates = [1, 2, 3].map((n) => {
    const iso = addDays(today, n);
    const d = localDate(iso);
    return { iso, day: String(d.getDate()), month: String(d.getMonth() + 1), wd: weekday(iso), label: `${weekday(iso)}, ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`, pressed: tf(date === iso), pick: () => setDate(iso) };
  });
  const slots = SLOT_ORDER.map((s, i) => ({ label: SLOTS[i]!, isAm: SLOT_KIND[s] === "am", isPm: SLOT_KIND[s] === "pm", isEve: SLOT_KIND[s] === "eve", pressed: tf(slot === s), pick: () => setSlot(s) }));

  const scale = EXAMPLES[0]!;
  const examples = EXAMPLES.map((p) => {
    const e = estimate(p);
    const charged = late ? e.lateCommission : e.commission;
    return {
      priceText: vnd(p), listedText: vnd(e.listed), pct: e.pct, commissionText: vnd(charged),
      receiveText: vnd(late ? e.lateGets : e.receive), bonusText: vnd(e.bonus), hasBonus: late, onTime: !late,
      wSeller: pct(e.receive, scale), wBonus: late ? pct(e.bonus, scale) : "0%", wFee: pct(charged, scale),
    };
  });
  const tem = estimate(TEM_PRICE);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (errors.length) { setTried(true); return; }
    if (me?.role !== "seller") {
      toast("Đăng nhập tài khoản Người bán để gửi lịch hẹn.");
      navigate("/login?next=/sell");
      return;
    }
    setTried(false);
    setSending(true);
    try {
      const body: SellIn = {
        rows: await Promise.all(rowsState.map(async (r) => ({
          item_type: r.type as ItemType,
          title: r.name.trim(),
          description: r.desc.trim(),
          seller_price: parsePrice(r.price),
          length_cm: parseCm(r.length)!,
          width_cm: parseCm(r.width)!,
          height_cm: parseCm(r.height)!,
          weight_kg: parseKg(r.weight)!,
          material: r.material.trim(),
          photo_ids: await Promise.all(r.photos.map((p) => p.id)),
        }))),
        whole_set_only: bundle,
        description: desc,
        name: fullname.trim(),
        phone: phoneDigits,
        address: address.trim(),
        district: DISTRICT_KEY[district as District],
        date,
        slot: slot as Slot,
      };
      setSent(await api.post<Appointment>("/sell", body));
    } catch (x) {
      toast(errorText(x));
    } finally {
      setSending(false);
    }
  };
  const again = () => {
    setRows([blankRow(nextK.current++)]);
    setBundle(false); setDesc(""); setDate(""); setSlot(""); setTried(false); setSent(null);
  };

  // Success
  const sent = !!sentAppt;
  const notSent = !sentAppt;
  const code = sentAppt?.code ?? "";
  const sentDate = sentAppt ? localDate(sentAppt.date) : null;
  const sentWeekday = sentAppt ? weekday(sentAppt.date) : "";
  const sentDay = sentDate ? String(sentDate.getDate()) : "";
  const sentMonth = sentDate ? `${sentDate.getMonth() + 1}/${sentDate.getFullYear()}` : "";
  const sentSlot = sentAppt?.slot_hours ?? "";
  const timeText = sentAppt && sentDate ? `${sentWeekday}, ${sentDate.getDate()}/${sentDate.getMonth() + 1}/${sentDate.getFullYear()} · ${sentAppt.slot_hours}` : "";
  const phoneShown = sentAppt ? formatPhone(sentAppt.phone) : "";
  const itemCount = sentAppt?.items.length ?? 0;
  const addrText = sentAppt ? [sentAppt.address, sentAppt.district_name, "Hà Nội"].filter(Boolean).join(", ") : "";
  const sentRows = (sentAppt?.items ?? []).map((it) => ({
    title: it.title, typeLabel: it.type_name, img: imageUrl(it.photo_ids[0]), sizeText: it.size_material,
    priceText: vnd(it.seller_price), commissionText: vnd(it.commission), getsText: vnd(it.seller_gets), listedText: vnd(it.listed_price),
  }));
  const sentBundle = !!sentAppt?.items.some((it) => it.whole_set_only);
  const STEP_STATE = ["done", "now", "next", "next", "next"] as const;
  const sentSteps = [
    ["Đăng bán & đặt lịch", "Đã gửi"],
    ["ReFit xác nhận lịch", "Trong vòng 2 giờ"],
    ["Kiểm định tại nhà", sentDate ? `${sentWeekday}, ${sentDate.getDate()}/${sentDate.getMonth() + 1}` : ""],
    ["Đồng ý phí & lên sàn", "Sau khi kiểm định"],
    ["Giao hàng & nhận tiền", "Khi có người mua"],
  ].map(([label, note], i) => ({
    label, note,
    bar: STEP_STATE[i] === "done" ? "#008053" : STEP_STATE[i] === "now" ? "#1E3AC8" : "#D9E0EA",
    color: STEP_STATE[i] === "next" ? "#4F5973" : STEP_STATE[i] === "done" ? "#006B46" : "#1E3AC8",
  }));

  const lateAttr = tf(late);
  const onTimeAttr = tf(!late);
  const pickOnTime = () => setLate(false);
  const pickLate = () => setLate(true);
  const showErrors = tried && errors.length > 0;
  const errorCount = errors.length;
  const addRow = () => setRows((list) => [...list, blankRow(nextK.current++)]);
  const comboValid = !!comboGroup;
  const comboImg = comboGroup ? imageUrl(COMBO_IMG[comboGroup]) : "";
  const comboAlt = comboGroup ? "Ví dụ " + GROUPS[comboGroup].label.toLowerCase() + " bày cạnh nhau" : "";
  const comboSlots = comboGroup
    ? rowsState.filter((r) => r.group === comboGroup && r.type).map((r) => {
        const core = CORE[comboGroup].includes(r.type as ItemType);
        return { label: typeLabel(r.type as ItemType) + (core ? " · món chính" : ""), cls: core ? "st-wait" : "st-prep" };
      })
    : [];
  const bundleClass = bundle ? "on" : "";
  const bundleHint = bundle ? "Tin sẽ đăng dạng Nguyên bộ từ 1 người bán, không tách lẻ." : "Nếu bỏ chọn, ReFit có thể bán từng Món lẻ hoặc đưa vào bộ ReFit ghép để bán nhanh hơn.";
  const toggleBundle = (e: ChangeEvent<HTMLInputElement>) => setBundle(e.target.checked);
  const comboHint = combo.kind === "partial";
  const sumCount = rows.length;
  const sumSeller = vnd(sumSellerN);
  const sumCommission = vnd(sumCommissionN);
  const sumReceive = vnd(sumReceiveN);
  const sumListed = vnd(sumListedN);
  const sumWSeller = pct(sumReceiveN, sumSellerN);
  const sumWFee = pct(sumCommissionN, sumSellerN);
  const onDesc = (e: ChangeEvent<HTMLTextAreaElement>) => setDesc(e.target.value);
  const onFullname = (e: ChangeEvent<HTMLInputElement>) => setFullname(e.target.value);
  const eName = tried && !ok.name;
  const eNameAttr = attr(!ok.name);
  const onPhone = (e: ChangeEvent<HTMLInputElement>) => setPhone(e.target.value);
  const ePhone = tried && !ok.phone;
  const ePhoneAttr = attr(!ok.phone);
  const onDistrict = (e: ChangeEvent<HTMLSelectElement>) => setDistrict(e.target.value);
  const eDistrict = tried && !ok.district;
  const eDistrictAttr = attr(!ok.district);
  const onAddress = (e: ChangeEvent<HTMLInputElement>) => setAddress(e.target.value);
  const eAddr = tried && !ok.addr;
  const eAddrAttr = attr(!ok.addr);
  const eDate = tried && !ok.date;
  const eSlot = tried && !ok.slot;
  const dateErrClass = eDate ? "tiles-err" : "";
  const slotErrClass = eSlot ? "tiles-err" : "";
  const submitLabel = sending ? "Đang gửi lịch hẹn..." : "Gửi thông tin & đặt lịch kiểm định";

  return (
    <StoreLayout page="sell" title="Pre-loved ReFit · Đăng bán">
      <main id="noi-dung">
      <section className="on-red" aria-labelledby="sell-h" style={{ background: "#0E1635", color: "#FFFFFF" }}>
      <div className="hero-grid" style={{ maxWidth: "1280px", margin: "0 auto", padding: "48px 24px 48px", display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "44px", alignItems: "center" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "18px", alignItems: "flex-start", minWidth: "0" }}>
      <nav aria-label="Đường dẫn" style={{ fontSize: "14px", color: "#C3CEDF" }}><Link to="/" style={{ color: "#D9E0EA" }}>Trang chủ</Link> <span aria-hidden="true">/</span> <span aria-current="page" style={{ color: "#FFFFFF", fontWeight: "700" }}>Đăng bán</span></nav>
      <p style={{ margin: "0", fontSize: "15px", fontWeight: "800", color: "#2CE69B" }}>Dành cho người bán tại Hà Nội</p>
      <h1 id="sell-h" style={{ margin: "0", fontSize: "clamp(34px, 4vw, 54px)", lineHeight: "1.1", fontWeight: "800", letterSpacing: "-0.03em" }}>Đăng bán đồ cũ gọn gàng, không cần tự chụp ảnh hay thương lượng</h1>
      <p style={{ margin: "0", fontSize: "17px", lineHeight: "1.55", maxWidth: "580px", color: "#E9EEF5" }}>Bạn giữ đồ tại nhà đến khi có người mua. Kiểm định viên của ReFit đến kiểm tra, làm sạch, chụp ảnh thật và dán Tem kiểm định QR. Khi bán xong, Giao vận đến lấy hàng và chuyển tiền cho bạn.</p>
      <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "4px" }}><a className="btn btn-mint btn-lg" href="#dang-ban">Bắt đầu đăng bán<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"></path></svg></a><a className="btn btn-ghost-white btn-lg" href="#cam-ket">Phí &amp; cam kết 14 ngày</a></div>
      <ul aria-label="Tóm tắt cho người bán" style={{ listStyle: "none", margin: "8px 0 0", padding: "16px 0 0", borderTop: "1px solid rgba(255,255,255,.2)", display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "0 16px", width: "100%" }}>
      <li style={{ minWidth: "0" }}><span className="num" style={{ display: "block", fontSize: "24px", fontWeight: "800", color: "#2CE69B", lineHeight: "1.2" }}>14 ngày</span><span style={{ fontSize: "14px", color: "#D9E0EA" }}>Cam kết bán, chậm thì giảm 30% hoa hồng</span></li>
      <li style={{ minWidth: "0" }}><span className="num" style={{ display: "block", fontSize: "24px", fontWeight: "800", color: "#2CE69B", lineHeight: "1.2" }}>15–20%</span><span style={{ fontSize: "14px", color: "#D9E0EA" }}>Hoa hồng, trừ khi món đã bán</span></li>
      <li style={{ minWidth: "0" }}><span className="num" style={{ display: "block", fontSize: "24px", fontWeight: "800", color: "#2CE69B", lineHeight: "1.2" }}>0 ₫</span><span style={{ fontSize: "14px", color: "#D9E0EA" }}>Trả trước khi đặt lịch, kiểm định</span></li>
      </ul>
      </div>
      <div className="collage" style={{ minWidth: "0" }}>
      <div className="pic"><img alt="Kiểm định viên ReFit kiểm tra mối nối bàn học gỗ sồi ngay tại nhà người bán" src={imageUrl("site-inspect")} /><span className="cap"><b>1</b>Kiểm tra 10 tiêu chí tại nhà bạn</span></div>
      <div className="pic"><img alt="Tay đeo găng lau sạch ghế gỗ cũ bằng khăn và dung dịch nhẹ" src={imageUrl("site-clean")} /><span className="cap"><b>2</b>Làm sạch, không sửa</span></div>
      <div className="pic"><img alt="Nhân viên ReFit chụp ảnh gương toàn thân và giá treo đặt sát tường trắng" src={imageUrl("site-photo")} /><span className="cap"><b>3</b>Chụp ảnh &amp; dán tem</span></div>
      </div>
      </div>
      </section>

      <section aria-labelledby="steps-h" style={{ background: "#FFFFFF", borderBottom: "1.5px solid #D9E0EA" }}>
      <div style={{ maxWidth: "1280px", margin: "0 auto", padding: "32px 24px 28px" }}>
      <h2 id="steps-h" style={{ margin: "0 0 22px", fontSize: "18px", fontWeight: "800" }}>5 bước từ đăng bán đến nhận tiền</h2>
      <ol className="tl">
      <li><span className="tl-ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="5" width="16" height="16" rx="2"></rect><path d="M8 3v4M16 3v4M4 10h16M9 15l2 2 4-4"></path></svg></span><span className="tl-n">Bước 1</span><strong style={{ display: "block", fontSize: "16px", lineHeight: "1.3" }}>Đăng bán &amp; đặt lịch</strong><span style={{ display: "block", marginTop: "2px", fontSize: "14px", color: "#4F5973" }}>Chọn món, nhập giá bạn muốn nhận và hẹn giờ kiểm định.</span></li>
      <li><span className="tl-ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"></path><path d="m9 12 2 2 4-4"></path></svg></span><span className="tl-n">Bước 2</span><strong style={{ display: "block", fontSize: "16px", lineHeight: "1.3" }}>ReFit xác nhận lịch</strong><span style={{ display: "block", marginTop: "2px", fontSize: "14px", color: "#4F5973" }}>Xác nhận khung giờ qua Zalo hoặc điện thoại trong 2 giờ.</span></li>
      <li><span className="tl-ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11 12 4l9 7"></path><path d="M5 10v10h14V10"></path><path d="m9 15 2 2 4-4"></path></svg></span><span className="tl-n">Bước 3</span><strong style={{ display: "block", fontSize: "16px", lineHeight: "1.3" }}>Kiểm định tại nhà</strong><span style={{ display: "block", marginTop: "2px", fontSize: "14px", color: "#4F5973" }}>Kiểm định viên kiểm tra, làm sạch, chụp ảnh và dán Tem kiểm định QR.</span></li>
      <li><span className="tl-ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12V7l-8-4-8 4v10l8 4 3-1.5"></path><path d="m15 17 2 2 4-4"></path></svg></span><span className="tl-n">Bước 4</span><strong style={{ display: "block", fontSize: "16px", lineHeight: "1.3" }}>Đồng ý phí &amp; lên sàn</strong><span style={{ display: "block", marginTop: "2px", fontSize: "14px", color: "#4F5973" }}>Xem hạng, Lỗi đã ghi nhận, hoa hồng ReFit và số tiền bạn nhận rồi bấm đăng bán.</span></li>
      <li><span className="tl-ic" aria-hidden="true" style={{ background: "#2CE69B", color: "#0E1635" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 6h12v10H2zM14 10h4l3 3v3h-7"></path><circle cx="6" cy="18" r="2"></circle><circle cx="17" cy="18" r="2"></circle></svg></span><span className="tl-n">Bước 5</span><strong style={{ display: "block", fontSize: "16px", lineHeight: "1.3" }}>Giao hàng &amp; nhận tiền</strong><span style={{ display: "block", marginTop: "2px", fontSize: "14px", color: "#4F5973" }}>Giao vận đến lấy đồ khi có đơn. Nhận tiền trong 24 giờ sau 7 ngày đổi trả.</span></li>
      </ol>
      </div>
      </section>

      <section id="cam-ket" aria-labelledby="cm-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "56px 24px 0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 32px", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "22px" }}>
      <div style={{ maxWidth: "760px" }}>
      <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Cam kết bán trong 14 ngày</p>
      <h2 id="cm-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Bán chậm sau 14 ngày, ReFit giảm 30% hoa hồng</h2>
      <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Đồng hồ 14 ngày tính từ ngày tin lên sàn (ngày 1 là ngày bạn đồng ý đăng). Giá đăng giữ nguyên, phần giảm hoa hồng cộng thẳng vào tiền bạn nhận.</p>
      </div>
      <Link className="btn btn-text" to="/about#phi">Xem chi tiết cách tính phí và cam kết 14 ngày</Link>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 600px", minWidth: "0", display: "flex", flexDirection: "column", gap: "24px" }}>
      <div style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "22px" }}>
      <h3 style={{ margin: "0 0 14px", fontSize: "18px", fontWeight: "800" }}>Đồng hồ của một tin đăng</h3>
      <div className="track" role="img" aria-label="Ngày 1 đến 14: hoa hồng 15% hoặc 20%. Ngày 15 đến 21: hoa hồng giảm 30%. Sau ngày 21: tin vẫn giữ hoa hồng đã giảm.">
      <div style={{ background: "#1E3AC8", color: "#FFFFFF" }}>Ngày 1–14</div>
      <div style={{ background: "#2CE69B", color: "#0E1635" }}>15–21</div>
      <div style={{ background: "#FFFFFF", color: "#4F5973", border: "1.5px dashed #65708A" }}>Sau 21</div>
      </div>
      <ul className="track-legend" style={{ listStyle: "none", margin: "16px 0 0", padding: "0", display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "12px 20px", fontSize: "14px" }}>
      <li style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}><span className="dot" style={{ background: "#1E3AC8", marginTop: "6px" }}></span><span>ReFit trừ hoa hồng 15% (giá đến 200.000 ₫) hoặc 20% (trên 200.000 ₫); giá đăng cộng thêm 5% phí duy trì sàn do người mua trả.</span></li>
      <li style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}><span className="dot" style={{ background: "#2CE69B", marginTop: "6px" }}></span><span>Từ ngày 15, hoa hồng giảm 30%, phần giảm cộng vào tiền bạn nhận.</span></li>
      <li style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}><span className="dot" style={{ border: "1.5px dashed #65708A", marginTop: "6px" }}></span><span>Sau ngày 21, tin vẫn giữ hoa hồng đã giảm và ReFit gợi ý điều chỉnh giá nếu bạn muốn.</span></li>
      </ul>
      <p style={{ margin: "14px 0 0", paddingTop: "12px", borderTop: "1px solid #E9EEF5", display: "flex", gap: "8px", alignItems: "flex-start", fontSize: "14px", fontWeight: "700" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#006B46" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "2px" }}><path d="M20 6 9 17l-5-5"></path></svg>Rút tin miễn phí bất cứ lúc nào trước khi có người đặt mua.</p>
      </div>
      <div style={{ background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "16px", padding: "22px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 20px", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
      <h3 style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}>Ví dụ tiền bạn nhận</h3>
      <div className="seg" role="group" aria-label="Món bán được" style={{ background: "#E9EEF5" }}><button type="button" className="seg-btn" aria-pressed={onTimeAttr} onClick={pickOnTime}>Trong 14 ngày</button><button type="button" className="seg-btn" aria-pressed={lateAttr} onClick={pickLate}>Từ ngày 15</button></div>
      </div>
      <div className="legend" aria-hidden="true" style={{ marginBottom: "4px" }}><span><span className="dot b-seller"></span>Bạn nhận</span><span><span className="dot b-fee"></span>Hoa hồng ReFit</span>{late && (<><span><span className="dot b-bonus"></span>Phần giảm hoa hồng cộng cho bạn</span></>)}</div>
      <div aria-live="polite">
      {examples.map((x, i) => (<Fragment key={i}>
      <div className="ex">
      <span style={{ fontSize: "15px", color: "#2D354C", minWidth: "0" }}>Giá đặt <strong className="num" style={{ color: "#0E1635", whiteSpace: "nowrap" }}>{x.priceText}</strong>{x.onTime && (<> − hoa hồng {x.pct}% <span className="num" style={{ whiteSpace: "nowrap" }}>{x.commissionText}</span></>)}{x.hasBonus && (<>, hoa hồng còn <span className="num" style={{ whiteSpace: "nowrap" }}>{x.commissionText}</span></>)}<span style={{ display: "block", fontSize: "13px", color: "#4F5973" }}>Giá đăng trên web <span className="num" style={{ whiteSpace: "nowrap" }}>{x.listedText}</span></span></span>
      <span style={{ textAlign: "right", fontSize: "13px", color: "#4F5973" }}>Bạn nhận <strong className="num" style={{ display: "block", fontSize: "18px", color: "#0E1635", whiteSpace: "nowrap" }}>{x.receiveText}</strong></span>
      <div className="bar" aria-hidden="true"><span className="b-seller" style={{ width: x.wSeller }}></span><span className="b-bonus" style={{ width: x.wBonus }}></span><span className="b-fee" style={{ width: x.wFee }}></span></div>
      {x.hasBonus && (<><span className="gain" style={{ gridColumn: "1 / -1", display: "block", fontSize: "13px" }}>Bán từ ngày 15: hoa hồng giảm 30%, bạn nhận thêm <span className="num" style={{ whiteSpace: "nowrap" }}>{x.bonusText}</span>.</span></>)}
      </div>
      </Fragment>))}
      </div>
      </div>
      </div>
      <div className="cm-tem" style={{ flex: "0 1 440px", minWidth: "0", display: "flex", flexDirection: "column", gap: "14px" }}>
      <p style={{ margin: "0", fontSize: "14px", fontWeight: "800", color: "#4F5973" }}>Món của bạn sau kiểm định có Tem kiểm định QR như thế này</p>
      <div className="tem" style={{ background: "#008053", borderRadius: "20px", padding: "12px" }}>
      <div style={{ background: "#FFFFFF", borderRadius: "14px", padding: "22px", display: "flex", flexDirection: "column", gap: "16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}><span style={{ fontSize: "13px", fontWeight: "800", color: "#006B46" }}>Tem kiểm định QR</span><span className="pill st-wait">Đang bán</span></div>
      <div style={{ display: "flex", gap: "16px", alignItems: "flex-start" }}>
      <QrCode code="RF-KS-0170" size={96} style={{ flex: "none", border: "1.5px solid #D9E0EA", borderRadius: "6px" }} />
      <div style={{ minWidth: "0" }}><span className="stamp gB">Hạng B</span><div style={{ fontSize: "18px", fontWeight: "800", lineHeight: "1.25", marginTop: "8px" }}>Kệ sách gỗ 4 tầng tháo lắp</div><div className="num" style={{ fontSize: "13px", color: "#4F5973" }}>RF-KS-0170</div></div>
      </div>
      <dl style={{ margin: "0", display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "10px 16px", fontSize: "14px" }}>
      <div><dt style={{ color: "#4F5973" }}>Giá đăng</dt><dd className="num" style={{ margin: "0", fontWeight: "700" }}>{vnd(tem.listed)}</dd></div>
      <div><dt style={{ color: "#4F5973" }}>Khu vực người bán</dt><dd style={{ margin: "0", fontWeight: "700" }}>Cầu Giấy</dd></div>
      <div><dt style={{ color: "#4F5973" }}>Ngày kiểm định</dt><dd className="num" style={{ margin: "0", fontWeight: "700" }}>28/11/2026</dd></div>
      <div><dt style={{ color: "#4F5973" }}>Kiểm định viên</dt><dd style={{ margin: "0", fontWeight: "700" }}>Lê Quang Huy</dd></div>
      <div style={{ gridColumn: "1 / -1", paddingTop: "10px", borderTop: "1.5px solid #D9E0EA" }}><dt style={{ color: "#4F5973" }}>Lỗi đã ghi nhận</dt><dd style={{ margin: "0", fontWeight: "700" }}>Ố nhẹ mặt kệ dưới</dd></div>
      </dl>
      <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "14px", fontWeight: "700", color: "#006B46" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></svg>Đổi trả 7 ngày với lỗi ẩn</span>
      <Link className="btn btn-ink" to="/tem/RF-KS-0170" style={{ width: "100%" }}>Xem trang Tem kiểm định QR</Link>
      </div>
      </div>
      <p className="gain" style={{ fontWeight: "500" }}>Kệ sách này người bán đặt giá <span className="num">{vnd(TEM_PRICE)}</span> và đang ở <strong>ngày 16</strong> của đồng hồ: hoa hồng đã giảm còn <strong className="num">{vnd(tem.lateCommission)}</strong>, người bán sẽ nhận <strong className="num">{vnd(tem.lateGets)}</strong> (thêm <span className="num">{vnd(tem.bonus)}</span>).</p>
      </div>
      </div>
      </section>

      <section id="dang-ban" aria-labelledby="form-h" style={{ maxWidth: "1280px", margin: "0 auto", padding: "64px 24px 72px" }}>
      {sent && (<>
      <div className="rise" role="status" style={{ display: "flex", flexDirection: "column", gap: "28px" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "10px", alignItems: "flex-start", maxWidth: "820px" }}>
      <span className="pill st-done"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>Đã tiếp nhận lịch hẹn</span>
      <h2 id="form-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Đã đặt lịch <span className="num" style={{ whiteSpace: "nowrap" }}>{code}</span> thành công</h2>
      <p style={{ margin: "0", fontSize: "16px", color: "#2D354C" }}>ReFit sẽ gọi hoặc nhắn Zalo vào số <strong className="num">{phoneShown}</strong> để xác nhận lịch trong vòng 2 giờ (khung giờ làm việc 8:00–21:00 mỗi ngày).</p>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 560px", minWidth: "0", background: "#FFFFFF", border: "1.5px solid #D9E0EA", borderRadius: "20px", padding: "22px", display: "flex", flexDirection: "column", gap: "20px" }}>
      <div style={{ display: "flex", gap: "20px", alignItems: "flex-start", flexWrap: "wrap" }}>
      <div className="cal" aria-hidden="true"><div style={{ background: "#1E3AC8", color: "#FFFFFF", fontSize: "13px", fontWeight: "800", padding: "6px 0" }}>{sentWeekday}</div><div className="num" style={{ fontSize: "44px", fontWeight: "800", lineHeight: "1.1", paddingTop: "8px" }}>{sentDay}</div><div className="num" style={{ fontSize: "13px", color: "#4F5973", paddingBottom: "6px" }}>tháng {sentMonth}</div><div className="num" style={{ fontSize: "13px", fontWeight: "800", background: "#E9EEF5", padding: "6px 0" }}>{sentSlot}</div></div>
      <dl style={{ flex: "1 1 260px", minWidth: "0", margin: "0", display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "14px 20px", fontSize: "14px" }}>
      <div><dt style={{ color: "#4F5973" }}>Mã lịch hẹn</dt><dd className="num" style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}>{code}</dd></div>
      <div><dt style={{ color: "#4F5973" }}>Số món đăng ký</dt><dd className="num" style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}>{itemCount} món</dd></div>
      <div style={{ gridColumn: "1 / -1" }}><dt style={{ color: "#4F5973" }}>Thời gian dự kiến</dt><dd style={{ margin: "0", fontWeight: "700" }}>{timeText}</dd></div>
      <div style={{ gridColumn: "1 / -1" }}><dt style={{ color: "#4F5973" }}>Địa chỉ kiểm định</dt><dd style={{ margin: "0", fontWeight: "700" }}>{addrText}</dd></div>
      </dl>
      </div>
      <div>
      <h3 style={{ margin: "0 0 10px", fontSize: "16px", fontWeight: "800" }}>Món bạn đăng ký · tiền dự kiến nhận</h3>
      <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column" }}>
      {sentRows.map((r, i) => (<Fragment key={i}>
      <li style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", alignItems: "center", padding: "10px 0", borderTop: "1px solid #E9EEF5", fontSize: "14px" }}><div className="thumb" style={{ width: "56px", height: "56px", flex: "none" }}><img src={r.img} alt={`Ảnh bạn đã gửi cho ${r.title}`} /></div><strong style={{ flex: "1 1 200px", minWidth: "0", fontSize: "15px" }}>{r.title}<span style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#4F5973" }}>{r.typeLabel} · {r.sizeText}</span></strong><span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "2px" }}><span className="num" style={{ whiteSpace: "nowrap" }}>{r.priceText} − {r.commissionText} = <strong style={{ color: "#1E3AC8" }}>{r.getsText}</strong></span><span className="num" style={{ whiteSpace: "nowrap", fontSize: "13px", color: "#4F5973" }}>Giá đăng {r.listedText}</span></span></li>
      </Fragment>))}
      </ul>
      {sentBundle && (<><p style={{ margin: "8px 0 0", fontSize: "14px" }}><span className="pill st-prep">Nguyên bộ · chỉ bán cả bộ</span></p></>)}
      </div>
      <div>
      <h3 style={{ margin: "0 0 12px", fontSize: "16px", fontWeight: "800" }}>Tiến trình đăng bán</h3>
      <ol className="stl">
      {sentSteps.map((st, i) => (<Fragment key={i}>
      <li><span className="stl-bar" style={{ background: st.bar }}></span><span style={{ minWidth: "0" }}><span style={{ display: "block", fontWeight: "800", color: st.color }}>{st.label}</span><span style={{ display: "block", color: "#4F5973" }}>{st.note}</span></span></li>
      </Fragment>))}
      </ol>
      </div>
      </div>
      <div style={{ flex: "0 1 380px", minWidth: "0", display: "flex", flexDirection: "column", gap: "16px" }}>
      <div className="pic succ-photo" style={{ aspectRatio: "16 / 9", borderRadius: "16px" }}><img alt="Kiểm định viên ReFit kiểm tra bàn học tại nhà người bán" src={imageUrl("site-inspect")} /></div>
      <div className="m-stack" style={{ display: "flex", flexDirection: "column", gap: "10px" }}><Link className="btn btn-ink btn-lg" to={`/partner/appointments/${code}`}>Xem chi tiết lịch hẹn</Link><Link className="btn btn-ghost btn-lg" to="/partner">Về Kênh người bán</Link><button type="button" className="btn btn-text" onClick={again}>Đăng bán thêm món khác</button></div>
      <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>Cần đổi lịch gấp, gọi hoặc nhắn Zalo <a className="num" href="tel:02437772026" style={{ fontWeight: "800", color: "#0E1635", whiteSpace: "nowrap" }}>0243 777 2026</a>.</p>
      </div>
      </div>
      <div>
      <h3 style={{ margin: "0 0 14px", fontSize: "20px", fontWeight: "800" }}>Việc cần làm tiếp theo</h3>
      <ol className="nxt">
      <li><div className="pic" style={{ aspectRatio: "16 / 9" }}><img alt="Giá treo quần áo gỗ của người bán đặt ở hành lang nhà" src={imageUrl("seller-lh-2415-rack")} /></div><p style={{ margin: "0", padding: "14px 16px", fontSize: "14px" }}><strong style={{ display: "block", color: "#1E3AC8" }}>1 · Trước giờ hẹn</strong>Giữ món đồ tại nhà và đặt ở nơi đủ ánh sáng trước giờ hẹn.</p></li>
      <li><div className="pic" style={{ aspectRatio: "16 / 9" }}><img alt="Tay đeo găng lau sạch ghế gỗ cũ" src={imageUrl("site-clean")} /></div><p style={{ margin: "0", padding: "14px 16px", fontSize: "14px" }}><strong style={{ display: "block", color: "#1E3AC8" }}>2 · Buổi kiểm định</strong>Kiểm định viên đến kiểm tra, làm sạch, chụp ảnh và dán Tem kiểm định QR.</p></li>
      <li><div className="pic" style={{ aspectRatio: "16 / 9" }}><img alt="Nhân viên ReFit chụp ảnh gương và giá treo sau khi làm sạch" src={imageUrl("site-photo")} /></div><p style={{ margin: "0", padding: "14px 16px", fontSize: "14px" }}><strong style={{ display: "block", color: "#1E3AC8" }}>3 · Kết quả</strong>Nhận thông báo kết quả, hạng, Lỗi đã ghi nhận, hoa hồng ReFit và số tiền bạn nhận.</p></li>
      <li><div style={{ aspectRatio: "16 / 9", background: "#0E1635", color: "#FFFFFF", display: "flex", flexDirection: "column", justifyContent: "center", gap: "10px", padding: "16px 18px" }}><span style={{ fontSize: "13px", fontWeight: "800", color: "#2CE69B" }}>Đồng hồ bắt đầu</span><div className="track" aria-hidden="true" style={{ gap: "3px" }}><div style={{ background: "#1E3AC8", height: "28px", fontSize: "12px" }}>1–14</div><div style={{ background: "#2CE69B", color: "#0E1635", height: "28px", fontSize: "12px" }}>15–21</div><div style={{ background: "transparent", color: "#D9E0EA", border: "1.5px dashed #C3CEDF", height: "28px", fontSize: "12px" }}>21+</div></div></div><p style={{ margin: "0", padding: "14px 16px", fontSize: "14px" }}><strong style={{ display: "block", color: "#1E3AC8" }}>4 · Lên sàn</strong>Bấm đồng ý để tin lên sàn và bắt đầu cam kết bán trong 14 ngày.</p></li>
      </ol>
      </div>
      </div>
      </>)}

      {notSent && (<>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "40px", alignItems: "flex-start" }}>
      <form id="sell-form" onSubmit={(e) => void submit(e)} noValidate aria-labelledby="form-h" style={{ flex: "999 1 560px", minWidth: "0", display: "flex", flexDirection: "column", gap: "36px" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div>
      <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Bước 1 · Đăng bán &amp; đặt lịch</p>
      <h2 id="form-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Đăng bán món đồ của bạn</h2>
      <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Mục có dấu <span style={{ color: "#B91C2E" }}>*</span> là bắt buộc. Số tiền bạn nhận hiện ngay khi bạn nhập giá.</p>
      </div>
      <ol className="prog" aria-label="Tiến độ điền thông tin">
      {progress.map((p, i) => (<Fragment key={i}>
      <li><a href={p.href}><span style={{ background: p.bar }}></span><span>{p.label}<span style={{ display: "block", fontWeight: "500", color: p.noteColor }}>{p.note}</span></span></a></li>
      </Fragment>))}
      </ol>
      </div>

      {showErrors && (<>
      <div id="loi" className="errsum" role="alert" style={{ background: "#FDE2E6", borderRadius: "16px", padding: "18px 20px" }}>
      <h3 style={{ margin: "0 0 8px", fontSize: "16px", fontWeight: "800", color: "#0E1635" }}>Vui lòng kiểm tra lại các mục sau trước khi gửi</h3>
      <ul style={{ margin: "0", paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "4px", fontSize: "14px" }}>
      {errors.map((e, i) => (<Fragment key={i}><li><a href={e.href}>{e.text}</a></li></Fragment>))}
      </ul>
      </div>
      </>)}

      <fieldset id="f-items" className="fs"><legend><span className="fs-n" aria-hidden="true">1</span>Danh sách món muốn đăng bán</legend>
      <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>Mỗi thẻ là một món riêng, có tên, mô tả, ảnh, kích thước và cân nặng riêng. Nếu đăng nhiều món đủ điều kiện tạo combo, bạn có thể chọn giữ nguyên bộ.</p>
      <details className="rules-m" style={{ background: "#E9EEF5", borderRadius: "12px", padding: "0 16px" }}>
      <summary><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><circle cx="12" cy="12" r="9"></circle><path d="M12 11v5M12 8h.01"></path></svg>Xem đồ ReFit nhận và chưa nhận</summary>
      <div style={{ padding: "2px 0 16px", display: "flex", flexDirection: "column", gap: "10px" }}>
      <h3 style={{ margin: "0", fontSize: "16px", fontWeight: "800" }}>ReFit nhận</h3>
      <ul className="sell-list">
      <li><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#008053" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7"></path></svg><span><strong>Combo góc học tập:</strong> bàn học hoặc bàn làm việc, ghế, đèn bàn, kệ hoặc tủ sách tháo lắp được.</span></li>
      <li><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#008053" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7"></path></svg><span><strong>Combo góc sửa soạn:</strong> giá hoặc cây treo quần áo, gương toàn thân, gương nhỏ để bàn, kệ để giày, ghế xếp nhỏ gọn.</span></li>
      <li><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#008053" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7"></path></svg><span><strong>Đồ nhỏ gọn (bán Món lẻ):</strong> bàn gấp hoặc bàn nhỏ, tủ nhựa hoặc hộc kéo nhỏ, hộp đựng đồ, móc treo.</span></li>
      </ul>
      <h3 style={{ margin: "6px 0 0", fontSize: "16px", fontWeight: "800" }}>ReFit chưa nhận</h3>
      <ul className="sell-list">
      <li><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#B91C2E" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"></path></svg><span>Giường, nệm, sofa, tủ quần áo lớn, bàn ăn, đồ điện lớn hoặc món ngoài danh mục trên.</span></li>
      <li><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#B91C2E" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"></path></svg><span>Đồ có lỗi kết cấu nghiêm trọng như khung gãy, chân gãy, mối mọt đang ăn.</span></li>
      </ul>
      <p style={{ margin: "0", fontSize: "13px", color: "#4F5973" }}>ReFit chỉ kiểm định và làm sạch, không nhận sửa đồ hỏng kết cấu. Món không đạt khi kiểm định sẽ không thu phí.</p>
      </div>
      </details>
      {rows.map((it, i) => (<Fragment key={i}>
      <div className="row-card" role="group" aria-labelledby={`row-h-${it.k}`}>
      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
      <h3 id={`row-h-${it.k}`} style={{ margin: "0", fontSize: "17px", fontWeight: "800" }}>Món #{it.n}</h3>
      <span className="row-meta" style={{ fontSize: "13px", color: "#4F5973", flex: "1 1 auto", minWidth: "0" }}>{it.groupLabel}</span>
      {it.canRemove && (<><button type="button" className="btn btn-text btn-sm" aria-label={`Xóa món #${it.n} khỏi danh sách đăng bán`} onClick={it.remove} style={{ minHeight: "44px", color: "#B91C2E" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"></path></svg>Xóa món này</button></>)}
      </div>
      <div className="row-grid">
      <div><label className="label" htmlFor={`grp-${it.k}`}>Nhóm đồ<span aria-hidden="true" style={{ color: "#B91C2E" }}> *</span></label><select id={`grp-${it.k}`} className="field" aria-invalid={it.eGroupAttr} value={it.group} onChange={it.onGroup}><option value="">Chọn nhóm đồ</option><option value="hoc_tap">Combo góc học tập</option><option value="sua_soan">Combo góc sửa soạn</option><option value="compact">Đồ nhỏ gọn</option></select>{it.eGroup && (<><div className="err">Vui lòng chọn nhóm đồ.</div></>)}</div>
      <div><label className="label" htmlFor={`typ-${it.k}`}>Loại món<span aria-hidden="true" style={{ color: "#B91C2E" }}> *</span></label><select id={`typ-${it.k}`} className="field" aria-invalid={it.eTypeAttr} disabled={it.noGroup} value={it.type} onChange={it.onType}><option value="">Chọn loại món</option>{it.types.map((t, i) => (<Fragment key={i}><option value={t.v}>{t.label}</option></Fragment>))}</select>{it.eType && (<><div className="err">Vui lòng chọn loại món.</div></>)}</div>
      <div className="row-name"><label className="label" htmlFor={`nm-${it.k}`}>Tên món<span aria-hidden="true" style={{ color: "#B91C2E" }}> *</span></label><input id={`nm-${it.k}`} className="field" aria-invalid={it.eNameAttr} placeholder="VD: Bàn học gỗ gấp gọn 80x50 cm" value={it.name} onChange={it.onName} />{it.eName && (<><div className="err">Vui lòng nhập tên món.</div></>)}</div>
      <div className="row-desc"><label className="label" htmlFor={`ds-${it.k}`}>Mô tả<span aria-hidden="true" style={{ color: "#B91C2E" }}> *</span></label><textarea id={`ds-${it.k}`} className="field" maxLength={1000} aria-invalid={it.eDescAttr} placeholder="Ghi rõ tình trạng sử dụng, năm mua, vết xước hoặc lỗi nhỏ (nếu có) để người mua yên tâm." value={it.desc} onChange={it.onDesc} style={{ minHeight: "96px" }}></textarea>{it.eDesc && (<><div className="err">Vui lòng nhập mô tả tình trạng món đồ.</div></>)}</div>
      <div><label className="label" htmlFor={`pr-${it.k}`}>Giá bạn đặt (₫)<span aria-hidden="true" style={{ color: "#B91C2E" }}> *</span></label><div className="price-wrap"><input id={`pr-${it.k}`} className="field num" inputMode="numeric" aria-invalid={it.ePriceAttr} aria-describedby={`prh-${it.k}`} placeholder="Ví dụ: 600.000" value={it.price} onChange={it.onPrice} onBlur={it.onPriceBlur} /><span aria-hidden="true">₫</span></div>{it.ePrice && (<><div className="err">{it.priceErr}</div></>)}<div id={`prh-${it.k}`} className="hint">ReFit trừ hoa hồng từ giá này khi món bán được.</div></div>
      <div className="row-wide" role="group" aria-labelledby={`sz-${it.k}`}>
      <span className="label" id={`sz-${it.k}`}>Kích thước (cm) và cân nặng<span aria-hidden="true" style={{ color: "#B91C2E" }}> *</span></span>
      <div className="size-grid">
      <div><label className="label sub" htmlFor={`ln-${it.k}`}>Dài (cm)</label><input id={`ln-${it.k}`} className="field num" inputMode="numeric" autoComplete="off" aria-invalid={it.sideAttr(it.length)} value={it.length} onChange={it.onLength} /></div>
      <div><label className="label sub" htmlFor={`wd-${it.k}`}>Rộng (cm)</label><input id={`wd-${it.k}`} className="field num" inputMode="numeric" autoComplete="off" aria-invalid={it.sideAttr(it.width)} value={it.width} onChange={it.onWidth} /></div>
      <div><label className="label sub" htmlFor={`ht-${it.k}`}>Cao (cm)</label><input id={`ht-${it.k}`} className="field num" inputMode="numeric" autoComplete="off" aria-invalid={it.sideAttr(it.height)} value={it.height} onChange={it.onHeight} /></div>
      <div><label className="label sub" htmlFor={`wt-${it.k}`}>Cân nặng (kg)</label><input id={`wt-${it.k}`} className="field num" inputMode="decimal" autoComplete="off" placeholder="VD: 12,5" aria-invalid={it.eWeightAttr} value={it.weight} onChange={it.onWeight} /></div>
      </div>
      {it.eSize && (<><div className="err">{it.sizeErr}</div></>)}
      {it.eWeight && (<><div className="err">{it.weightErr}</div></>)}
      <div className="hint">Đo theo cạnh dài nhất và ước lượng cân nặng; kiểm định viên sẽ đo, cân lại khi đến nhà.</div>
      {it.bulky && (<><p className="bulky" role="status">Món này thuộc hàng cồng kềnh (trên 20 kg hoặc cạnh trên 60 cm). Người mua trả thêm 15.000 ₫ phí giao.</p></>)}
      </div>
      <div className="row-wide"><label className="label" htmlFor={`mt-${it.k}`}>Chất liệu (không bắt buộc)</label><input id={`mt-${it.k}`} className="field" maxLength={100} placeholder="Ví dụ: Gỗ cao su" value={it.material} onChange={it.onMaterial} style={{ maxWidth: "420px" }} /></div>
      <div className="row-wide">
      <span className="label" id={`phl-${it.k}`}>Ảnh món đồ (1-6 ảnh)<span aria-hidden="true" style={{ color: "#B91C2E" }}> *</span></span>
      <div className="thumbs">
      {it.photos.map((ph) => (<Fragment key={ph.key}>
      <div className="thumb"><img src={ph.url} alt={`Ảnh món #${it.n} đã tải lên ${ph.n}`} /><button type="button" onClick={ph.remove} aria-label={`Xóa ảnh ${ph.n} của món #${it.n}`}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"></path></svg></button></div>
      </Fragment>))}
      {it.canAddPhoto && (<><label className="drop thumb" style={{ border: `1.5px dashed ${it.ePhoto ? "#B91C2E" : "#65708A"}`, flexDirection: "column", gap: "4px", fontSize: "13px", minHeight: "0" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><circle cx="12" cy="13" r="3.5"></circle></svg>Thêm ảnh <span className="num">{it.photoCountText}</span><input id={`ph-${it.k}`} accept="image/jpeg,image/png" multiple aria-labelledby={`phl-${it.k}`} aria-required="true" aria-invalid={it.ePhotoAttr} type="file" onChange={it.onPhotos} /></label></>)}
      </div>
      <div className="hint">Chọn 1-6 ảnh rõ nét, đủ sáng; nên chụp toàn cảnh và cận cảnh vết xước (nếu có). JPG hoặc PNG, tối đa 5 MB mỗi ảnh.</div>
      {it.ePhoto && (<><div className="err">Vui lòng thêm ít nhất 1 ảnh cho món đồ.</div></>)}
      {!!it.photoErr && (<><div className="err">{it.photoErr}</div></>)}
      </div>
      </div>
      <div className="est" aria-live="polite">
      {it.est && (<>
      <div className="bar" aria-hidden="true"><span className="b-seller" style={{ width: it.wReceive }}></span><span className="b-fee" style={{ width: it.wCommission }}></span></div>
      <dl className="est-grid">
      <div><dt>Giá bạn đặt</dt><dd className="num">{vnd(it.est.seller)}</dd></div>
      <div><dt>− Hoa hồng ReFit ({it.est.pct}%)</dt><dd className="num">{vnd(it.est.commission)}</dd></div>
      <div><dt>= Bạn nhận được</dt><dd className="num" style={{ color: "#1E3AC8" }}>{vnd(it.est.receive)}</dd></div>
      </dl>
      <p className="listed"><span>Giá đăng trên web <strong className="num">{vnd(it.est.listed)}</strong></span><span>Đã gồm 5% phí duy trì sàn do người mua trả, không trừ vào tiền của bạn.</span></p>
      <p className="gain">Bán từ ngày 15: bạn nhận <span className="num">{vnd(it.est.lateGets)}</span> (giảm 30% hoa hồng).</p>
      </>)}
      {!it.est && (<>
      <div style={{ display: "flex", gap: "12px", alignItems: "center" }}><div className="bar" aria-hidden="true" style={{ flex: "1 1 auto", background: "#FFFFFF", border: "1.5px dashed #C3CEDF" }}></div><span style={{ fontSize: "14px", color: "#4F5973", flex: "0 1 auto" }}>Nhập giá bạn đặt để xem số tiền bạn nhận.</span></div>
      </>)}
      </div>
      </div>
      </Fragment>))}
      <button type="button" className="btn btn-ghost" onClick={addRow} style={{ alignSelf: "flex-start" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>Thêm món khác</button>

      {comboValid && (<>
      <div className="rise" style={{ background: "#FFFFFF", border: "1.5px solid #1E3AC8", borderRadius: "16px", padding: "18px", display: "flex", flexWrap: "wrap", gap: "16px", alignItems: "center" }}>
      <div className="pic" style={{ flex: "0 0 148px", aspectRatio: "4 / 3", borderRadius: "10px" }}><img alt={comboAlt} src={comboImg} /></div>
      <div style={{ flex: "1 1 300px", minWidth: "0", display: "flex", flexDirection: "column", gap: "10px" }}>
      <div><h3 style={{ margin: "0", fontSize: "17px", fontWeight: "800" }}>Các món bạn nhập đủ điều kiện tạo một bộ hoàn chỉnh</h3><p style={{ margin: "4px 0 0", fontSize: "14px", color: "#4F5973" }}>Bạn đã có đủ món cốt lõi và từ 3 món trở lên cùng nhóm. Các món trong bộ dùng chung một đồng hồ 14 ngày.</p></div>
      <ul aria-label="Các món trong bộ" style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexWrap: "wrap", gap: "6px" }}>
      {comboSlots.map((c, i) => (<Fragment key={i}><li className={`pill ${c.cls}`}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>{c.label}</li></Fragment>))}
      </ul>
      <p style={{ margin: "0", display: "flex", flexWrap: "wrap", gap: "6px 10px", alignItems: "center", fontSize: "14px", color: "#2D354C" }}><span className="pill st-done">Người mua được Miễn phí giao</span>Combo luôn được giao miễn phí cho người mua.</p>
      <label className={`check ${bundleClass}`} htmlFor="bundle"><input id="bundle" type="checkbox" checked={bundle} onChange={toggleBundle} /><span><strong style={{ display: "block", fontSize: "15px" }}>Chỉ bán cả bộ</strong><span style={{ fontSize: "14px", color: "#4F5973" }}>{bundleHint}</span></span></label>
      </div>
      </div>
      </>)}
      {comboHint && (<>
      <p style={{ margin: "0", display: "flex", gap: "8px", alignItems: "flex-start", fontSize: "14px", color: "#2D354C", background: "#E9EEF5", borderRadius: "12px", padding: "12px 14px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "2px" }}><circle cx="12" cy="12" r="9"></circle><path d="M12 8h.01M11 12h1v5h1"></path></svg><span>{comboHintText}</span></p>
      </>)}

      </fieldset>

      <fieldset id="f-contact" className="fs"><legend><span className="fs-n" aria-hidden="true">2</span>Thông tin liên hệ và địa chỉ kiểm định</legend>
      <div className="contact-grid">
      <div><label className="label" htmlFor="fullname">Họ và tên<span aria-hidden="true" style={{ color: "#B91C2E" }}> *</span></label><input id="fullname" className="field" autoComplete="name" aria-invalid={eNameAttr} placeholder="Ví dụ: Trần Văn Bình" value={fullname} onChange={onFullname} />{eName && (<><div className="err">Vui lòng nhập họ và tên của bạn.</div></>)}</div>
      <div><label className="label" htmlFor="phone">Số điện thoại (ưu tiên có Zalo)<span aria-hidden="true" style={{ color: "#B91C2E" }}> *</span></label><input id="phone" className="field num" type="tel" autoComplete="tel" aria-invalid={ePhoneAttr} aria-describedby="phone-h" placeholder="Ví dụ: 0987 654 321" value={phone} onChange={onPhone} />{ePhone && (<><div className="err">{phoneErr}</div></>)}<div id="phone-h" className="hint">ReFit dùng số này để xác nhận lịch hẹn và gửi kết quả kiểm định.</div></div>
      <div><label className="label" htmlFor="district">Quận tại Hà Nội<span aria-hidden="true" style={{ color: "#B91C2E" }}> *</span></label><select id="district" className="field" aria-invalid={eDistrictAttr} value={district} onChange={onDistrict}><option value="">Chọn quận</option><option value="Cầu Giấy">Cầu Giấy</option><option value="Đống Đa">Đống Đa</option><option value="Hai Bà Trưng">Hai Bà Trưng</option><option value="Thanh Xuân">Thanh Xuân</option><option value="Nam Từ Liêm">Nam Từ Liêm</option><option value="Bắc Từ Liêm">Bắc Từ Liêm</option><option value="Ba Đình">Ba Đình</option><option value="Hà Đông">Hà Đông</option></select>{eDistrict && (<><div className="err">Vui lòng chọn quận thuộc khu vực phục vụ của ReFit.</div></>)}<div className="hint">ReFit kiểm định tại 8 quận: Cầu Giấy, Đống Đa, Hai Bà Trưng, Thanh Xuân, Nam Từ Liêm, Bắc Từ Liêm, Ba Đình, Hà Đông.</div></div>
      <div><label className="label" htmlFor="address">Địa chỉ chi tiết<span aria-hidden="true" style={{ color: "#B91C2E" }}> *</span></label><input id="address" className="field" autoComplete="street-address" aria-invalid={eAddrAttr} aria-describedby="addr-h" placeholder="Số nhà, ngõ, tên đường, tầng hoặc tên tòa nhà" value={address} onChange={onAddress} />{eAddr && (<><div className="err">Vui lòng nhập địa chỉ chi tiết để Kiểm định viên tìm nhà.</div></>)}</div>
      <p id="addr-h" style={{ gridColumn: "1 / -1", margin: "-4px 0 0", display: "flex", gap: "8px", alignItems: "center", fontSize: "13px", color: "#4F5973" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>Địa chỉ chỉ dùng cho Kiểm định viên và Giao vận, không hiển thị công khai với người mua.</p>
      <div style={{ gridColumn: "1 / -1" }}><label className="label" htmlFor="desc">Ghi chú cho buổi kiểm định (không bắt buộc)</label><textarea id="desc" className="field" placeholder="Ví dụ: nhà ở tầng 4 không có thang máy, gọi trước 15 phút." value={desc} onChange={onDesc}></textarea></div>
      </div>
      </fieldset>

      <fieldset id="f-schedule" className="fs"><legend><span className="fs-n" aria-hidden="true">3</span>Chọn lịch Kiểm định viên đến nhà</legend>
      <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>Chọn một khung giờ trong 3 ngày tới. Mỗi buổi kiểm định, làm sạch và chụp ảnh thường mất 20–40 phút tùy số lượng món.</p>
      <div>
      <span className="label" id="date-l">Ngày hẹn<span aria-hidden="true" style={{ color: "#B91C2E" }}> *</span></span>
      <div id="f-date" className={`tiles ${dateErrClass}`} role="group" aria-labelledby="date-l">
      {dates.map((d, i) => (<Fragment key={i}><button type="button" className="tile" aria-pressed={d.pressed} aria-label={d.label} onClick={d.pick}><span className="tile-sub">{d.wd}</span><span className="num" style={{ fontSize: "28px", fontWeight: "800", lineHeight: "1.1" }}>{d.day}</span><span className="tile-sub num">tháng {d.month}</span></button></Fragment>))}
      </div>
      {eDate && (<><div className="err">Vui lòng chọn ngày hẹn kiểm định.</div></>)}
      </div>
      <div>
      <span className="label" id="slot-l">Khung giờ<span aria-hidden="true" style={{ color: "#B91C2E" }}> *</span></span>
      <div id="f-slot" className={`tiles ${slotErrClass}`} role="group" aria-labelledby="slot-l">
      {slots.map((sl, i) => (<Fragment key={i}><button type="button" className="tile slot" aria-pressed={sl.pressed} onClick={sl.pick}>
      {sl.isAm && (<><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="14" r="4"></circle><path d="M12 4v3M4.9 7.9l2 2M19.1 7.9l-2 2M3 18h18"></path></svg></>)}
      {sl.isPm && (<><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path></svg></>)}
      {sl.isEve && (<><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"></path></svg></>)}
      <span className="num" style={{ fontSize: "15px", fontWeight: "800" }}>{sl.label}</span></button></Fragment>))}
      </div>
      {eSlot && (<><div className="err">Vui lòng chọn khung giờ kiểm định.</div></>)}
      </div>
      <p style={{ margin: "0", display: "flex", gap: "10px", alignItems: "flex-start", fontSize: "14px", background: "#F3ECE1", borderRadius: "12px", padding: "12px 14px" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "2px" }}><path d="M3 11 12 4l9 7"></path><path d="M5 10v10h14V10"></path></svg>Sau khi kiểm định, món đồ vẫn ở lại nhà bạn cho đến khi có người đặt mua.</p>
      </fieldset>

      </form>

      <aside className="sell-aside" aria-label="Tiêu chí nhận đồ và tạm tính" style={{ flex: "1 1 340px", minWidth: "0", display: "flex", flexDirection: "column", gap: "20px", alignSelf: "stretch" }}>
      <div className="rules-d" style={{ background: "#E9EEF5", borderRadius: "20px", padding: "22px", display: "flex", flexDirection: "column", gap: "14px" }}>
      <h2 style={{ margin: "0", fontSize: "18px", fontWeight: "800", display: "flex", alignItems: "center", gap: "8px" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#006B46" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>ReFit nhận</h2>
      <ul className="sell-list acc">
      <li><div className="pic"><img alt="Bộ góc học tập: bàn, ghế, đèn bàn, kệ sách" src={imageUrl("combo-ht01")} /></div><span style={{ minWidth: "0" }}><strong style={{ display: "block" }}>Combo góc học tập</strong><span style={{ color: "#2D354C" }}>Bàn học hoặc bàn làm việc, ghế, đèn bàn, kệ hoặc tủ sách tháo lắp được.</span></span></li>
      <li><div className="pic"><img alt="Bộ góc sửa soạn: giá treo, gương toàn thân, kệ giày" src={imageUrl("combo-ss01")} /></div><span style={{ minWidth: "0" }}><strong style={{ display: "block" }}>Combo góc sửa soạn</strong><span style={{ color: "#2D354C" }}>Giá hoặc cây treo quần áo, gương toàn thân, gương nhỏ để bàn, kệ để giày, ghế xếp nhỏ gọn.</span></span></li>
      <li><div className="pic"><img alt="Bàn gấp mini mặt gỗ" src={imageUrl("listing-rf-bg-0250")} /></div><span style={{ minWidth: "0" }}><strong style={{ display: "block" }}>Đồ nhỏ gọn (bán Món lẻ)</strong><span style={{ color: "#2D354C" }}>Bàn gấp hoặc bàn nhỏ, tủ nhựa hoặc hộc kéo nhỏ, hộp đựng đồ, móc treo.</span></span></li>
      </ul>
      <h2 style={{ margin: "6px 0 0", paddingTop: "14px", borderTop: "1.5px solid #C3CEDF", fontSize: "18px", fontWeight: "800", display: "flex", alignItems: "center", gap: "8px" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#B91C2E" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"></path></svg>ReFit chưa nhận</h2>
      <ul className="sell-list">
      <li><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#B91C2E" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"></path></svg>Giường, nệm, sofa, tủ quần áo lớn, bàn ăn, đồ điện lớn hoặc món ngoài danh mục trên.</li>
      <li><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#B91C2E" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"></path></svg>Đồ có lỗi kết cấu nghiêm trọng như khung gãy, chân gãy, mối mọt đang ăn.</li>
      </ul>
      <figure style={{ margin: "0", display: "flex", gap: "12px", alignItems: "center", background: "#FFFFFF", borderRadius: "12px", padding: "8px" }}><div className="pic" style={{ width: "88px", height: "66px", borderRadius: "8px", flex: "none" }}><img alt="Chân đế ghế xoay văn phòng bị nứt gãy, ảnh kiểm định" src={imageUrl("seller-lh-2412-chair")} /></div><figcaption style={{ fontSize: "13px", color: "#2D354C" }}><strong style={{ display: "block", color: "#B91C2E" }}>Không đạt · Không thu phí</strong>Ghế xoay văn phòng gãy chân đế.</figcaption></figure>
      <p style={{ margin: "0", fontSize: "13px", color: "#4F5973" }}>ReFit chỉ kiểm định và làm sạch bề mặt, không nhận sửa đồ hỏng kết cấu. Món không đạt khi kiểm định sẽ không thu phí.</p>
      </div>
      <section className="sum-card" aria-labelledby="sum-h" style={{ background: "#0E1635", color: "#FFFFFF", borderRadius: "16px", padding: "22px", display: "flex", flexDirection: "column", gap: "14px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "4px 16px", alignItems: "baseline" }}><h2 id="sum-h" style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}>Tạm tính toàn bộ danh sách</h2><span style={{ fontSize: "14px", color: "#D9E0EA" }}><strong className="num" style={{ color: "#FFFFFF" }}>{sumCount}</strong> món</span></div>
      <div className="bar" aria-hidden="true" style={{ background: "rgba(255,255,255,.15)", height: "14px" }}><span style={{ width: sumWSeller, background: "#2CE69B" }}></span><span style={{ width: sumWFee, background: "#9AAAD0" }}></span></div>
      <dl aria-live="polite" style={{ margin: "0", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px", padding: "8px 0" }}><dt style={{ fontSize: "14px", color: "#D9E0EA", display: "flex", alignItems: "center", gap: "6px" }}>Giá bạn đặt</dt><dd className="num" style={{ margin: "0", fontSize: "18px", fontWeight: "800", whiteSpace: "nowrap" }}>{sumSeller}</dd></div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px", padding: "8px 0", borderTop: "1px solid rgba(255,255,255,.15)" }}><dt style={{ fontSize: "14px", color: "#D9E0EA", display: "flex", alignItems: "center", gap: "6px" }}><span className="dot" style={{ background: "#9AAAD0" }}></span>− Hoa hồng ReFit dự kiến</dt><dd className="num" style={{ margin: "0", fontSize: "18px", fontWeight: "800", whiteSpace: "nowrap" }}>{sumCommission}</dd></div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px", padding: "10px 0 0", borderTop: "1.5px solid #C3CEDF" }}><dt style={{ fontSize: "14px", fontWeight: "700", display: "flex", alignItems: "center", gap: "6px" }}><span className="dot" style={{ background: "#2CE69B" }}></span>Bạn nhận được dự kiến</dt><dd className="num" style={{ margin: "0", fontSize: "22px", fontWeight: "800", whiteSpace: "nowrap", color: "#2CE69B" }}>{sumReceive}</dd></div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px", padding: "8px 0 0" }}><dt style={{ fontSize: "13px", color: "#C3CEDF" }}>Giá đăng trên web</dt><dd className="num" style={{ margin: "0", fontSize: "14px", fontWeight: "700", whiteSpace: "nowrap", color: "#D9E0EA" }}>{sumListed}</dd></div>
      </dl>
      <p style={{ margin: "0", fontSize: "13px", color: "#C3CEDF" }}>Giá đăng đã gồm 5% phí duy trì sàn do người mua trả. Bạn không phải trả phí giao; phí này tính riêng cho người mua. Số liệu được xác nhận lại sau khi Kiểm định viên kiểm tra thực tế từng món.</p>
      <p style={{ margin: "0", display: "flex", gap: "8px", alignItems: "flex-start", fontSize: "14px", color: "#E9EEF5", paddingTop: "12px", borderTop: "1px solid rgba(255,255,255,.15)" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2CE69B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "2px" }}><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg><span><strong style={{ color: "#FFFFFF" }}>Cam kết bán trong 14 ngày.</strong> Từ ngày 15, hoa hồng giảm 30%, phần giảm cộng thẳng vào tiền bạn nhận. Rút tin miễn phí bất cứ lúc nào.</span></p>
      {showErrors && (<><p style={{ margin: "0", fontSize: "14px", fontWeight: "700", color: "#FFFFFF", background: "#B91C2E", borderRadius: "10px", padding: "8px 12px" }}>Còn <span className="num">{errorCount}</span> mục cần sửa. <a href="#loi" style={{ color: "#FFFFFF" }}>Xem danh sách</a></p></>)}
      <button type="submit" form="sell-form" className="btn btn-mint btn-lg sell-submit" disabled={sending} style={{ width: "100%" }}>{submitLabel}</button>
      <p style={{ margin: "0", fontSize: "13px", color: "#D9E0EA" }}>0 ₫ trả trước. Đặt lịch và kiểm định không thu phí. ReFit chỉ trừ hoa hồng khi món được bán thành công và qua 7 ngày đổi trả.</p>
      <p style={{ margin: "0", fontSize: "14px", color: "#D9E0EA" }}>Cần hỏi nhanh? Gọi hoặc nhắn Zalo <a className="num" href="tel:02437772026" style={{ fontWeight: "800", color: "#FFFFFF", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", minHeight: "32px" }}>0243 777 2026</a></p>
      </section>
      </aside>
      </div>
      </>)}
      </section>
      </main>
    </StoreLayout>
  );
}
