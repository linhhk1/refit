import QRCode from "qrcode";
import { useMemo, type CSSProperties } from "react";

/** The URL a QR tem encodes, so a phone camera opens the item's Tem kiểm định QR page. */
export const temUrl = (code: string) => `${window.location.origin}/tem/${code}`;

type Props = ({ code: string; value?: never } | { value: string; code?: never }) & {
  size: number;
  label?: string;
  style?: CSSProperties;
};

/**
 * A real QR code drawn like the design's QR blocks: one path of 1×1 modules, a 1-module margin,
 * fill #0E1635, crisp edges. `code` encodes the tem URL; `value` encodes anything else.
 */
export function QrCode({ code, value, size, label, style }: Props) {
  const text = code !== undefined ? temUrl(code) : value;
  const { n, d } = useMemo(() => {
    const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
    let path = "";
    for (let r = 0; r < modules.size; r++)
      for (let c = 0; c < modules.size; c++) if (modules.get(r, c)) path += `M${c} ${r}h1v1h-1z`;
    return { n: modules.size, d: path };
  }, [text]);
  return (
    <svg width={size} height={size} viewBox={`-1 -1 ${n + 2} ${n + 2}`} role="img" aria-label={label ?? (code !== undefined ? `Mã QR của tem ${code}` : "Mã QR")} shapeRendering="crispEdges" style={style}><path d={d} fill="#0E1635"></path></svg>
  );
}
