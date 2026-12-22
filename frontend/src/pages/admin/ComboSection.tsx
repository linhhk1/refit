// "Combo đang mở bán": the combos with their items and swap suggestions, the ones taken off sale included,
// and the builder that makes a ReFit combo from live single listings or changes one. The combo rule is previewed by comboRule.ts and
// checked again by the backend on save.
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type Ref } from "react";
import { api, imageUrl } from "../../api/client";
import { GradeStamp } from "../../components/GradeStamp";
import { StatusPill } from "../../components/StatusPill";
import { useToast } from "../../components/Toast";
import { vnd } from "../../lib/format";
import { comboCheck, type ComboGroup } from "./comboRule";
import { altOf, GROUP_NAME, photoOf } from "./ListingsTab";
import { adminKey, useCan, useFail, useParam, useRefreshAdmin, type S } from "./shared";
import { I, Pic } from "./ui";

type Listing = S["AdminListing"];
type Combo = S["AdminCombo"];
const GROUPS: readonly ComboGroup[] = ["hoc_tap", "sua_soan"];

/** "Bàn học/bàn làm việc" → "bàn học", for the one-line swap suggestion. */
const shortType = (typeName: string) => (typeName.split("/")[0] ?? typeName).toLowerCase();

export default function ComboSection({ listings }: { listings: readonly Listing[] }) {
  const toast = useToast();
  const fail = useFail();
  const refresh = useRefreshAdmin();
  const canEdit = useCan("listings");
  const [ghep, setGhep] = useParam("ghep", "");
  const formRef = useRef<HTMLFormElement>(null);
  const [ask, setAsk] = useState("");

  const cards = useQuery({ queryKey: adminKey("combos"), queryFn: () => api.get<Combo[]>("/admin/combos") });
  // ?ghep=1 opens an empty builder, ?ghep=C-HT01 that combo.
  const editing = cards.data?.find((c) => c.code === ghep && c.source !== "seller_set");
  const builder = ghep === "1" || !!editing;

  useEffect(() => {
    if (builder) requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  }, [builder, ghep]);

  const remove = useMutation({
    mutationFn: (code: string) => api.delete<void>(`/admin/combos/${code}`),
    onSuccess: (_, code) => {
      setAsk("");
      toast(`Đã tạm gỡ ${code} khỏi trang Combo.`);
      refresh();
    },
    onError: fail,
  });
  const reopen = useMutation({
    mutationFn: (code: string) => api.post<Combo>(`/admin/combos/${code}/reopen`),
    onSuccess: (_, code) => {
      toast(`Đã mở bán lại ${code}.`);
      refresh();
    },
    onError: fail,
  });

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 24px", alignItems: "flex-end", justifyContent: "space-between", marginTop: "12px" }}>
        <div><h2 id="cb-h" className="sec-h">Combo đang mở bán</h2><p className="sec-p">Giá combo bằng tổng giá niêm yết của các món bên trong. Mọi combo đều được Miễn phí giao.</p></div>
        {canEdit && !builder && <button type="button" className="btn btn-text" onClick={() => setGhep("1")}>{I.plus}Ghép combo mới</button>}
      </div>

      {canEdit && builder && <Builder key={ghep} ref={formRef} listings={listings} combo={editing} onClose={() => setGhep("")} />}

      {cards.isError && <p role="alert" style={{ margin: "0" }}>Không tải được danh sách combo. <button type="button" className="btn btn-text btn-sm" onClick={() => cards.refetch()}>Thử lại</button></p>}
      <div className="combos" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "16px" }} role="list" aria-labelledby="cb-h">
        {(cards.data ?? []).map((c) => {
          const slots = c.slots;
          const setOnly = c.source === "seller_set";
          const swaps = slots.flatMap((s) => (s.swaps[0] ? [`${shortType(s.swaps[0].type_name)} ${s.swaps[0].code}`] : []));
          const asking = ask === c.code;
          return (
            <article key={c.code} role="listitem" className="card" style={{ overflow: "hidden", display: "flex", flexDirection: "column" }}>
              <div style={{ position: "relative" }}>
                {c.image_id ? (
                  <Pic src={imageUrl(c.image_id)} alt={`Combo ${c.name} ${c.code}, các món đặt cạnh nhau`} style={{ aspectRatio: "16 / 9" }} />
                ) : (
                  <div className="mosaic">{slots.slice(0, 4).map((s) => <Pic key={s.listing.code} src={imageUrl(s.listing.image_id)} alt={altOf(s.listing)} />)}</div>
                )}
                <StatusPill tone={setOnly ? "st-prep" : "st-wait"} style={{ position: "absolute", top: "10px", left: "10px" }}>{setOnly ? `Nguyên bộ từ 1 người bán · ${c.districts[0] ?? ""}` : `ReFit ghép · ${c.seller_count} người bán`}</StatusPill>
                {(!c.active || !c.buyable) && <span className="a-tag a-grey" style={{ position: "absolute", top: "10px", right: "10px", background: "#FFFFFF" }}>{c.active ? "Đang ẩn · thiếu món" : "Đã tạm gỡ"}</span>}
              </div>
              <div style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "12px", flex: "1" }}>
                <div>
                  <span className="num" style={{ fontSize: "12px", fontWeight: "700", color: "#4F5973" }}>{c.code}</span>
                  <h3 style={{ margin: "0", fontSize: "18px", lineHeight: "1.25", fontWeight: "800" }}>{c.name}</h3>
                  {c.whole_set_only && <span className="a-tag a-ink" style={{ marginTop: "6px" }}>Chỉ bán cả bộ</span>}
                </div>
                <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "8px" }}>
                  {slots.map((s) => (
                    <li key={s.listing.code} style={{ display: "flex", gap: "10px", alignItems: "center", fontSize: "13px" }}>
                      <Pic src={imageUrl(s.listing.image_id)} alt={altOf(s.listing)} style={{ width: "44px", height: "34px", borderRadius: "6px", flex: "none" }} />
                      <span style={{ flex: "1", minWidth: "0" }}><strong style={{ display: "block", lineHeight: "1.3" }}>{s.listing.title}</strong><span className="num" style={{ color: "#4F5973" }}>{s.listing.code}</span>{s.state === "sold" && <span style={{ color: "#B91C2E", fontWeight: "700" }}> · Đã bán · chọn món thay</span>}</span>
                      {s.listing.grade && <GradeStamp grade={s.listing.grade} small />}
                      <span className="num" style={{ fontWeight: "700", whiteSpace: "nowrap", minWidth: "76px", textAlign: "right" }}>{vnd(s.listing.listed_price)}</span>
                    </li>
                  ))}
                </ul>
                {swaps.length > 0 && <p style={{ margin: "0", fontSize: "13px", color: "#2D354C", background: "#F2F4F3", borderRadius: "10px", padding: "8px 10px" }}><strong>Món đổi gợi ý:</strong> {swaps.join(", ")}</p>}
                <div style={{ marginTop: "auto", display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "8px", borderTop: "1.5px solid #E9EEF5", paddingTop: "12px" }}>
                  <div><span style={{ fontSize: "12px", color: "#4F5973", display: "block" }}>{c.item_count} món · tổng giá niêm yết</span><span className="num" style={{ fontSize: "24px", fontWeight: "800", color: "#1E3AC8", whiteSpace: "nowrap" }}>{vnd(c.price)}</span></div>
                  <StatusPill tone="st-done">Miễn phí giao</StatusPill>
                </div>
                {canEdit && !setOnly && (
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setGhep(c.code)}>Chỉnh món trong combo</button>
                    {c.active
                      ? <button type="button" className="btn btn-sm a-del" disabled={remove.isPending} onClick={() => (asking ? remove.mutate(c.code) : setAsk(c.code))}>{asking ? "Bấm lần nữa để gỡ" : "Tạm gỡ combo"}</button>
                      : <button type="button" className="btn btn-ghost btn-sm" disabled={reopen.isPending} onClick={() => reopen.mutate(c.code)}>Mở bán lại</button>}
                    {asking && <button type="button" className="btn btn-text btn-sm" onClick={() => setAsk("")}>Giữ lại</button>}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {cards.data && cards.data.length === 0 && <p style={{ margin: "0", color: "#4F5973" }}>Chưa có combo nào đang mở bán.</p>}
    </>
  );
}

