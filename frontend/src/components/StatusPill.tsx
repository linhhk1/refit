import type { CSSProperties, ReactNode } from "react";
import type { StatusView, Tone } from "../lib/status";

type Props = (
  | { view: StatusView; tone?: never; children?: never }
  | { view?: never; tone: Tone; children: ReactNode }
) & { style?: CSSProperties };

/**
 * `.pill.st-*`. Pass a looked-up status, `<StatusPill view={LISTING_STATUS.seller[l.status]} />`,
 * or a tone and text, `<StatusPill tone="st-done">Miễn phí giao</StatusPill>`.
 */
export function StatusPill({ view, tone, children, style }: Props) {
  return <span className={`pill ${view ? view.tone : tone}`} style={style}>{view ? view.label : children}</span>;
}
