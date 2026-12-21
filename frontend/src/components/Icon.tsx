import type { CSSProperties } from "react";
import { ICONS, type IconName } from "./icons.generated";

/** One drawn icon from the generated set (scripts/generate_icons.py). It is filled with `color`. */
export function Icon({ name, size, style }: { name: IconName; size: number; style?: CSSProperties }) {
  const icon = ICONS[name];
  return (
    <svg width={size} height={size} viewBox={icon.viewBox} fill="currentColor" aria-hidden="true" style={style}><path d={icon.d}></path></svg>
  );
}