function Builder({ ref, listings, combo, onClose }: { ref: Ref<HTMLFormElement>; listings: readonly Listing[]; combo: Combo | undefined; onClose: () => void }) {
  const toast = useToast();
  const fail = useFail();
  const refresh = useRefreshAdmin();
  const [name, setName] = useState(combo?.name ?? "");
  const [group, setGroup] = useState<ComboGroup>(GROUPS.find((g) => g === combo?.group) ?? "hoc_tap");
  const [picks, setPicks] = useState<string[]>(combo?.slots.map((s) => s.listing.code) ?? []);
  const [tried, setTried] = useState(false);

  const cands = listings.filter((l) => l.status === "live" && l.group === group && !l.whole_set_only && !l.locked);
  const picked = picks.flatMap((code) => cands.filter((l) => l.code === code));
  const check = comboCheck(group, picked.map((l) => l.item_type));
  const errors = [...(name.trim() ? [] : ["Nhập tên combo trước khi lưu."]), ...check.errors];
  const total = picked.reduce((sum, l) => sum + l.listed_price, 0);

  const save = useMutation({
    mutationFn: (body: S["ComboPatch"]) => (combo ? api.patch<Combo>(`/admin/combos/${combo.code}`, body) : api.post<S["ComboDetail"]>("/admin/combos", { ...body, group } satisfies S["ComboIn"])),
    onSuccess: (saved) => {
      toast(combo ? `Đã lưu món mới cho ${saved.code}.` : `Đã tạo combo mới ${saved.code} và hiển thị trên trang Combo.`);
      refresh();
      onClose();
    },
    onError: fail,
  });

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    setTried(true);
    if (errors.length === 0) save.mutate({ name: name.trim(), listing_codes: picked.map((l) => l.code) });
  };

  return (
    <form ref={ref} className="card card-pad rise" onSubmit={submit} noValidate aria-labelledby="bd-h" style={{ padding: "22px", border: "2px solid #1E3AC8", display: "flex", flexDirection: "column", gap: "18px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", alignItems: "flex-start" }}>
        <div><h3 id="bd-h" style={{ margin: "0", fontSize: "20px", fontWeight: "800" }}>{combo ? `Chỉnh món trong combo ${combo.code}` : "Ghép combo mới (ReFit ghép)"}</h3><p style={{ margin: "4px 0 0", fontSize: "14px", color: "#4F5973", maxWidth: "720px" }}>Quy tắc ghép: đủ món chính của nhóm và tối thiểu 3 món. Không ghép tin thuộc bộ Chỉ bán cả bộ.</p></div>
        <button type="button" className="icon-btn" aria-label="Đóng ghép combo" onClick={onClose} style={{ borderColor: "transparent", flex: "none" }}>{I.close}</button>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "24px" }}>
        <div style={{ flex: "999 1 520px", minWidth: "0", display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "flex-end" }}>
            <div style={{ flex: "1 1 280px" }}><label className="label" htmlFor="cb-name">Tên combo hiển thị</label><input id="cb-name" className="field" value={name} onChange={(ev) => setName(ev.target.value)} placeholder="Ví dụ: Góc học tập chân sắt gọn nhẹ" aria-invalid={tried && !name.trim()} /></div>
            <div><span className="label">Nhóm combo</span><div className="seg" role="group" aria-label="Nhóm combo" style={{ background: "#E9EEF5" }}>
              {GROUPS.map((g) => <button key={g} type="button" className="seg-btn" aria-pressed={group === g} disabled={!!combo} onClick={() => { setGroup(g); setPicks([]); }}>{GROUP_NAME[g]}</button>)}
            </div></div>
          </div>
          <div>
            <span className="label">Chọn Món lẻ đang bán để ghép</span>
            <p className="hint" style={{ margin: "-2px 0 10px" }}>Chỉ hiển thị tin Đang bán phù hợp nhóm và không khóa Chỉ bán cả bộ.</p>
            <div className="picks" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "10px" }}>
              {cands.map((l) => {
                const on = picks.includes(l.code);
                return (
                  <label key={l.code} className="pick" data-on={on}>
                    <input type="checkbox" checked={on} onChange={() => setPicks((p) => (on ? p.filter((x) => x !== l.code) : [...p, l.code]))} aria-label={`Chọn ${l.title} ${l.code}`} />
                    <Pic src={photoOf(l)} alt={altOf(l)} style={{ aspectRatio: "4 / 3" }}>{l.grade && <GradeStamp grade={l.grade} small style={{ position: "absolute", top: "8px", left: "8px" }} />}</Pic>
                    <span style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: "2px" }}><strong style={{ fontSize: "13px", lineHeight: "1.3" }}>{l.title}</strong><span style={{ fontSize: "12px", color: "#4F5973" }}><span className="num">{l.code}</span> · {l.district_name}</span><span className="num" style={{ fontSize: "14px", fontWeight: "800" }}>{vnd(l.listed_price)}</span></span>
                  </label>
                );
              })}
            </div>
            {cands.length === 0 && <p className="hint">Chưa có tin Đang bán nào trong nhóm này.</p>}
          </div>
        </div>
        <aside className="panel" style={{ flex: "1 1 300px", minWidth: "0", padding: "18px", display: "flex", flexDirection: "column", gap: "14px", alignSelf: "flex-start" }}>
          {picked.length > 0 ? (
            <div className="mosaic" style={{ borderRadius: "12px", overflow: "hidden" }}>{picked.slice(0, 4).map((l) => <Pic key={l.code} src={photoOf(l)} alt={altOf(l)} />)}</div>
          ) : (
            <div style={{ aspectRatio: "16 / 9", borderRadius: "12px", border: "2px dashed #C3CEDF", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "6px", color: "#4F5973", fontSize: "13px", fontWeight: "700", textAlign: "center", padding: "12px" }}>{I.mosaic}Chọn món để xem trước combo</div>
          )}
          <ul className="rules" aria-label="Kiểm tra quy tắc ghép">
            {check.rules.map((r) => <li key={r.label} data-ok={r.ok}><span className="ok">{I.tick}</span>{r.label}<span className="sr">{r.ok ? ": đạt" : ": chưa đạt"}</span></li>)}
          </ul>
          <div style={{ borderTop: "1.5px solid #C3CEDF", paddingTop: "12px" }}>
            <span style={{ fontSize: "13px", fontWeight: "700", color: "#4F5973" }}>Tổng giá niêm yết dự kiến</span>
            <div className="num" style={{ fontSize: "26px", fontWeight: "800", color: "#1E3AC8" }}>{vnd(total)}</div>
            <StatusPill tone="st-done">Miễn phí giao</StatusPill>
            <span style={{ display: "block", fontSize: "12px", color: "#4F5973", marginTop: "6px" }}>Tự động áp dụng Miễn phí giao khi lên sàn.</span>
          </div>
          {tried && errors.length > 0 && <div role="alert" style={{ display: "flex", flexDirection: "column", gap: "2px" }}>{errors.map((e) => <span key={e} className="err" style={{ margin: "0" }}>{e}</span>)}</div>}
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button type="submit" className="btn btn-ink" style={{ flex: "1 1 auto" }} disabled={save.isPending}>{combo && !combo.active ? "Lưu món trong combo" : "Lưu và mở bán combo"}</button>
            <button type="button" className="btn a-quiet" onClick={onClose}>Hủy</button>
          </div>
        </aside>
      </div>
    </form>
  );
}
