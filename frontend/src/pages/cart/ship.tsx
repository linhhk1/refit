// Delivery as the buyer sees it: one Be motorbike trip per seller, a surcharge per bulky item, and the whole
// order free with a combo or from the threshold. Shared by the item pages, the cart and the account orders.
import type { components } from "../../api/schema";
import { vnd } from "../../lib/format";
import { BULKY_SURCHARGE } from "../../lib/size";

type Trip = components["schemas"]["TripOut"];
type FreeReason = components["schemas"]["FreeReason"];

export const shipHint = (from: number, threshold: number) =>
  `Phí giao tính riêng theo giá tham khảo Be (từ ${vnd(from)}), miễn phí với combo hoặc đơn từ ${vnd(threshold)}.`;

export const BULKY_NOTE = `Món cồng kềnh (trên 20 kg hoặc có cạnh trên 60 cm): phí giao cộng thêm ${vnd(BULKY_SURCHARGE)}.`;

export const SHIP_SOURCE = "Tính theo giá tham khảo xe máy Be; giao trong cùng quận tính 3 km.";

/** "Phí giao (2 chuyến)" once the trips are priced, "Phí giao hàng" before. */
export const shipLabel = (trips: number) => (trips ? `Phí giao (${trips} chuyến)` : "Phí giao hàng");

export const freeText = (reason: FreeReason, threshold: number) =>
  reason === "combo" ? "Miễn phí giao cả đơn vì có combo." : `Miễn phí giao cả đơn vì tạm tính từ ${vnd(threshold)}.`;

export const tripName = (t: Trip) => `Chuyến từ ${t.seller_district_name} (${t.km} km)`;

/** One row per trip, its bulky surcharge on its own row; amounts struck through when ReFit pays. */
export function TripList({ trips, free }: { trips: Trip[]; free: boolean }) {
  const amount = (n: number) => (free ? <s>{vnd(n)}</s> : vnd(n));
  const row = { display: "flex", justifyContent: "space-between", gap: "12px" } as const;
  return (
    <ul style={{ listStyle: "none", margin: "0", padding: "0", display: "flex", flexDirection: "column", gap: "4px", fontSize: "13px", color: "#2D354C" }}>
      {trips.map((t, i) => (
        <li key={i}>
          <div style={row}><span>{tripName(t)}</span><span className="num nw">{amount(t.fee - t.bulky_count * BULKY_SURCHARGE)}</span></div>
          {t.bulky_count > 0 && <div style={{ ...row, paddingLeft: "12px", color: "#4F5973" }}><span>Phụ phí cồng kềnh ({t.bulky_count} món)</span><span className="num nw">{amount(t.bulky_count * BULKY_SURCHARGE)}</span></div>}
        </li>
      ))}
    </ul>
  );
}
