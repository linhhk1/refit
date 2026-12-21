import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

interface Flash {
  id: number;
  text: string;
  cartLink: boolean;
  error: boolean;
}

type Show = (text: string, options?: { cartLink?: boolean; error?: boolean }) => void;

const ToastContext = createContext<{ flash: Flash | null; show: Show } | null>(null);

/** Holds the one toast on screen. A new message replaces the old one; each hides after 2800 ms. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [flash, setFlash] = useState<Flash | null>(null);
  const seq = useRef(0);
  const show = useCallback<Show>((text, options) => setFlash({ id: ++seq.current, text, cartLink: options?.cartLink ?? false, error: options?.error ?? false }), []);
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 2800);
    return () => clearTimeout(timer);
  }, [flash]);
  const value = useMemo(() => ({ flash, show }), [flash, show]);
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
  const { flash } = useToastContext();
  if (!flash) return null;
  return (
    <div key={flash.id} className="toast" role={flash.error ? "alert" : "status"}>{flash.error
      ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFB4A8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7.5v5.5M12 16.5h.01"></path></svg>
      : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2CE69B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>}<span>{flash.text}</span>{flash.cartLink && <Link to="/cart" style={{ color: "#C6D5FA", fontWeight: "700", textUnderlineOffset: "4px" }}>Xem giỏ</Link>}</div>
  );
}
