// Kiểm định tại nhà và tem QR (final/AdminQC.dc.html): the queue of items from the inspection
// visits, the 10-criteria checklist with its live grade, cleaning and photos, then either the
// result and fee sent to the seller (the item gets its RF code) or a refusal with its reason.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ChangeEvent, type MouseEvent } from "react";
import { Link } from "react-router";
import { api, imageUrl, uploadImage } from "../api/client";
import { AdminShell } from "../components/AdminShell";
import { GradeStamp } from "../components/GradeStamp";
import { StatusPill } from "../components/StatusPill";
import { TemCard } from "../components/TemCard";
import { useToast } from "../components/Toast";
import { date, dayMonth, phone, vnd } from "../lib/format";
import { canSection } from "../lib/roles";
import { GRADE, type Grade, type Tone } from "../lib/status";
import { isBulky } from "../lib/size";
import { parseSize, sizeChanges, sizeText, type SizeText } from "./admin/measure";
import { gradeOf, type Mark } from "./admin/qcGrade";
import { adminKey, longDate, photoIn, useFail, useRefreshAdmin, useRole, type S } from "./admin/shared";
import "./AdminQC.css";

type Board = S["InspectionBoard"];
type Visit = S["AppointmentOut"];
type Listing = S["SellerListing"];

const BOARD_KEY = adminKey("inspection");

/** What the inspector has done on one item so far; it stays on this page until it is sent or refused. */
interface Draft {
  marks: Mark[];
  /** Defect text per criterion; only the ones marked "defect" are sent. */
  notes: string[];
  /** Image ids per photo slot, in SLOTS order. */
  photos: (string | null)[];
  cleaned: boolean;
  /** The inspector's measurements as typed; null until touched, which keeps the seller's. */
  size: SizeText | null;
}

/** One queue entry: the item and the visit it came from. */
interface Entry {
  item: Listing;
  visit: Visit;
  state: QueueState;
}

type QueueState = "todo" | "sent" | "refused";

const QUEUE_STATE: Partial<Record<Listing["status"], QueueState>> = { submitted: "todo", inspected: "sent", refused: "refused" };
const PILL: Record<QueueState, [string, Tone]> = { todo: ["Chờ kiểm định", "st-prep"], sent: ["Đã gửi phí", "st-wait"], refused: ["Đã từ chối", "st-bad"] };
const FILTERS: [QueueState | "all", string][] = [["all", "Tất cả"], ["todo", "Chờ kiểm định"], ["sent", "Đã gửi phí"], ["refused", "Đã từ chối"]];
const GROUP: Record<Listing["group"], string> = { hoc_tap: "Combo góc học tập", sua_soan: "Combo góc sửa soạn", compact: "Đồ nhỏ gọn" };

/** What to check per criterion; the names come from the board, in this order. */
const HINTS = [
  "Kiểm tra nứt, gãy, cong vênh chân hoặc khung chính.",
  "Kiểm tra lỗ mọt, bột gỗ, mốc sâu ở gầm và mặt sau.",
  "Kiểm tra độ chắc chắn, không long ốc hoặc chờn ren.",
  "Đặt trên mặt phẳng, kiểm tra độ khập khiễng khi tì lực.",
  "Thử đóng mở ngăn kéo, cửa tủ, chốt khóa chân bàn gấp.",
  "Ghi nhận vết xước, ố màu, tróc sơn, vết bút nếu có.",
  "Kiểm tra nứt mặt gương, bong thủy, cạnh sứt gây mất an toàn.",
  "Cắm thử nguồn, công tắc, dây điện và độ sáng. Chọn Không áp dụng với món không dùng điện.",
  "Lau bụi, vệ sinh bề mặt, khử mùi nhẹ tại nhà người bán.",
  "Đủ ngăn, kệ, nắp, thanh treo hoặc ốc đi kèm để sử dụng bình thường.",
];
const MEASURES: [keyof SizeText, string][] = [["length_cm", "Dài (cm)"], ["width_cm", "Rộng (cm)"], ["height_cm", "Cao (cm)"], ["weight_kg", "Cân nặng (kg)"]];
const SLOTS: [string, string, S["PhotoSlot"]][] = [["Toàn cảnh", "Thấy đủ dáng món đồ", "overview"], ["Mặt trước", "Chính diện bề mặt dùng chính", "front"], ["Cận lỗi đã ghi", "Rõ từng lỗi đã ghi nhận", "defect"], ["Nhãn và kích thước", "Tem hãng hoặc thước đo", "label"]];
const REASONS = [
  "Lỗi kết cấu nặng (khung gãy, chân gãy, nứt chịu lực)",
  "Mối mọt đang hoạt động hoặc ẩm mốc nặng",
  "Ngoài danh mục đồ ReFit nhận",
  "Thiếu bộ phận quan trọng không thể sử dụng",
  "Lý do khác",
];
const GRADE_TITLE: Record<Grade | "X", string> = { A: "Hạng A · Gần như mới", B: "Hạng B · Có vết dùng nhẹ", C: "Hạng C · Còn dùng tốt, có lỗi đã ghi nhận", X: "Không đạt · Từ chối đăng" };
const LADDER: [Grade | "X", string][] = [["A", "0 tiêu chí Có lỗi"], ["B", "1–2 tiêu chí Có lỗi bề mặt nhỏ"], ["C", "Từ 3 tiêu chí Có lỗi, ghi rõ trên tem"], ["X", "Có tiêu chí Không đạt, không thu phí"]];
const ROW_BG: Record<string, string> = { pass: "#FFFFFF", defect: "#F3FAFD", fail: "#FEF1F3", na: "#FAFBFA" };
/** Criteria that may be marked Không áp dụng, as in the design: 8. Đèn và điện, for items without power. */
const NA_OK: ReadonlySet<number> = new Set([7]);

/** Refusals are sent as "<reason>: <note>"; older ones are free text. */
function splitReason(text: string): [string, string] {
  const reason = REASONS.find((r) => text.startsWith(`${r}: `));
  return reason ? [reason, text.slice(reason.length + 2)] : [text, ""];
}

const blank = (n: number): Draft => ({ marks: Array(n).fill(null), notes: Array(n).fill(""), photos: SLOTS.map(() => null), cleaned: false, size: null });
const weekday = (iso: string) => longDate(iso).split(",")[0];

const CHEVRON = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>;
const CHECK = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>;
const CIRCLE = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="8" /></svg>;
const CAMERA = <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>;
const CROSS = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;
const PRINTER = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z" /></svg>;
const SEARCH = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>;
const BIG_CHECK = <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: "2px" }}><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></svg>;
const BIG_CROSS = <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flex: "none", marginTop: "2px" }}><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" /></svg>;

