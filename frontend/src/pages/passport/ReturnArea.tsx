import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { ApiError, api } from "../../api/client";
import type { components } from "../../api/schema";
import { addEvidence, EVIDENCE_ACCEPT, evidenceFull, evidenceText, isVideo, uploadEvidence } from "../../lib/evidence";
import { date, dayMonth, phone as formatPhone } from "../../lib/format";
import { EMAIL, HOTLINE, HOTLINE_TEL, HOURS } from "../../lib/site";
import { windowDays } from "./tem";

type Tem = components["schemas"]["TemOut"];
type ReturnWindow = components["schemas"]["ReturnWindow"];
type ReturnIssue = components["schemas"]["ReturnIssue"];
type ReturnOut = components["schemas"]["ReturnOut"];
type TemReturnIn = components["schemas"]["TemReturnIn"];

/** Where a delivered item's return stands, read from the tem. */
export type ReturnPhase = "active" | "existing" | "expired";

export function returnPhase(tem: Tem, w: ReturnWindow): ReturnPhase {
  if (tem.open_return_code) return "existing";
  return w.open ? "active" : "expired";
}

const svg = (d: ReactNode, sw = "2") => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;

/** The issue tiles the design offers, in its order. */
const ISSUES: readonly { key: ReturnIssue; label: string; icon: ReactNode }[] = [
  { key: "khung_nut", label: "Khung nứt, gãy", icon: svg(<><path d="M4 20V4h16v16"></path><path d="m10 4 2 5-3 3 3 4-1 4"></path></>) },
  { key: "moi_mot", label: "Mối mọt", icon: svg(<><ellipse cx="12" cy="13" rx="4" ry="6"></ellipse><path d="M12 7V4M8 10 4 8M16 10l4-2M8 14H4M16 14h4M8.5 17.5 6 20M15.5 17.5 18 20"></path></>) },
  { key: "oc_long", label: "Ốc long không siết được", icon: svg(<><path d="M8 3h8l-1 4H9z"></path><path d="M10 7v13l2 1 2-1V7"></path><path d="m10 11 4-1M10 14l4-1M10 17l4-1"></path></>) },
  { key: "chan_gap", label: "Chân gấp không khóa", icon: svg(<><path d="M3 8h18"></path><path d="m7 8 10 12M17 8 7 20"></path></>) },
  { key: "den_dien", label: "Đèn hoặc điện không hoạt động", icon: svg(<><path d="M9 18h6M10 21h4"></path><path d="M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"></path></>) },
  { key: "khac", label: "Khác", icon: svg(<><circle cx="6" cy="12" r="1"></circle><circle cx="12" cy="12" r="1"></circle><circle cx="18" cy="12" r="1"></circle></>, "2.4") },
];

type Wish = components["schemas"]["Resolution"];
const wishIcon = (d: ReactNode) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1E3AC8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const WISH: Record<Wish, { icon: ReactNode; title: string; text: string; sent: string; finalStep: string }> = {
  refund: { icon: wishIcon(<><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></>), title: "Hoàn tiền", text: "Hoàn tiền 100% giá món (gồm phần phí giao tương ứng)", sent: "Hoàn tiền 100%", finalStep: "Hoàn tiền 100% giá món" },
  swap: { icon: wishIcon(<><path d="M7 4 3 8l4 4"></path><path d="M3 8h14"></path><path d="m17 20 4-4-4-4"></path><path d="M21 16H7"></path></>), title: "Đổi món", text: "Đổi sang món khác trên ReFit (bù trừ chênh lệch giá)", sent: "Đổi sang món khác", finalStep: "Đổi sang món khác, bù trừ chênh lệch" },
};

/** What the buyer just sent, kept for the confirmation card. */
interface Sent {
  code: string;
  issues: string;
  files: string;
  wish: Wish;
  phone: string;
}

const CHECK = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#006B46" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>;
const CROSS = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#65708A" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"></path></svg>;
const DONE_DOT = <span className="trk-dot done"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg></span>;

