import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

/** How long a toast stays; long enough to reach its link or close button. */
const DURATION_MS = 5000;

interface Flash {
  id: number;
  text: string;
  cartLink: boolean;
  error: boolean;
}

type Show = (text: string, options?: { cartLink?: boolean; error?: boolean }) => void;

const ToastContext = createContext<{ flash: Flash | null; show: Show; close: () => void } | null>(null);

/** Holds the one toast on screen. A new message replaces the old one; each hides after DURATION_MS or on its close button. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [flash, setFlash] = useState<Flash | null>(null);
  const seq = useRef(0);
  const show = useCallback<Show>((text, options) => setFlash({ id: ++seq.current, text, cartLink: options?.cartLink ?? false, error: options?.error ?? false }), []);
  const close = useCallback(() => setFlash(null), []);
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(close, DURATION_MS);
    return () => clearTimeout(timer);
  }, [flash, close]);
  const value = useMemo(() => ({ flash, show, close }), [flash, show, close]);
  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

function useToastContext() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast needs a ToastProvider");
  return ctx;
}

/** `const toast = useToast(); toast("Đã lưu")`. Pass `{ cartLink: true }` to add the "Xem giỏ" link, `{ error: true }` for a failure. */
export const useToast = () => useToastContext().show;

/** Toasts a failed query's message, which for an ApiError is the API's `detail`. */
export function useErrorToast(error: Error | null) {
  const toast = useToast();
  useEffect(() => {
    if (error) toast(error.message, { error: true });
  }, [error, toast]);
}

/** Where the toast renders. Layouts place it inside `.rf`, before the footer, as the design does. */
export function Toast() {
  const { flash, close } = useToastContext();
  if (!flash) return null;
  return (
    <div key={flash.id} className="toast" role={flash.error ? "alert" : "status"}>{flash.error
      ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFB4A8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7.5v5.5M12 16.5h.01"></path></svg>
      : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2CE69B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>}<span>{flash.text}</span>{flash.cartLink && <Link to="/cart" style={{ color: "#2CE69B", fontWeight: "700", whiteSpace: "nowrap" }}>Xem giỏ</Link>}
      <button type="button" aria-label="Đóng thông báo" onClick={close} style={{ width: "44px", height: "44px", flex: "none", border: "0", borderRadius: "8px", background: "transparent", color: "#FFFFFF", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"></path></svg></button></div>
  );
}