export default function AdminQC() {
  const toast = useToast();
  const fail = useFail();
  const refresh = useRefreshAdmin();
  const client = useQueryClient();
  const role = useRole();
  const canDispatch = role ? canSection(role, "dispatch") : false;
  const { data: board, isError, refetch } = useQuery({ queryKey: BOARD_KEY, queryFn: () => api.get<Board>("/admin/inspection") });
  const criteria = board?.criteria ?? [];

  // Items whose inspection is open or awaiting the seller; live and sold items left this page. Oldest visit first.
  const entries: Entry[] = [...(board?.appointments ?? [])]
    .sort((a, b) => a.code.localeCompare(b.code))
    .flatMap((visit) => visit.items.flatMap((item) => {
      const state = QUEUE_STATE[item.status];
      return state ? [{ item, visit, state }] : [];
    }));

  const [pick, setPick] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [filter, setFilter] = useState<QueueState | "all">("all");
  const [q, setQ] = useState("");
  const [tried, setTried] = useState(false);
  const [refuse, setRefuse] = useState<{ reason: string; note: string; armed: boolean; tried: boolean } | null>(null);
  const [add, setAdd] = useState({ crit: "", text: "", tried: false });
  const [uploading, setUploading] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const slotRef = useRef(0);
  // An action swaps the view out from under the button: hand focus to the new view's heading.
  const moved = useRef(false);
  const focusRef = (el: HTMLHeadingElement | null) => {
    if (el && moved.current) {
      moved.current = false;
      el.focus({ preventScroll: true });
    }
  };

  const cur = entries.find((e) => e.item.code === pick) ?? entries.find((e) => e.state === "todo") ?? entries[0];
  const draft = (cur && drafts[cur.item.code]) || blank(criteria.length || 10);
  const { marks, notes, photos } = draft;
  const grade = gradeOf(marks);
  const left = marks.filter((m) => m === null).length;
  const fails = marks.filter((m) => m === "fail").length;
  const nas = marks.filter((m) => m === "na").length;
  /** Every criterion marked, none failed, yet no grade: all of them are Không áp dụng, which the backend refuses. */
  const allNa = left === 0 && !fails && grade === null;
  const defIdx = marks.flatMap((m, i) => (m === "defect" ? [i] : []));
  const photoCount = photos.filter(Boolean).length;
  const checkOk = left === 0 && !fails && !allNa;
  const photosOk = !!photos[0] && !!photos[1] && photoCount >= 3;
  const defPhotoOk = !defIdx.length || (!!photos[2] && defIdx.every((i) => notes[i]!.trim()));
  const sizeTyped = cur ? (draft.size ?? sizeText(cur.item)) : null;
  const measured = sizeTyped ? parseSize(sizeTyped) : null;
  const sizeOk = !!measured;
  const bulky = measured ? isBulky(measured) : !!cur?.item.bulky;
  const ready = [
    { ok: checkOk, text: `Bảng kiểm: ${10 - left}/10 tiêu chí` },
    { ok: photosOk, text: `Ảnh: ${photoCount} ảnh, cần Toàn cảnh, Mặt trước và tối thiểu 3` },
    ...(defIdx.length ? [{ ok: defPhotoOk, text: "Mô tả lỗi và ảnh Cận lỗi đã ghi" }] : []),
    { ok: draft.cleaned, text: "Đã làm sạch tại nhà người bán" },
    { ok: sizeOk, text: "Kích thước và cân nặng hợp lệ" },
  ];
  const readyLeft = ready.filter((r) => !r.ok).length;
  const errors = [
    !checkOk && (allNa ? "Không thể gửi khi mọi tiêu chí đều Không áp dụng." : "Hoàn thành đủ 10 tiêu chí kiểm định trước khi gửi kết quả."),
    !photosOk && "Tải lên đủ ảnh Toàn cảnh và Mặt trước, tối thiểu 3 ảnh.",
    !defPhotoOk && "Món có lỗi đã ghi nhận: cần ít nhất 1 ảnh Cận lỗi đã ghi và mô tả lỗi.",
    !draft.cleaned && "Xác nhận Đã làm sạch trước khi gửi kết quả cho người bán.",
    !sizeOk && "Nhập dài, rộng, cao từ 1 đến 300 cm (số nguyên) và cân nặng từ trên 0 đến 200 kg.",
  ].filter((e): e is string => !!e);
  const nextTodo = entries.find((e) => e.state === "todo" && e.item.code !== cur?.item.code);

  const qq = q.trim().toLowerCase();
  const shown = entries.filter((e) => (filter === "all" || e.state === filter) && (!qq || `${e.item.code} ${e.item.appointment_code} ${e.item.title}`.toLowerCase().includes(qq)));

  /** Changes the current item's draft from its latest stored state, so two clicks in one render both land. */
  const updateDraft = (change: (d: Draft) => Partial<Draft>) => {
    if (!cur) return;
    const code = cur.item.code;
    const n = criteria.length || 10;
    setDrafts((all) => {
      const base = all[code] ?? blank(n);
      return { ...all, [code]: { ...base, ...change(base) } };
    });
  };
  const setDraft = (patch: Partial<Draft>) => updateDraft(() => patch);
  const setMark = (i: number, value: S["Check"]) => updateDraft((d) => ({ marks: d.marks.map((m, j) => (j === i ? (m === value ? null : value) : m)) }));
  const setNote = (i: number, text: string) => updateDraft((d) => ({ notes: d.notes.map((n, j) => (j === i ? text : n)) }));

  const go = (code: string) => {
    setPick(code);
    setTried(false);
    setRefuse(null);
    setAdd({ crit: "", text: "", tried: false });
  };

  /** The answer replaces the item in the board, under its new code, so the result shows before the refetch lands. */
  const landed = (oldCode: string) => (listing: Listing) => {
    client.setQueryData<Board>(BOARD_KEY, (b) => b && { ...b, appointments: b.appointments.map((a) => ({ ...a, items: a.items.map((i) => (i.code === oldCode ? listing : i)) })) });
    setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([code]) => code !== oldCode)));
    moved.current = true;
    go(listing.code);
    refresh();
  };
  // Each photo goes with its slot: an empty slot must not shift the ones after it.
  const taken = photos.flatMap((id, i) => (id ? [{ id, slot: SLOTS[i]![2] }] : []));
  const refitPhotos = { refit_photo_ids: taken.map((p) => p.id), refit_photo_slots: taken.map((p) => p.slot) };
  const send = useMutation({
    mutationFn: (code: string) =>
      api.put<Listing>(`/admin/listings/${code}/inspection`, {
        checklist: marks,
        defects: defIdx.map((i) => notes[i]!.trim()),
        cleaned: draft.cleaned,
        ...refitPhotos,
        ...(measured && cur ? sizeChanges(cur.item, measured) : {}),
      } satisfies S["InspectionIn"]),
    onSuccess: (listing, code) => {
      landed(code)(listing);
      toast(`Đã gửi kết quả hạng ${listing.grade} · ${listing.code}`);
    },
    onError: fail,
  });
  const refuseMut = useMutation({
    mutationFn: ({ code, reason }: { code: string; reason: string }) =>
      api.post<Listing>(`/admin/listings/${code}/refuse`, { reason, checklist: marks, ...refitPhotos } satisfies S["RefuseIn"]),
    onSuccess: (listing, { code }) => landed(code)(listing),
    onError: fail,
  });

  const print = useMutation({
    mutationFn: (code: string) => api.post<Listing>(`/admin/listings/${code}/tem`),
    onSuccess: (listing) => {
      client.setQueryData<Board>(BOARD_KEY, (b) => b && { ...b, appointments: b.appointments.map((a) => ({ ...a, items: a.items.map((i) => (i.code === listing.code ? listing : i)) })) });
      toast(`Đã gửi lệnh in Tem kiểm định QR ${listing.tem_code} · Hạng ${grade}.`);
    },
    onError: fail,
  });
  const canPrint = grade !== null && grade !== "X";

  const onSend = () => {
    if (!cur) return;
    if (errors.length) return setTried(true);
    send.mutate(cur.item.code);
  };
  const openRefuse = () => {
    const at = marks.indexOf("fail");
    const auto = at === 1 ? REASONS[1]! : at === 9 ? REASONS[3]! : at >= 0 ? REASONS[0]! : "";
    setRefuse((r) => ({ reason: r?.reason || auto, note: r?.note ?? "", armed: false, tried: false }));
  };
  const confirmRefuse = () => {
    if (!cur || !refuse) return;
    if (!refuse.reason || !refuse.note.trim()) return setRefuse({ ...refuse, tried: true });
    if (!refuse.armed) return setRefuse({ ...refuse, armed: true });
    refuseMut.mutate({ code: cur.item.code, reason: `${refuse.reason}: ${refuse.note.trim()}` });
  };
  const toReasons = (e: MouseEvent) => {
    e.preventDefault();
    document.getElementById("rs-h")?.scrollIntoView({ block: "start" });
  };

  const pickPhoto = (i: number) => {
    slotRef.current = i;
    fileRef.current?.click();
  };
  const onFile = async (ev: ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file || !cur) return;
    const code = cur.item.code;
    const i = slotRef.current;
    setUploading(i);
    try {
      const id = await uploadImage(file);
      setDrafts((d) => {
        const base = d[code] ?? draft;
        return { ...d, [code]: { ...base, photos: base.photos.map((p, j) => (j === i ? id : p)) } };
      });
    } catch (error) {
      fail(error);
    } finally {
      setUploading(null);
    }
  };

  const addOpts = criteria.map((name, i) => ({ i, name })).filter(({ i }) => marks[i] !== "defect" && marks[i] !== "fail");
  const addCrit = addOpts.some((o) => String(o.i) === add.crit) ? add.crit : String(addOpts[0]?.i ?? "");
  const addDefect = () => {
    const text = add.text.trim();
    const i = Number(addCrit);
    if (!text || addCrit === "") return setAdd({ ...add, tried: true });
    updateDraft((d) => ({ marks: d.marks.map((m, j) => (j === i ? "defect" : m)), notes: d.notes.map((n, j) => (j === i ? text : n)) }));
    setAdd({ crit: "", text: "", tried: false });
  };
  const focusNote = (i: number) => (e: MouseEvent) => {
    e.preventDefault();
    document.getElementById(`qc-def-${i + 1}`)?.focus();
  };

  const item = cur?.item;
  const visit = cur?.visit;
  const sellerPhoto = item?.photo_ids[0];
  const canInspect = !!item?.actions.includes("inspect");
  const canRefuse = !!item?.actions.includes("refuse");
  const gradeClass = grade === "X" ? "qc-fail" : grade ? GRADE[grade].stamp : "qc-pending";
  const todoCount = entries.filter((e) => e.state === "todo").length;
  const [refusedReason, refusedNote] = splitReason(item?.refuse_reason ?? "");

  return (
    <AdminShell page="admin-qc" title="Kiểm định và tem QR · Pre-loved ReFit Nội bộ">
      <nav className="crumb" aria-label="Đường dẫn" style={{ fontSize: "14px", color: "#4F5973" }}>
        {canDispatch && <><Link to="/admin">Điều phối</Link> <span aria-hidden="true">/</span> </>}
        <span aria-current="page">Kiểm định và tem QR</span>
      </nav>
      <h1 className="qc-h1" style={{ margin: "6px 0 0", fontSize: "32px", lineHeight: "1.15", fontWeight: "800" }}>Kiểm định tại nhà và tạo tem QR</h1>

      <section aria-labelledby="qu-h" style={{ marginTop: "20px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 16px", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
          <h2 id="qu-h" style={{ margin: "0", fontSize: "14px", fontWeight: "800", color: "#2D354C" }}>Hàng đợi kiểm định · <span className="num">{entries.length}</span> món, <span className="num">{todoCount}</span> chờ kiểm định</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 12px", alignItems: "center", flex: "1 1 520px", justifyContent: "flex-end", minWidth: "0" }}>
            <div role="group" aria-label="Lọc theo trạng thái" style={{ display: "flex", gap: "6px", minWidth: "0" }}>
              {FILTERS.map(([key, label]) => (
                <button key={key} type="button" className="chip" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label} <span className="num" style={{ opacity: ".75" }}>{key === "all" ? entries.length : entries.filter((e) => e.state === key).length}</span></button>
              ))}
            </div>
            <label className="a-search"><span className="sr">Tìm mã LH, mã RF hoặc tên món</span>{SEARCH}<input className="field" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm mã LH, mã RF, tên món" /></label>
          </div>
        </div>
        {!board && !isError && <p className="card" style={{ margin: "0", padding: "14px 16px", color: "#4F5973" }}>Đang tải hàng đợi kiểm định…</p>}
        {isError && (
          <div className="card" role="alert" style={{ padding: "14px 16px", display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "center", justifyContent: "space-between" }}>
            <strong>Không tải được hàng đợi kiểm định.</strong>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => refetch()}>Thử lại</button>
          </div>
        )}
        {shown.length > 0 && (
          <div className="qc-queue" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "10px" }}>
            {shown.map(({ item: it, visit: v, state }) => (
              <button key={it.code} type="button" className="qitem" aria-pressed={it.code === item?.code} onClick={() => go(it.code)}>
                <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}><strong className="num" style={{ fontSize: "13px" }}>{it.code}</strong><StatusPill tone={PILL[state][1]}>{PILL[state][0]}</StatusPill></span>
                <span style={{ fontWeight: "700", overflowWrap: "anywhere" }}>{it.title}</span>
                <span style={{ fontSize: "13px", color: "#4F5973" }}>{v.code} · {state === "todo" ? `${weekday(v.date)} ${dayMonth(v.date)}, ${v.slot_hours}` : `${v.seller_name} · ${v.district_name}`}</span>
                <span className="num" style={{ fontSize: "13px", color: "#2D354C", fontWeight: "500" }}>{state === "todo" ? `Đã chấm ${(drafts[it.code]?.marks ?? []).filter(Boolean).length}/10 tiêu chí` : state === "sent" ? "Chờ người bán đồng ý phí" : "Không thu phí"}</span>
              </button>
            ))}
          </div>
        )}
        {board && entries.length > 0 && shown.length === 0 && (
          <div className="card" style={{ padding: "14px 16px", display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "center", justifyContent: "space-between" }}>
            <span><strong>Không có món nào khớp bộ lọc</strong><span style={{ display: "block", fontSize: "14px", color: "#4F5973" }}>Thử bỏ từ khóa hoặc chọn Tất cả.</span></span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setQ(""); setFilter("all"); }}>Xóa bộ lọc</button>
          </div>
        )}
      </section>

      {cur && item && visit && cur.state === "todo" && (
        <div className="qc-formpad" style={{ marginTop: "24px", display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "flex-start" }}>
          <div style={{ flex: "999 1 600px", minWidth: "0", display: "flex", flexDirection: "column", gap: "20px" }}>
            <section className="card" aria-labelledby="cur-h" style={{ padding: "20px" }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", alignItems: "flex-start" }}>
                <div className="pic" style={{ aspectRatio: "4 / 3", width: "148px", flex: "none", borderRadius: "12px" }}>{sellerPhoto && <img alt={`${item.title}, ảnh người bán gửi khi đặt lịch`} src={imageUrl(sellerPhoto)} />}</div>
                <div style={{ flex: "1 1 260px", minWidth: "0" }}>
                  <p className="num" style={{ margin: "0", fontSize: "13px", color: "#4F5973" }}>{item.code} · Lịch hẹn {visit.code}</p>
                  <h2 id="cur-h" ref={focusRef} tabIndex={-1} style={{ margin: "2px 0 6px", fontSize: "24px", lineHeight: "1.2", fontWeight: "800", overflowWrap: "anywhere" }}>{item.title}</h2>
                  <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>{visit.seller_name} · {phone(visit.phone)} · {visit.district_name}</p>
                  <p style={{ margin: "2px 0 0", fontSize: "14px", color: "#2D354C" }}>{longDate(visit.date)} · {visit.slot_hours} · {GROUP[item.group]}</p>
                </div>
              </div>
              <details className="fold" style={{ marginTop: "8px", borderTop: "1px solid #E9EEF5", paddingTop: "4px" }}>
                <summary>{CHEVRON}<span style={{ display: "flex", flexWrap: "wrap", gap: "0 6px" }}>Thông tin hiển thị trên sàn<span style={{ fontWeight: "500", color: item.size_material ? "#006B46" : "#B91C2E" }}>· {item.size_material ? "Đã đủ" : "Người bán chưa nhập kích thước, chất liệu"}</span></span></summary>
                <dl className="qc-info">
                  <div><dt>Tên món hiển thị trên sàn</dt><dd>{item.title}</dd></div>
                  <div><dt>Kích thước, chất liệu</dt><dd>{item.size_material || "Chưa có"}</dd></div>
                  <div><dt>Nhóm đồ · Loại món</dt><dd>{GROUP[item.group]} · {item.type_name}</dd></div>
                  {item.description && <div><dt>Mô tả của người bán</dt><dd>{item.description}</dd></div>}
                </dl>
              </details>
            </section>

            <section aria-labelledby="ck-h">
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
                <h2 id="ck-h" className="qc-step-h"><span className={`step${checkOk ? " done" : ""}`}>1</span>Bảng kiểm 10 tiêu chí</h2>
                <span className="num" style={{ fontSize: "14px", fontWeight: "700", color: "#4F5973" }}>Đã chấm {10 - left}/10</span>
              </div>
              <div style={{ marginBottom: "12px" }}>
                <div className="cbar" aria-hidden="true">{marks.map((m, i) => <span key={i} data-st={m ?? "blank"} />)}</div>
                <p style={{ margin: "6px 0 0", display: "flex", flexWrap: "wrap", gap: "2px 14px", fontSize: "13px", color: "#2D354C" }}>Đạt <strong className="num">{marks.filter((m) => m === "pass").length}</strong><span aria-hidden="true">·</span>Có lỗi <strong className="num">{defIdx.length}</strong><span aria-hidden="true">·</span>Không đạt <strong className="num">{fails}</strong><span aria-hidden="true">·</span>Không áp dụng <strong className="num">{nas}</strong></p>
              </div>
              <ol className="card" style={{ listStyle: "none", margin: "0", padding: "0", overflow: "hidden" }}>
                {criteria.map((name, i) => {
                  const title = `${i + 1}. ${name}`;
                  return (
                    <li key={name} className="crit" id={`qc-row-${i + 1}`} style={{ background: ROW_BG[marks[i] ?? ""] ?? "#FFFFFF" }}>
                      <span style={{ minWidth: "0", flex: "1 1 240px" }}><strong>{title}</strong><span style={{ display: "block", fontSize: "13px", color: "#4F5973" }}>{HINTS[i]}</span></span>
                      <span className="seg3" role="group" data-n={NA_OK.has(i) ? "4" : "3"} aria-label={`Kết quả ${title}`}>
                        <button type="button" className="ok" aria-pressed={marks[i] === "pass"} disabled={!canInspect} onClick={() => setMark(i, "pass")}>Đạt</button>
                        <button type="button" className="def" aria-label="Có lỗi (ghi lên tem)" aria-pressed={marks[i] === "defect"} disabled={!canInspect} onClick={() => setMark(i, "defect")}>Có lỗi</button>
                        <button type="button" className="fail" aria-label="Không đạt (từ chối)" aria-pressed={marks[i] === "fail"} disabled={!canInspect} onClick={() => setMark(i, "fail")}>Không đạt</button>
                        {NA_OK.has(i) && <button type="button" className="na" aria-pressed={marks[i] === "na"} disabled={!canInspect} onClick={() => setMark(i, "na")}>Không áp dụng</button>}
                      </span>
                      {marks[i] === "defect" && <div style={{ flex: "1 1 100%" }}><label className="label" htmlFor={`qc-def-${i + 1}`} style={{ fontSize: "13px" }}>Mô tả lỗi (in lên tem, hiện trên trang tin)</label><input id={`qc-def-${i + 1}`} className="field" value={notes[i]} onChange={(e) => setNote(i, e.target.value)} placeholder="Ví dụ: Xước 5 cm góc mặt bàn" /></div>}
                      {marks[i] === "fail" && <p style={{ flex: "1 1 100%", margin: "0", fontSize: "14px", fontWeight: "700", color: "#B91C2E" }}>Món sẽ bị từ chối đăng, không thu phí.</p>}
                    </li>
                  );
                })}
              </ol>
              <details className="fold" style={{ marginTop: "6px" }}>
                <summary>{CHEVRON}Quy tắc chấm hạng tự động</summary>
                <div style={{ background: "#E9EEF5", borderRadius: "16px", padding: "14px", fontSize: "14px", display: "flex", flexDirection: "column", gap: "10px" }}>
                  <ol className="ladder" aria-label="Thang hạng, hạng hiện tại được tô">
                    {LADDER.map(([key, rule]) => (
                      <li key={key} className={key === "X" ? "lad-x" : undefined} data-on={grade === key}>
                        {key === "X" ? <span className="stamp stamp-x">Từ chối</span> : <GradeStamp grade={key} />}
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ol>
                  <p style={{ margin: "0", color: "#2D354C" }}>Hạng chỉ hiện khi đã chấm đủ 10 tiêu chí. ReFit chỉ kiểm định, làm sạch và chụp ảnh tại nhà người bán, không sửa. Không nhận món có lỗi kết cấu gãy, nứt nặng hoặc mối mọt đang ăn.</p>
                </div>
              </details>
            </section>

            <section aria-labelledby="ph-h">
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", alignItems: "center", justifyContent: "space-between", marginBottom: "4px" }}>
                <h2 id="ph-h" className="qc-step-h"><span className={`step${photosOk && draft.cleaned && defPhotoOk ? " done" : ""}`}>2</span>Làm sạch và chụp ảnh</h2>
                <span className="num" style={{ fontSize: "14px", fontWeight: "700", color: "#4F5973" }}>{photoCount} ảnh · tối thiểu 3</span>
              </div>
              <p style={{ margin: "0 0 12px", fontSize: "14px", color: "#4F5973" }}>Chụp đủ ánh sáng sau khi làm sạch. Ảnh cận lỗi bắt buộc khi có tiêu chí Có lỗi.</p>
              <label className={`check${draft.cleaned ? " on" : ""}`} style={{ background: draft.cleaned ? undefined : "#FFFFFF", marginBottom: "12px" }}>
                <input type="checkbox" checked={draft.cleaned} disabled={!canInspect} onChange={(e) => setDraft({ cleaned: e.target.checked })} />
                <span><strong>Đã làm sạch món đồ tại nhà người bán</strong><span style={{ display: "block", fontSize: "13px", color: "#4F5973" }}>Lau bụi, vệ sinh bề mặt, không can thiệp kết cấu.</span></span>
              </label>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
              <div className="slots" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "10px" }}>
                {SLOTS.map(([label, hint], i) => {
                  const id = photos[i];
                  const need = i < 2 || (i === 2 && defIdx.length > 0);
                  const tag = id ? "Đã tải" : need ? "Bắt buộc" : hint;
                  return (
                    <div key={label} style={{ minWidth: "0" }}>
                      {id ? (
                        <div className="slot-full"><img src={imageUrl(id)} alt={`Ảnh ${label} đã tải`} /><button type="button" className="slot-x" aria-label={`Xóa ảnh ${label}`} onClick={() => updateDraft((d) => ({ photos: d.photos.map((p, j) => (j === i ? null : p)) }))}>{CROSS}</button></div>
                      ) : (
                        <div className={`slot${need ? " need" : ""}`}>{CAMERA}<button type="button" className="btn btn-ghost btn-sm" aria-label={`Tải ảnh ${label} lên`} disabled={!canInspect || uploading !== null} onClick={() => pickPhoto(i)}>{uploading === i ? "Đang tải…" : "Tải ảnh lên"}</button></div>
                      )}
                      <p style={{ margin: "6px 0 0", fontSize: "13px", lineHeight: "1.35" }}><strong>{label}</strong> <span style={{ color: id ? "#006B46" : need ? "#0A6A90" : "#4F5973" }}>{tag}</span></p>
                    </div>
                  );
                })}
              </div>
            </section>

            <section aria-labelledby="ms-h">
              <h2 id="ms-h" className="qc-step-h" style={{ marginBottom: "4px" }}><span className={`step${sizeOk ? " done" : ""}`}>3</span>Đo lại kích thước và cân nặng</h2>
              <p style={{ margin: "0 0 12px", fontSize: "14px", color: "#4F5973" }}>Sửa nếu thực tế khác số người bán nhập. Số đo này dùng để tính phí giao và in lên tem kiểm định.</p>
              <div className="card" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: "12px" }}>
                <div className="qc-measure">
                  {sizeTyped && MEASURES.map(([key, label]) => (
                    <div key={key} style={{ minWidth: "0" }}>
                      <label className="label" htmlFor={`qc-${key}`} style={{ fontSize: "13px" }}>{label}</label>
                      <input id={`qc-${key}`} className="field num" inputMode={key === "weight_kg" ? "decimal" : "numeric"} value={sizeTyped[key]} disabled={!canInspect} aria-invalid={tried && !sizeOk ? true : undefined} onChange={(e) => updateDraft((d) => ({ size: { ...(d.size ?? sizeText(item)), [key]: e.target.value } }))} />
                      <span style={{ display: "block", marginTop: "2px", fontSize: "12px", color: "#4F5973" }}>Người bán nhập: <span className="num">{String(item[key]).replace(".", ",")}</span></span>
                    </div>
                  ))}
                </div>
                <p role="status" className={bulky ? "qc-bulky on" : "qc-bulky"}>{!sizeOk ? "Nhập đủ số đo hợp lệ để xác định hàng cồng kềnh." : bulky ? "Hàng cồng kềnh (trên 20 kg hoặc cạnh trên 60 cm): chuyến Be chở món này cộng thêm 15.000 ₫." : "Không phải hàng cồng kềnh: giao bằng xe máy Be, không phụ phí."}</p>
              </div>
            </section>

            <section aria-labelledby="pr-h">
              <h2 id="pr-h" className="qc-step-h" style={{ marginBottom: "12px" }}><span className="step done">4</span>Giá gốc người bán</h2>
              <div className="card" style={{ padding: "18px 20px", display: "flex", flexWrap: "wrap", gap: "12px 24px", alignItems: "center" }}>
                <div style={{ flex: "0 1 280px", minWidth: "0" }}><span className="label">Giá người bán đặt khi đặt lịch</span><span className="num" style={{ fontSize: "22px", fontWeight: "800" }}>{vnd(item.seller_price)}</span></div>
                <p style={{ flex: "1 1 260px", margin: "0", fontSize: "13px", color: "#4F5973" }}>Người bán vẫn có thể chỉnh giá trên Kênh người bán trước khi đồng ý đăng bán. Hoa hồng ReFit 15% khi giá đến 200.000 ₫, 20% khi trên 200.000 ₫, không có mức tối thiểu; giá đăng cộng 5% phí duy trì sàn do người mua trả. Làm tròn 1.000 ₫.</p>
              </div>
            </section>
          </div>

          <aside className="qc-aside card" aria-labelledby="rs-h" style={{ flex: "1 1 340px", minWidth: "0", padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
            <h2 id="rs-h" style={{ margin: "0", fontSize: "14px", fontWeight: "800", color: "#4F5973" }}>Kết quả gửi người bán</h2>
            <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
              <span className={`stamp stamp-lg ${gradeClass}`}>{grade ?? "?"}</span>
              <span style={{ lineHeight: "1.35" }}><strong style={{ display: "block", fontSize: "17px" }}>{grade ? GRADE_TITLE[grade] : allNa ? "Mọi tiêu chí đều Không áp dụng" : `Còn ${left} tiêu chí chưa chấm`}</strong><span style={{ fontSize: "13px", color: "#4F5973" }}>Hạng hệ thống tính</span></span>
            </div>
            <div>
              <h3 style={{ margin: "0 0 4px", fontSize: "14px", fontWeight: "800" }}>Lỗi đã ghi nhận</h3>
              {defIdx.length ? (
                <ul className="defs">
                  {defIdx.map((i) => (
                    <li key={i}>
                      <span style={{ minWidth: "0", overflowWrap: "anywhere" }}><span style={{ display: "block", fontSize: "12px", color: "#4F5973" }}>{i + 1}. {criteria[i]}</span><span style={{ color: notes[i]!.trim() ? "#2D354C" : "#B91C2E" }}>{notes[i]!.trim() || "Chưa mô tả lỗi"}</span></span>
                      <a href={`#qc-def-${i + 1}`} aria-label={`Sửa lỗi ở tiêu chí ${i + 1}. ${criteria[i]}`} onClick={focusNote(i)}>Sửa</a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ margin: "0", fontSize: "14px", fontWeight: "500", color: "#006B46" }}>Không có lỗi nào được ghi nhận</p>
              )}
              {canInspect && !fails && addOpts.length > 0 && (
                <details className="fold" style={{ marginTop: "4px" }}>
                  <summary>{CHEVRON}Thêm lỗi</summary>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px", paddingBottom: "4px" }}>
                    <div><label className="label" htmlFor="qc-add-crit" style={{ fontSize: "13px" }}>Thuộc tiêu chí</label><select id="qc-add-crit" className="field" value={addCrit} onChange={(e) => setAdd({ ...add, crit: e.target.value })}>{addOpts.map((o) => <option key={o.i} value={o.i}>{o.i + 1}. {o.name}</option>)}</select></div>
                    <div><label className="label" htmlFor="qc-add-text" style={{ fontSize: "13px" }}>Mô tả lỗi (in lên tem)</label><input id="qc-add-text" className="field" value={add.text} onChange={(e) => setAdd({ ...add, text: e.target.value, tried: false })} placeholder="Ví dụ: Ố nhẹ mặt kệ dưới" /></div>
                    {add.tried && !add.text.trim() && <p className="err" role="alert" style={{ margin: "0" }}>Nhập mô tả lỗi trước khi thêm.</p>}
                    <button type="button" className="btn btn-ghost btn-sm" onClick={addDefect} style={{ alignSelf: "flex-start", minHeight: "44px" }}>Thêm vào Lỗi đã ghi nhận</button>
                    <p style={{ margin: "0", fontSize: "12px", color: "#4F5973" }}>Tiêu chí đó chuyển sang Có lỗi và hạng được tính lại.</p>
                  </div>
                </details>
              )}
            </div>
            {!fails && (
              <>
                <dl style={{ margin: "0" }}>
                  <div className="calc-row"><span className="calc-op" aria-hidden="true">·</span><dt>Giá gốc người bán</dt><dd className="num">{vnd(item.seller_price)}</dd></div>
                  <div className="calc-row"><span className="calc-op" aria-hidden="true">+</span><dt>Phí sàn 5%</dt><dd className="num">{vnd(item.platform_fee)}</dd></div>
                  <div className="calc-row"><span className="calc-op" aria-hidden="true">=</span><dt>Giá đăng</dt><dd className="num" style={{ color: "#1E3AC8", fontSize: "22px" }}>{vnd(item.listed_price)}</dd></div>
                  <div className="calc-row"><span className="calc-op" aria-hidden="true">−</span><dt>Hoa hồng ({item.commission_pct}%)</dt><dd className="num">{vnd(item.commission)}</dd></div>
                  <div className="calc-row"><span className="calc-op" aria-hidden="true">·</span><dt>Người bán nhận</dt><dd className="num">{vnd(item.seller_gets)}</dd></div>
                  <div className="calc-row"><span className="calc-op" aria-hidden="true">·</span><dt>ReFit thu</dt><dd className="num">{vnd(item.commission)}</dd></div>
                </dl>
                <p style={{ margin: "-6px 0 0", padding: "10px 12px", borderRadius: "10px", background: "#E3F9EF", color: "#005236", fontSize: "13px" }}>Nếu bán từ ngày 15, hoa hồng ReFit giảm 30% và người bán nhận thêm phần chênh lệch, theo cam kết bán trong 14 ngày. Giá đăng không đổi.</p>
                <ul className="ready" aria-label="Điều kiện gửi kết quả" style={{ listStyle: "none", margin: "0", padding: "12px 0 0", borderTop: "1px solid #E9EEF5" }}>
                  {ready.map((r) => (
                    <li key={r.text}><span style={{ color: r.ok ? "#006B46" : "#65708A", display: "inline-flex" }}>{r.ok ? CHECK : CIRCLE}</span><span style={{ color: r.ok ? "#0E1635" : "#4F5973" }}>{r.text}</span><span className="sr">{r.ok ? "(đã xong)" : "(chưa xong)"}</span></li>
                  ))}
                </ul>
              </>
            )}
            {fails > 0 && <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Có tiêu chí Không đạt: món không lên sàn và không thu phí. Chọn lý do để báo người bán.</p>}
            {tried && errors.length > 0 && !fails && <div role="alert" style={{ background: "#FEF1F3", borderRadius: "10px", padding: "10px 12px" }}>{errors.map((t) => <p key={t} className="err" style={{ margin: "2px 0" }}>{t}</p>)}</div>}

            {!refuse && (canInspect || canRefuse) && (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {!fails && canInspect && <button type="button" className="btn btn-ink btn-lg" onClick={onSend} disabled={send.isPending} style={{ width: "100%" }}>{send.isPending ? "Đang gửi…" : "Gửi kết quả và phí cho người bán"}</button>}
                {canRefuse && <button type="button" className={`btn ${fails ? "btn-lg a-danger-on" : "a-quiet"}`} onClick={openRefuse} style={{ width: "100%" }}>Từ chối đăng</button>}
                {!fails && canInspect && (
                  <>
                    <button type="button" className="btn a-quiet" aria-disabled={!canPrint} aria-describedby="qc-print-h" onClick={() => canPrint && !print.isPending && print.mutate(item.code)} style={{ width: "100%" }}>{PRINTER}In tem QR</button>
                    <p id="qc-print-h" style={{ margin: "0", fontSize: "13px", color: "#4F5973", textAlign: "center" }}>{!canPrint ? "In tem QR khi đã chấm đủ 10 tiêu chí." : `${item.tem_code ? `Tem in sẵn mã ${item.tem_code}.` : "Mã RF được cấp khi in tem."} Người bán vẫn cần đồng ý phí.`}</p>
                  </>
                )}
              </div>
            )}

            {refuse && (
              <fieldset className="qc-refuse">
                <legend>Lý do từ chối đăng (không thu phí)</legend>
                {REASONS.map((reason) => (
                  <label key={reason} className={`check${refuse.reason === reason ? " on" : ""}`} style={{ padding: "10px 12px", fontSize: "14px" }}>
                    <input type="radio" name="qc-refuse" checked={refuse.reason === reason} onChange={() => setRefuse({ ...refuse, reason, armed: false })} /><span>{reason}</span>
                  </label>
                ))}
                <label className="label" htmlFor="qc-refuse-note" style={{ marginTop: "4px" }}>Ghi chú cụ thể gửi người bán</label>
                <textarea id="qc-refuse-note" className="field" value={refuse.note} onChange={(e) => setRefuse({ ...refuse, note: e.target.value, armed: false })} placeholder="Ví dụ: Gãy chân đế, không an toàn" style={{ minHeight: "80px" }} />
                {refuse.tried && (!refuse.reason || !refuse.note.trim()) && <p className="err" role="alert" style={{ margin: "0" }}>Chọn lý do và nhập ghi chú khi từ chối đăng.</p>}
                <button type="button" className={`btn ${refuse.armed ? "a-danger-on" : "a-danger"}`} onClick={confirmRefuse} disabled={refuseMut.isPending} style={{ width: "100%" }}>{refuse.armed ? "Bấm lần nữa để từ chối và báo người bán" : "Xác nhận từ chối và báo người bán"}</button>
                <button type="button" className="btn btn-text" onClick={() => setRefuse(null)} style={{ alignSelf: "center" }}>Quay lại</button>
              </fieldset>
            )}
          </aside>

          <div className="qc-bar" role="region" aria-label="Thanh gửi kết quả">
            <span className={`stamp ${gradeClass}`}>{grade ?? "?"}</span>
            <span style={{ flex: "1 1 auto", minWidth: "0", fontSize: "13px", lineHeight: "1.3" }}>
              <strong style={{ display: "block", fontSize: "14px" }}>{fails ? "Không đạt · Từ chối đăng" : grade ? `Hạng ${grade} · ${readyLeft ? `còn ${readyLeft} điều kiện` : "sẵn sàng gửi"}` : `Đã chấm ${10 - left}/10 tiêu chí`}</strong>
              <span style={{ color: "#4F5973" }}>{fails ? "Không thu phí. Chọn lý do để báo người bán." : readyLeft ? `Còn ${readyLeft} điều kiện trước khi gửi` : `Giá đăng ${vnd(item.listed_price)}`}</span>
            </span>
            {!fails && canInspect && (readyLeft === 0
              ? <button type="button" className="btn btn-ink" onClick={onSend} disabled={send.isPending} style={{ flex: "none" }}>Gửi kết quả</button>
              : <a className="btn btn-ink" href="#rs-h" onClick={(e) => { toReasons(e); setTried(true); }} style={{ flex: "none" }}>Xem điều kiện</a>)}
            {fails > 0 && canRefuse && <a className="btn a-danger-on" href="#rs-h" onClick={(e) => { toReasons(e); openRefuse(); }} style={{ flex: "none" }}>Từ chối đăng</a>}
          </div>
        </div>
      )}

      {cur && item && visit && cur.state === "sent" && item.grade && (
        <section className="rise" aria-labelledby="sent-h" style={{ marginTop: "24px", display: "flex", flexDirection: "column", gap: "20px" }}>
          <div role="status" style={{ display: "flex", gap: "12px", alignItems: "flex-start", background: "#E3F9EF", color: "#005236", borderRadius: "16px", padding: "16px 20px" }}>
            {BIG_CHECK}
            <div><h2 id="sent-h" ref={focusRef} tabIndex={-1} style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}>{item.title} đã gửi kết quả</h2><p style={{ margin: "2px 0 0", fontSize: "15px" }}>Đã gửi kết quả kiểm định và hoa hồng ReFit sang Kênh người bán. Tin sẽ mở bán ngay khi người bán bấm Đồng ý và đăng bán.</p></div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "flex-start" }}>
            <div style={{ flex: "1 1 380px", maxWidth: "460px", minWidth: "0" }}>
              <TemCard code={item.code} name={item.title} grade={item.grade} listedPrice={item.listed_price} district={visit.district_name} inspectedOn={item.inspected_on ?? visit.date} inspector={visit.inspector_name ?? "ReFit"} defects={item.defects} status={{ label: "Chờ người bán đồng ý phí", tone: "st-prep" }} caption="Pre-loved ReFit · Tem kiểm định QR" returnLine="Quét QR để xem ảnh thật và gửi yêu cầu Đổi trả 7 ngày với lỗi ẩn sau khi nhận hàng." />
            </div>
            <div style={{ flex: "1 1 320px", minWidth: "0", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div className="pic" style={{ aspectRatio: "4 / 3", borderRadius: "16px", maxWidth: "520px" }}>{(item.refit_photo_ids[0] ?? sellerPhoto) && <img alt={`${item.title} ${item.code}, ảnh ReFit chụp tại nhà người bán`} src={imageUrl(item.refit_photo_ids[0] ?? sellerPhoto)} />}</div>
              <ul aria-label="Ảnh ReFit gửi kèm kết quả" style={{ listStyle: "none", margin: "0", padding: "0", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "8px", maxWidth: "520px" }}>
                {SLOTS.filter(([, , slot]) => photoIn(item, slot)).map(([label, , slot]) => (
                  <li key={slot} style={{ minWidth: "0" }}>
                    <div className="pic" style={{ aspectRatio: "1 / 1", borderRadius: "10px" }}><img alt={`Ảnh ReFit: ${label} · ${item.code}`} src={imageUrl(photoIn(item, slot))} /></div>
                    <span style={{ display: "block", marginTop: "4px", fontSize: "12px", lineHeight: "1.3", color: "#2D354C" }}>{label}</span>
                  </li>
                ))}
              </ul>
              <dl style={{ margin: "0", display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "10px 16px", fontSize: "14px", maxWidth: "520px" }}>
                <div><dt style={{ color: "#4F5973" }}>Người bán nhận</dt><dd className="num" style={{ margin: "0", fontWeight: "800", fontSize: "18px" }}>{vnd(item.seller_gets)}</dd></div>
                <div><dt style={{ color: "#4F5973" }}>Hoa hồng ReFit ({item.commission_pct}%)</dt><dd className="num" style={{ margin: "0", fontWeight: "800", fontSize: "18px" }}>{vnd(item.commission)}</dd></div>
                <div><dt style={{ color: "#4F5973" }}>Giá đăng</dt><dd className="num" style={{ margin: "0", fontWeight: "800", fontSize: "18px" }}>{vnd(item.listed_price)}</dd></div>
                <div><dt style={{ color: "#4F5973" }}>Kích thước, cân nặng</dt><dd style={{ margin: "0", fontWeight: "700" }}>{item.size_material}{item.bulky ? " · cồng kềnh" : ""}</dd></div>
              </dl>
              <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Dán tem ở mặt sau hoặc gầm món đồ sau khi hoàn tất làm sạch.</p>
              <div className="m-stack" style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                <button type="button" className="btn btn-ink" onClick={() => toast(`Đã gửi lệnh in Tem kiểm định QR ${item.code}.`)}>{PRINTER}In tem QR</button>
                {nextTodo && <button type="button" className="btn btn-ghost" onClick={() => { moved.current = true; go(nextTodo.item.code); }}>Chuyển sang món tiếp theo</button>}
              </div>
              <Link className="btn btn-text" to={`/tem/${item.code}`} style={{ alignSelf: "flex-start" }}>Mở trang Tem kiểm định QR</Link>
            </div>
          </div>
        </section>
      )}

      {cur && item && cur.state === "refused" && (
        <section className="rise" aria-labelledby="ref-h" style={{ marginTop: "24px", display: "flex", flexDirection: "column", gap: "20px" }}>
          <div role="status" style={{ display: "flex", gap: "12px", alignItems: "flex-start", background: "#FEF1F3", color: "#8A1522", borderRadius: "16px", padding: "16px 20px" }}>
            {BIG_CROSS}
            <div><h2 id="ref-h" ref={focusRef} tabIndex={-1} style={{ margin: "0", fontSize: "18px", fontWeight: "800" }}>{item.title} không đạt</h2><p style={{ margin: "2px 0 0", fontSize: "15px" }}>Đã lưu kết quả Không đạt và thông báo cho người bán (không thu phí).</p></div>
          </div>
          <div className="card" style={{ padding: "20px", display: "flex", flexWrap: "wrap", gap: "20px", alignItems: "flex-start" }}>
            <div className="pic" style={{ aspectRatio: "4 / 3", flex: "0 1 320px", borderRadius: "12px" }}>{(item.refit_photo_ids[0] ?? sellerPhoto) && <img alt={`${item.title} ${item.code}, ảnh kiểm định`} src={imageUrl(item.refit_photo_ids[0] ?? sellerPhoto)} />}</div>
            <dl style={{ flex: "1 1 280px", minWidth: "0", margin: "0", display: "flex", flexDirection: "column", gap: "12px", fontSize: "15px" }}>
              <div><dt style={{ fontSize: "13px", color: "#4F5973" }}>Lý do từ chối đăng</dt><dd style={{ margin: "0", fontWeight: "700" }}>{refusedReason || "Không ghi lý do"}</dd></div>
              {refusedNote && <div><dt style={{ fontSize: "13px", color: "#4F5973" }}>Ghi chú gửi người bán</dt><dd style={{ margin: "0" }}>{refusedNote}</dd></div>}
              <div><dt style={{ fontSize: "13px", color: "#4F5973" }}>Hoa hồng ReFit</dt><dd style={{ margin: "0", fontWeight: "700" }}>Không thu phí</dd></div>
              {item.inspected_on && <div><dt style={{ fontSize: "13px", color: "#4F5973" }}>Ngày kiểm định</dt><dd className="num" style={{ margin: "0" }}>{date(item.inspected_on)}</dd></div>}
              {nextTodo && <div><button type="button" className="btn btn-ink" onClick={() => { moved.current = true; go(nextTodo.item.code); }}>Chuyển sang món tiếp theo</button></div>}
            </dl>
          </div>
        </section>
      )}

      {board && !cur && (
        <section className="card rise" aria-labelledby="em-h" style={{ marginTop: "24px", padding: "48px 24px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
          <h2 id="em-h" ref={focusRef} tabIndex={-1} style={{ margin: "0", fontSize: "22px", fontWeight: "800" }}>Không còn món nào trong hàng đợi</h2>
          <p style={{ margin: "0", maxWidth: "460px", color: "#4F5973" }}>Khi Vận hành xác nhận lịch hẹn mới, các món sẽ xuất hiện tại đây.</p>
          {canDispatch && <Link className="btn btn-ghost" to="/admin" style={{ marginTop: "8px" }}>Về Bảng điều phối</Link>}
        </section>
      )}
    </AdminShell>
  );
}
