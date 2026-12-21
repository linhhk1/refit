import type { Grade } from "../../lib/status";
import type { S } from "./shared";

export type Mark = S["Check"] | null;

/**
 * The grade the backend will give (pricing.inspection_grade), shown while marking: X once a criterion
 * fails, none until all ten are marked, none when every criterion is Không áp dụng. A criterion marked
 * na neither passes nor fails; the defect count gives the grade.
 */
export function gradeOf(marks: readonly Mark[]): Grade | "X" | null {
  if (marks.includes("fail")) return "X";
  if (marks.includes(null) || marks.every((m) => m === "na")) return null;
  const defects = marks.filter((m) => m === "defect").length;
  return defects === 0 ? "A" : defects <= 2 ? "B" : "C";
}
