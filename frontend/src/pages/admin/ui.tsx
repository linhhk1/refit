// Small pieces the staff screens share: search box, status tag, filter chips, timeline, fold, empty
// state, and the design's line icons.
import type { CSSProperties, ReactNode } from "react";
import "./admin.css";

/** A search field with a hidden label and a leading magnifier. */
export function SearchBox({ label, value, onChange, placeholder, style }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; style?: CSSProperties }) {
  return (
    <label className="a-search" style={style}>
      <span className="sr">{label}</span>
      {I.search}
      <input className="field" type="search" value={value} onChange={(ev) => onChange(ev.target.value)} placeholder={placeholder} />
    </label>
  );
}

export type Tone = "ink" | "red" | "sky" | "blue" | "grey" | "green";

/** Soft status tag with a dot: the words carry the state, the colour backs them. */
export function Tag({ tone, children, style }: { tone: Tone; children: ReactNode; style?: CSSProperties }) {
  return <span className={`a-tag a-${tone}`} style={style}>{children}</span>;
}

/** A row of filter chips with counts; one is pressed. */
export function Chips<K extends string>({ label, options, value, onPick, className }: { label: string; options: readonly { key: K; label: string; n: number }[]; value: K; onPick: (key: K) => void; className?: string }) {
  return (
    <div className={`a-group ${className ?? ""}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.key} type="button" className="chip" aria-pressed={o.key === value} onClick={() => onPick(o.key)}>{o.label} <span className="num" style={{ opacity: ".75" }}>{o.n}</span></button>
      ))}
    </div>
  );
}

export type StepState = "done" | "now" | "todo" | "stop";

/** Labels and the index of the current step → timeline states. `final` marks the current step as done too. */
export function stepsAt(labels: readonly string[], current: number, final = false): { label: string; state: StepState }[] {
  return labels.map((label, i) => ({ label, state: i < current || (final && i === current) ? "done" : i === current ? "now" : "todo" }));
}

const SR: Record<StepState, string> = { done: " (đã xong)", now: " (đang ở bước này)", todo: "", stop: "" };

/** The design's horizontal timeline (`ol.tl`). */
export function Timeline({ label, steps }: { label: string; steps: readonly { label: string; state: StepState }[] }) {
  return (
    <ol className="tl" aria-label={label}>
      {steps.map((s) => (
        <li key={s.label} className={`tl-${s.state}`}><span className="dot">{s.state === "done" && I.tick}</span>{s.label}<span className="sr">{SR[s.state]}</span></li>
      ))}
    </ol>
  );
}

/** A heading that folds its list open and shut. */
export function Fold({ title, n, open, onToggle }: { title: string; n: number; open: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="a-fold" aria-expanded={open} onClick={onToggle}>
      <span className="a-h3">{title} <span className="num a-count">{n}</span></span>
      {I.chevron}
    </button>
  );
}

/** Empty list: an icon, a line, a hint and a reset button. */
export function Empty({ icon, title, hint, reset, resetLabel }: { icon: ReactNode; title: string; hint: string; reset: () => void; resetLabel: string }) {
  return (
    <div className="empty">
      {icon}
      <strong style={{ fontSize: "17px" }}>{title}</strong>
      <span style={{ color: "#4F5973", fontSize: "14px" }}>{hint}</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>{resetLabel}</button>
    </div>
  );
}

const line = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** The design's line icons, drawn once. */
export const I = {
  search: <svg width="16" height="16" viewBox="0 0 24 24" {...line} strokeWidth="2.25" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>,
  plus: <svg width="16" height="16" viewBox="0 0 24 24" {...line} strokeWidth="2.5" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>,
  close: <svg width="18" height="18" viewBox="0 0 24 24" {...line} strokeWidth="2.25" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"></path></svg>,
  chevron: <svg width="20" height="20" viewBox="0 0 24 24" {...line} strokeWidth="2.5" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>,
  next: <svg width="16" height="16" viewBox="0 0 24 24" {...line} strokeWidth="2.5" aria-hidden="true"><path d="m9 6 6 6-6 6"></path></svg>,
  tick: <svg width="12" height="12" viewBox="0 0 24 24" {...line} strokeWidth="3.5" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>,
  done: <svg width="16" height="16" viewBox="0 0 24 24" {...line} strokeWidth="2.6" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>,
  pin: <svg width="12" height="12" viewBox="0 0 24 24" {...line} strokeWidth="2.25" aria-hidden="true"><path d="M12 21s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"></path><circle cx="12" cy="9" r="2.5"></circle></svg>,
  pinLg: <svg width="16" height="16" viewBox="0 0 24 24" {...line} strokeWidth="2" aria-hidden="true" style={{ marginTop: "3px", flex: "none" }}><path d="M12 21s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"></path><circle cx="12" cy="9" r="2.5"></circle></svg>,
  person: <svg width="16" height="16" viewBox="0 0 24 24" {...line} strokeWidth="2" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path></svg>,
  clock: <svg width="16" height="16" viewBox="0 0 24 24" {...line} stroke="#1E3AC8" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>,
  clockSm: <svg width="14" height="14" viewBox="0 0 24 24" {...line} strokeWidth="2.25" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>,
  cross: <svg width="22" height="22" viewBox="0 0 24 24" {...line} stroke="#2D354C" strokeWidth="2.25" aria-hidden="true" style={{ flex: "none" }}><circle cx="12" cy="12" r="9"></circle><path d="m15 9-6 6M9 9l6 6"></path></svg>,
  box: <svg width="22" height="22" viewBox="0 0 24 24" {...line} strokeWidth="2" aria-hidden="true"><path d="M21 8 12 3 3 8v8l9 5 9-5z"></path><path d="M3 8l9 5 9-5M12 13v8"></path></svg>,
  calendar: <svg width="22" height="22" viewBox="0 0 24 24" {...line} strokeWidth="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M3 10h18M8 3v4M16 3v4"></path></svg>,
  timer: <svg width="22" height="22" viewBox="0 0 24 24" {...line} strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>,
  undo: <svg width="22" height="22" viewBox="0 0 24 24" {...line} strokeWidth="2" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></svg>,
  tag: <svg width="18" height="18" viewBox="0 0 24 24" {...line} strokeWidth="2" aria-hidden="true"><path d="M20 12 12 20 4 12V4h8z"></path><circle cx="8.5" cy="8.5" r="1.5"></circle></svg>,
  truck: <svg width="18" height="18" viewBox="0 0 24 24" {...line} strokeWidth="2" aria-hidden="true"><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"></path><circle cx="7" cy="18" r="2"></circle><circle cx="17" cy="18" r="2"></circle></svg>,
  calendarSm: <svg width="18" height="18" viewBox="0 0 24 24" {...line} strokeWidth="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M3 10h18M8 3v4M16 3v4"></path></svg>,
  undoSm: <svg width="18" height="18" viewBox="0 0 24 24" {...line} strokeWidth="2" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></svg>,
  emptyTag: <svg width="56" height="56" viewBox="0 0 24 24" {...line} stroke="#1E3AC8" strokeWidth="1.5" aria-hidden="true"><path d="M20 12 12 20 4 12V4h8z"></path><circle cx="8.5" cy="8.5" r="1.5"></circle><path d="m15 15 6 6"></path></svg>,
  emptyBox: <svg width="56" height="56" viewBox="0 0 24 24" {...line} stroke="#1E3AC8" strokeWidth="1.5" aria-hidden="true"><path d="M21 8 12 3 3 8v8l9 5 9-5z"></path><path d="M3 8l9 5 9-5M12 13v8"></path></svg>,
  emptyCal: <svg width="56" height="56" viewBox="0 0 24 24" {...line} stroke="#1E3AC8" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M3 10h18M8 3v4M16 3v4"></path></svg>,
  emptyShield: <svg width="56" height="56" viewBox="0 0 24 24" {...line} stroke="#008053" strokeWidth="1.5" aria-hidden="true"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"></path><path d="m9 12 2 2 4-4"></path></svg>,
  mosaic: <svg width="32" height="32" viewBox="0 0 24 24" {...line} strokeWidth="1.75" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"></rect><rect x="13" y="3" width="8" height="8" rx="1.5"></rect><rect x="3" y="13" width="8" height="8" rx="1.5"></rect><path d="M17 14v6M14 17h6"></path></svg>,
};

/** The "Phân công Giao vận" select: a courier id as a string, "" until one is picked. */
export function CourierSelect({ id, label, couriers, value, onChange, invalid, disabled }: { id: string; label: string; couriers: readonly { id: number; name: string }[]; value: string; onChange: (value: string) => void; invalid?: boolean; disabled?: boolean }) {
  return (
    <>
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} className="field" value={value} disabled={disabled} onChange={(ev) => onChange(ev.target.value)} aria-invalid={invalid}>
        <option value="">Chọn nhân viên Giao vận</option>
        {couriers.map((c) => <option key={c.id} value={c.id}>{c.name} (Giao vận)</option>)}
      </select>
    </>
  );
}

/** A photo with the oak backdrop (`.pic`), or the backdrop alone when there is no image. */
export function Pic({ src, alt, className, style, children }: { src: string | undefined; alt: string; className?: string; style?: CSSProperties; children?: ReactNode }) {
  return <div className={`pic ${className ?? ""}`} style={style}>{src && <img alt={alt} src={src} />}{children}</div>;
}
