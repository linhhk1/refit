import type { CSSProperties, ReactNode } from "react";
import { GRADE, type Grade } from "../lib/status";

export type { Grade };

/**
 * The grade badge, the only way the site shows a grade: `.stamp.gA|gB|gC`, text "Hạng A" unless
 * children say otherwise. `large` is the explainer's big letter; `small` is the inline badge in item lists.
 */
export function GradeStamp({ grade, large, small, style, children }: { grade: Grade; large?: boolean; small?: boolean; style?: CSSProperties; children?: ReactNode }) {
  const size = small ? { fontSize: "10px", padding: "1px 6px" } : undefined;
  return <span className={`stamp ${GRADE[grade].stamp}${large ? " stamp-lg" : ""}`} style={{ ...size, ...style }}>{children ?? (large || small ? grade : `Hạng ${grade}`)}</span>;
}
