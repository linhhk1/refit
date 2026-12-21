import type { CSSProperties, ReactNode } from "react";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader, SkipLink } from "./SiteHeader";
import { Toast } from "./Toast";

/** The design's `<div class="rf">` root. Override single properties with `rootStyle`; the order stays the design's. */
export const ROOT_STYLE: CSSProperties = {
  background: "#FAFBFA",
  color: "#0E1635",
  fontFamily: "'BT Beau Sans', 'Inter', system-ui, sans-serif",
  fontSize: "16px",
  lineHeight: "1.5",
  minHeight: "100vh",
};

export interface LayoutProps {
  /** Scopes the page's own CSS: write its rules as `[data-page="about"] .faq summary { … }`. */
  page: string;
  /** Document title, e.g. "Pre-loved ReFit · Trang chủ". */
  title: string;
  rootStyle?: CSSProperties;
  /** The page's `<main id="noi-dung">`, the skip link's target, and nothing outside it. */
  children: ReactNode;
}

/**
 * Every storefront and seller page: skip link, header, the page's `<main>`, footer, toast.
 * The header switches to its seller variant by itself (signed-in seller or a /partner page).
 */
export function StoreLayout({ page, title, rootStyle, children }: LayoutProps) {
  return (
    <div className="rf" data-page={page} style={{ ...ROOT_STYLE, ...rootStyle }}>
      <title>{title}</title>
      <SkipLink />
      <SiteHeader />
      {children}
      <SiteFooter />
      <Toast />
    </div>
  );
}