/** "Đổi trả 7 ngày với lỗi ẩn" for a delivered item: the window, what counts, and the form or its outcome. */
export function ReturnArea({ tem, window: w }: { tem: Tem; window: ReturnWindow }) {
  const [sent, setSent] = useState<Sent | null>(null);
  const [coverOpen, setCoverOpen] = useState(false);
  const phase = returnPhase(tem, w);
  const until = dayMonth(w.return_until);
  const days = windowDays(w);
  const today = days.find((d) => d.today);

  const WIN = {
    active: { badge: "Đang trong hạn đổi trả", body: "Nếu bạn phát hiện lỗi kết cấu hoặc lỗi chức năng có từ trước khi giao mà chưa ghi trên tem và ảnh chụp, hãy gửi yêu cầu trong biểu mẫu đổi trả." },
    existing: { badge: "Đã có yêu cầu đổi trả · Đang xem xét", body: `Hạn đổi trả vẫn tính đến ${until}. Bạn không cần gửi thêm yêu cầu cho cùng lỗi này.` },
    expired: { badge: "Đã hết hạn đổi trả 7 ngày", body: `Thời hạn gửi yêu cầu đổi trả cho món này đã kết thúc vào ngày ${date(w.return_until)}.` },
  }[phase];
  const open = phase !== "expired";

  return (
    <section id="doi-tra" aria-labelledby="dt-h" className="sec" style={{ paddingTop: "56px", paddingBottom: "72px", scrollMarginTop: "16px" }}>
      <div style={{ marginBottom: "18px", maxWidth: "760px" }}>
        <p style={{ margin: "0 0 6px", fontSize: "14px", fontWeight: "800", color: "#1E3AC8" }}>Món này thuộc đơn <span className="num">{w.order_code}</span>, giao ngày <span className="num">{date(w.delivered_on)}</span></p>
        <h2 id="dt-h" style={{ margin: "0", fontSize: "clamp(28px, 3vw, 40px)", lineHeight: "1.12", fontWeight: "800" }}>Đổi trả 7 ngày với lỗi ẩn</h2>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", alignItems: "flex-start" }}>
        <div style={{ flex: "0 1 440px", minWidth: "0", display: "flex", flexDirection: "column", gap: "18px" }}>
          <div className={`win${open ? "" : " closed"}`}>
            <span className="pill win-badge">{WIN.badge}</span>
            {open && (
              <>
                <div style={{ display: "flex", alignItems: "baseline", gap: "10px" }}><span className="num" style={{ fontSize: "52px", fontWeight: "800", lineHeight: "1" }}>{w.days_left}</span><span style={{ fontSize: "18px", fontWeight: "700" }}>ngày còn lại</span></div>
                <ol className="win-days" aria-label={`Khung đổi trả từ ${days[0]?.day} đến ${until}${today ? `, hôm nay ${today.day}` : ""}`}>
                  {days.map((d) => <li key={d.day} className={d.today ? "today" : "left"}><i></i><span className="num">{d.label}</span></li>)}
                </ol>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", fontSize: "13px", color: "#E3F9EF" }}><span>Giao <span className="num">{dayMonth(w.delivered_on)}</span>{today && <> · hôm nay <span className="num">{today.day}</span></>}</span><span>Hết hạn <span className="num">{until}</span></span></div>
              </>
            )}
            <p style={{ margin: "0", fontSize: "15px", lineHeight: "1.5" }}>{WIN.body}</p>
            {open && <p style={{ margin: "0", paddingTop: "12px", borderTop: "1px solid rgba(255, 255, 255, 0.3)", fontSize: "14px", color: "#E3F9EF" }}>ReFit giữ tiền bạn đã trả đến hết ngày <span className="num">{until}</span>, rồi mới chuyển cho người bán. Nếu yêu cầu được chấp nhận, bạn được hoàn tiền từ khoản này.</p>}
          </div>
          <div style={{ background: "#E9EEF5", borderRadius: "20px", padding: "22px", display: "flex", flexDirection: "column", gap: "16px" }}>
            <div>
              <h3 style={{ margin: "0 0 6px", fontSize: "16px", fontWeight: "800" }}>Thế nào là lỗi ẩn</h3>
              <p style={{ margin: "0", fontSize: "14px", color: "#2D354C" }}>Lỗi kết cấu hoặc chức năng có từ trước khi giao, chưa phát hiện khi kiểm định và không ghi trên tem hay trong ảnh.</p>
              <button type="button" className="btn btn-ghost btn-sm m-fold-btn" aria-expanded={coverOpen} aria-controls="dt-cover" onClick={() => setCoverOpen(!coverOpen)} style={{ marginTop: "12px" }}>{coverOpen ? "Thu gọn" : "Xem lỗi nào được và không được đổi trả"}</button>
            </div>
            <div id="dt-cover" className={coverOpen ? "" : "m-shut"} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <h3 style={{ margin: "0 0 10px", fontSize: "16px", fontWeight: "800" }}>Được đổi trả: lỗi ẩn</h3>
                <ul className="cover">
                  <li>{CHECK}Khung nứt, gãy; mối mọt</li>
                  <li>{CHECK}Ốc long không siết lại được</li>
                  <li>{CHECK}Bàn gấp không khóa được chân; đèn không sáng</li>
                </ul>
              </div>
              <div style={{ paddingTop: "14px", borderTop: "1.5px solid #D6E2FC" }}>
                <h3 style={{ margin: "0 0 10px", fontSize: "16px", fontWeight: "800" }}>Không thuộc đổi trả</h3>
                <ul className="cover" style={{ color: "#2D354C" }}>
                  <li>{CROSS}Lỗi đã ghi trên tem hoặc có trong ảnh</li>
                  <li>{CROSS}Hư hỏng sau khi giao, hao mòn thông thường</li>
                  <li>{CROSS}Đổi ý không muốn dùng nữa</li>
                </ul>
              </div>
            </div>
            <Link className="btn btn-text" to="/about#doi-tra" style={{ alignSelf: "flex-start", paddingLeft: "0" }}>Đọc chính sách đổi trả 7 ngày</Link>
          </div>
        </div>

        <div style={{ flex: "1 1 560px", minWidth: "0" }}>
          {phase === "active" && <ReturnForm code={tem.code} onSent={setSent} />}
          {phase === "existing" && <Requested tem={tem} sent={sent} />}
          {phase === "expired" && (
            <div className="card" role="status" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <h3 style={{ margin: "0", fontSize: "22px", fontWeight: "800", lineHeight: "1.25" }}>Không còn nhận yêu cầu đổi trả cho món này</h3>
              <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Hạn 7 ngày tính từ ngày giao <span className="num">{date(w.delivered_on)}</span> đã kết thúc. ReFit chuyển tiền cho người bán theo quy định.</p>
              <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>Nếu cần hỗ trợ thêm, gọi hoặc nhắn Zalo <a className="num" href={HOTLINE_TEL} style={{ color: "#1E3AC8", fontWeight: "700" }}>{HOTLINE}</a> ({HOURS}) hoặc email <a href={`mailto:${EMAIL}`} style={{ color: "#1E3AC8", fontWeight: "700" }}>{EMAIL}</a>.</p>
              <Link className="btn btn-ghost" to="/items" style={{ alignSelf: "flex-start" }}>Xem món lẻ đang bán</Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** The open request: the confirmation right after sending, or what a later visit sees. */
function Requested({ tem, sent }: { tem: Tem; sent: Sent | null }) {
  const code = sent?.code ?? tem.open_return_code;
  return (
    <div className="card rise" role="status" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div style={{ display: "flex", gap: "16px", alignItems: "flex-start" }}>
        <span style={{ width: "56px", height: "56px", borderRadius: "999px", background: "#008053", color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", flex: "none", boxShadow: "0 0 0 6px #E3F9EF" }}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg></span>
        <div style={{ minWidth: "0", display: "flex", flexDirection: "column", gap: "6px", alignItems: "flex-start" }}>
          <span className="pill st-wait">Đã có yêu cầu đổi trả · Đang xem xét</span>
          <h3 style={{ margin: "0", fontSize: "22px", fontWeight: "800", lineHeight: "1.25" }}>Yêu cầu đổi trả <span className="num">{code}</span> {sent ? "đã được gửi" : "đang được xem xét"}</h3>
          <p style={{ margin: "0", fontSize: "15px", color: "#2D354C" }}>ReFit sẽ đối chiếu hình ảnh bạn gửi với Tem kiểm định QR và phản hồi qua số điện thoại trong vòng 48 giờ.</p>
        </div>
      </div>
      {sent && (
        <dl style={{ margin: "0", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "12px", background: "#E9EEF5", borderRadius: "14px", padding: "16px", fontSize: "14px" }}>
          <div><dt style={{ color: "#4F5973" }}>Món</dt><dd style={{ margin: "0", fontWeight: "700" }}>{tem.title} · <span className="num">{tem.code}</span></dd></div>
          <div><dt style={{ color: "#4F5973" }}>Loại lỗi</dt><dd style={{ margin: "0", fontWeight: "700" }}>{sent.issues}</dd></div>
          <div><dt style={{ color: "#4F5973" }}>Tệp đính kèm</dt><dd className="num" style={{ margin: "0", fontWeight: "700" }}>{sent.files}</dd></div>
          <div><dt style={{ color: "#4F5973" }}>Phương án mong muốn</dt><dd style={{ margin: "0", fontWeight: "700" }}>{WISH[sent.wish].sent}</dd></div>
          <div><dt style={{ color: "#4F5973" }}>Số điện thoại</dt><dd className="num" style={{ margin: "0", fontWeight: "700" }}>{sent.phone}</dd></div>
        </dl>
      )}
      <ol className="vsteps" aria-label="Các bước tiếp theo">
        <li className="done">{DONE_DOT}<strong>Đã tiếp nhận yêu cầu</strong><span className="when num">{sent ? "Vừa xong" : "Đã ghi nhận"}</span></li>
        <li aria-current="step"><span className="trk-dot current">2</span><strong>ReFit đối chiếu với tem và ảnh gốc</strong><span className="when">Phản hồi trong vòng 48 giờ</span></li>
        <li><span className="trk-dot todo">3</span><strong>Giao vận lấy hàng miễn phí</strong><span className="when">Nếu lỗi ẩn được xác nhận, Giao vận ReFit liên hệ đến lấy hàng tại địa chỉ nhận hàng.</span></li>
        <li><span className="trk-dot todo">4</span><strong>{sent ? WISH[sent.wish].finalStep : "Hoàn tiền 100% hoặc đổi sang món khác"}</strong><span className="when">{sent ? "Theo lựa chọn bạn đã gửi." : "Theo kết quả đối chiếu."}</span></li>
      </ol>
      <p style={{ margin: "0", fontSize: "14px", color: "#4F5973" }}>Cần bổ sung thông tin gấp, vui lòng gọi hoặc nhắn Zalo <a className="num" href={HOTLINE_TEL} style={{ color: "#1E3AC8", fontWeight: "700" }}>{HOTLINE}</a> ({HOURS}).</p>
    </div>
  );
}

/** A picked photo, or a video's name under a camera. */
function Preview({ file, n }: { file: File; n: number }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (isVideo(file)) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  if (!isVideo(file)) return url ? <img alt={`Ảnh lỗi bạn chọn ${n}`} src={url} /> : null;
  return <span style={{ position: "absolute", inset: "0", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "4px", padding: "6px", fontSize: "11px", fontWeight: "700", color: "#0E1635", textAlign: "center", overflow: "hidden" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}><rect x="3" y="6" width="13" height="12" rx="2"></rect><path d="m16 10 5-3v10l-5-3"></path></svg><span style={{ maxWidth: "100%", overflowWrap: "anywhere" }}>{file.name}</span></span>;
}

function phoneError(digits: string) {
  if (!digits) return "Vui lòng nhập số điện thoại đã dùng khi đặt hàng.";
  if (!/^0\d{9}$/.test(digits)) return "Số điện thoại chưa đúng định dạng 10 chữ số.";
  return "";
}

/** The no-account return form: the order's phone proves the buyer. */
function ReturnForm({ code, onSent }: { code: string; onSent: (sent: Sent) => void }) {
  const queryClient = useQueryClient();
  const [issues, setIssues] = useState<ReturnIssue[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [mediaErr, setMediaErr] = useState("");
  const [desc, setDesc] = useState("");
  const [phone, setPhone] = useState("");
  const [wish, setWish] = useState<Wish>("refund");
  const [confirm, setConfirm] = useState(false);
  const [tried, setTried] = useState(false);

  const digits = phone.replace(/\D/g, "");
  const phoneErr = phoneError(digits);
  const problems = { issues: !issues.length, media: files.length === 0, desc: !desc.trim(), phone: !!phoneErr, confirm: !confirm };

  const send = useMutation({
    mutationFn: async () => {
      const body: TemReturnIn = { issues, description: desc.trim(), ...(await uploadEvidence(files)), not_on_tem_confirmed: true, preferred: wish, phone: digits };
      return api.post<ReturnOut>(`/tem/${code}/returns`, body);
    },
    onSuccess: (ret) => {
      onSent({ code: ret.code, issues: ISSUES.filter((i) => ret.issues.includes(i.key)).map((i) => i.label).join("; "), files: evidenceText(files), wish: ret.preferred, phone: formatPhone(digits) });
      void queryClient.invalidateQueries({ queryKey: ["tem", code] });
    },
  });
  const phoneMismatch = send.error instanceof ApiError && send.error.status === 403 ? send.error.detail : "";
  const sendErr = send.error && !phoneMismatch ? (send.error instanceof ApiError ? send.error.detail : "Không gửi được yêu cầu. Vui lòng thử lại.") : "";

  const e = {
    issues: tried && problems.issues,
    media: mediaErr || (tried && problems.media ? "Vui lòng tải lên ít nhất 1 ảnh hoặc 1 video thể hiện rõ lỗi." : ""),
    desc: tried && problems.desc,
    phone: tried && phoneErr ? phoneErr : phoneMismatch,
    confirm: tried && problems.confirm,
  };

  function onFiles(picked: File[]) {
    const next = addEvidence(files, picked);
    setFiles(next.files);
    setMediaErr(next.error);
  }

  function submit(ev: FormEvent) {
    ev.preventDefault();
    if (Object.values(problems).some(Boolean)) {
      setTried(true);
      return;
    }
    send.mutate();
  }

  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="rf-h" style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
      <div>
        <h3 id="rf-h" style={{ margin: "0", fontSize: "22px", fontWeight: "800", lineHeight: "1.25" }}>Gửi yêu cầu đổi trả lỗi ẩn</h3>
        <p style={{ margin: "6px 0 0", fontSize: "15px", color: "#4F5973" }}>Không cần đăng nhập. ReFit sẽ đối chiếu với Tem kiểm định QR và ảnh gốc, phản hồi trong 48 giờ. Nếu chấp nhận, Giao vận đến lấy hàng miễn phí.</p>
      </div>
      <fieldset style={{ border: "0", margin: "0", padding: "0", minWidth: "0" }}>
        <legend id="iss-l" className="label">Loại lỗi bạn gặp phải</legend>
        <p className="hint" style={{ margin: "0 0 10px" }}>Chọn một hoặc nhiều mục mô tả đúng tình trạng thực tế.</p>
        <div className="iss-grid" role="group" aria-labelledby="iss-l">
          {ISSUES.map((i) => (
            <label key={i.key} className={`iss${issues.includes(i.key) ? " on" : ""}`}>
              <input type="checkbox" name="rf-iss" value={i.key} checked={issues.includes(i.key)} onChange={(ev) => setIssues(ev.target.checked ? [...issues, i.key] : issues.filter((k) => k !== i.key))} />
              <span className="iss-ic">{i.icon}</span>{i.label}
              <span className="iss-mark" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"></path></svg></span>
            </label>
          ))}
        </div>
        {e.issues && <div className="err" role="alert">Vui lòng chọn ít nhất một loại lỗi bạn gặp phải.</div>}
      </fieldset>
      <div>
        <span className="label" id="md-l">Ảnh hoặc video chụp rõ lỗi</span>
        {!evidenceFull(files) && (
          <label className="drop">
            <span style={{ width: "44px", height: "44px", borderRadius: "12px", background: "#E9EEF5", color: "#1E3AC8", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><circle cx="12" cy="13" r="3.5"></circle></svg></span>
            <strong style={{ fontSize: "15px", color: "#1E3AC8" }}>Chọn ảnh hoặc video</strong>
            <span>Tải lên tối đa 3 ảnh (JPG, PNG, mỗi ảnh tối đa 8 MB) hoặc 1 video ngắn (MP4, MOV, tối đa 30 MB).</span>
            <input type="file" accept={EVIDENCE_ACCEPT} multiple aria-labelledby="md-l" onChange={(ev) => { onFiles(Array.from(ev.target.files ?? [])); ev.target.value = ""; }} />
          </label>
        )}
        <div className="media">
          {files.map((f, i) => (
            <div key={`${f.name}-${i}`}>
              <Preview file={f} n={i + 1} />
              <button type="button" className="media-x" aria-label={`Xóa tệp đã chọn ${i + 1}`} onClick={() => { setFiles(files.filter((x) => x !== f)); setMediaErr(""); }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"></path></svg></button>
            </div>
          ))}
        </div>
        {e.media && <div className="err" role="alert">{e.media}</div>}
      </div>
      <div>
        <label className="label" htmlFor="rf-desc">Mô tả chi tiết lỗi</label>
        <textarea id="rf-desc" className="field" value={desc} onChange={(ev) => setDesc(ev.target.value)} aria-invalid={e.desc} placeholder="Mô tả vị trí lỗi và tình trạng khi bạn kiểm tra hoặc sử dụng"></textarea>
        <div className="hint">Ghi rõ vị trí giúp ReFit đối chiếu nhanh với biên bản kiểm định.</div>
        {e.desc && <div className="err" role="alert">Vui lòng mô tả ngắn gọn tình trạng lỗi.</div>}
      </div>
      <div>
        <label className="label" htmlFor="rf-phone">Số điện thoại đặt hàng</label>
        <input id="rf-phone" className="field num" type="tel" value={phone} onChange={(ev) => { setPhone(ev.target.value); if (phoneMismatch) send.reset(); }} aria-invalid={!!e.phone} placeholder="Ví dụ: 0912 345 678" autoComplete="tel" />
        <div className="hint">Dùng để xác minh đơn hàng và liên hệ lịch lấy hàng nếu yêu cầu được chấp nhận.</div>
        {e.phone && <div className="err" role="alert">{e.phone}</div>}
      </div>
      <fieldset style={{ border: "0", margin: "0", padding: "0", minWidth: "0" }}>
        <legend className="label">Phương án bạn mong muốn nếu được chấp nhận</legend>
        <div className="res-grid">
          {(["refund", "swap"] as const).map((k) => (
            <label key={k} className={`check${wish === k ? " on" : ""}`}>
              <input type="radio" name="rf-res" checked={wish === k} onChange={() => setWish(k)} />
              <span style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontWeight: "800" }}>{WISH[k].icon}{WISH[k].title}</span>
                <span style={{ fontSize: "14px", color: "#2D354C" }}>{WISH[k].text}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className={`check${confirm ? " on" : ""}`}><input type="checkbox" checked={confirm} onChange={(ev) => setConfirm(ev.target.checked)} aria-invalid={e.confirm} /><span style={{ fontSize: "15px", fontWeight: "700" }}>Tôi xác nhận lỗi này không có trên Tem kiểm định QR và không xuất hiện trong ảnh chụp của ReFit.</span></label>
        {e.confirm && <div className="err" role="alert">Bạn cần xác nhận lỗi này chưa xuất hiện trên tem và ảnh chụp để tiếp tục.</div>}
      </div>
      {sendErr && <div className="err" role="alert">{sendErr}</div>}
      <button type="submit" className="btn btn-ink btn-lg" disabled={send.isPending} style={{ width: "100%" }}>{send.isPending ? "Đang gửi yêu cầu..." : "Gửi yêu cầu đổi trả"}</button>
    </form>
  );
}
