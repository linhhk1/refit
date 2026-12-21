import type { CSSProperties } from "react";
import { Icon } from "./Icon";

/** The ReFit mark: a chair whose backrest curls into an arrow. */
export function LogoIcon({ size = 20 }: { size?: number }) {
  return <Icon name="logo" size={size} />;
}

interface Variant {
  icon: number;
  tile: CSSProperties;
  small: CSSProperties;
  big: CSSProperties;
}

const VARIANTS = {
  header: {
    icon: 28,
    tile: { width: "36px", height: "36px", borderRadius: "12px", background: "#2CE69B", color: "#0E1635", display: "flex", alignItems: "center", justifyContent: "center" },
    small: { fontSize: "11px", fontWeight: "700", letterSpacing: "0.2em", textTransform: "uppercase", color: "#2CE69B" },
    big: { fontSize: "22px", fontWeight: "800", letterSpacing: "-0.01em" },
  },
  footer: {
    icon: 30,
    tile: { width: "38px", height: "38px", borderRadius: "12px", background: "#0E1635", color: "#2CE69B", display: "flex", alignItems: "center", justifyContent: "center" },
    small: { fontSize: "11px", fontWeight: "700", letterSpacing: "0.2em", textTransform: "uppercase", color: "#006B46" },
    big: { fontSize: "23px", fontWeight: "800", letterSpacing: "-0.01em" },
  },
  auth: {
    icon: 32,
    tile: { width: "40px", height: "40px", borderRadius: "12px", background: "#FFFFFF", color: "#008053", display: "flex", alignItems: "center", justifyContent: "center" },
    small: { fontSize: "11px", fontWeight: "700", letterSpacing: "0.2em", textTransform: "uppercase", color: "#C4EBF9" },
    big: { fontSize: "24px", fontWeight: "800", letterSpacing: "-0.01em" },
  },
  admin: {
    icon: 26,
    tile: { width: "34px", height: "34px", borderRadius: "10px", background: "#2CE69B", color: "#0E1635", display: "flex", alignItems: "center", justifyContent: "center" },
    small: { fontSize: "10px", fontWeight: "700", letterSpacing: "0.18em", textTransform: "uppercase", color: "#C4EBF9" },
    big: { fontSize: "19px", fontWeight: "800" },
  },
} satisfies Record<string, Variant>;

/** The logo tile and the "Pre-loved / ReFit" wordmark, sized per place. Wrap it in the link. */
export function Logo({ variant }: { variant: keyof typeof VARIANTS }) {
  const v: Variant = VARIANTS[variant];
  return (
    <>
      <span style={v.tile}><LogoIcon size={v.icon} /></span>
      <span style={{ display: "flex", flexDirection: "column", lineHeight: "1" }}><span style={v.small}>Pre-loved</span><span style={v.big}>ReFit</span></span>
    </>
  );
}
