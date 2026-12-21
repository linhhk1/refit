import type { components } from "../../api/schema";
import { dayMonth } from "../../lib/format";

type Tem = components["schemas"]["TemOut"];
type ReturnWindow = components["schemas"]["ReturnWindow"];

/** A typed tem code as the API spells it: "rf ks 0170" and "rfks0170" both read RF-KS-0170. Null if it is not RF-XX-0000. */
export function normalizeCode(raw: string): string | null {
  const m = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").match(/^RF([A-Z]{2})(\d{4})$/);
  return m ? `RF-${m[1]}-${m[2]}` : null;
}

const DAY_MS = 86_400_000;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

export interface WindowDay {
  /** 13/12 */
  day: string;
  /** "Nay" for today, else the day of the month. */
  label: string;
  today: boolean;
}

/** The 7 days a buyer may file a return, from the day after delivery to `return_until`; today is `days_left` before the end. */
export function windowDays(w: ReturnWindow): WindowDay[] {
  const today = w.open ? addDays(w.return_until, -w.days_left) : null;
  return Array.from({ length: 7 }, (_, i) => {
    const iso = addDays(w.delivered_on, i + 1);
    const isToday = iso === today;
    return { day: dayMonth(iso), label: isToday ? "Nay" : String(Number(iso.slice(8))), today: isToday };
  });
}

export type StepState = "done" | "current" | "todo";
export interface Step {
  title: string;
  when: string;
  state: StepState;
}

type Steps = [string, string][];

/** Marks the first `done` steps done and the next one current. */
const mark = (steps: Steps, done: number): Step[] =>
  steps.map(([title, when], i) => ({ title, when, state: i < done ? "done" : i === done ? "current" : "todo" }));

/** The item's journey from inspection to the end of its return window, as the tem page's tracker shows it. */
export function journey(tem: Pick<Tem, "status" | "inspected_on" | "return_window" | "open_return_code">): { title: string; steps: Step[] } {
  const inspected = tem.inspected_on ? dayMonth(tem.inspected_on) : "";
  const listed: Steps = [
    ["Kiểm định và làm sạch", inspected],
    ["Chụp ảnh, dán tem, lên sàn", inspected],
  ];
  const w = tem.return_window;
  if (w) {
    const until = dayMonth(w.return_until);
    const steps: Steps = [
      ...listed,
      [`Đặt mua · đơn ${w.order_code}`, "Đã đặt hàng"],
      ["ReFit lấy hàng và giao", dayMonth(w.delivered_on)],
      ["Đổi trả 7 ngày", tem.open_return_code ? `Đang xem xét ${tem.open_return_code}` : `${dayMonth(w.delivered_on)} – ${until}`],
      ["Hoàn tất", w.open ? `Sau ${until}` : "Đã chuyển tiền cho người bán"],
    ];
    if (!w.open) return { title: "Đã giao đến bạn, hạn đổi trả đã kết thúc", steps: mark(steps, 5) };
    const title = tem.open_return_code ? "Đã giao đến bạn, yêu cầu đổi trả đang được xem xét" : "Đã giao đến bạn, đang trong hạn đổi trả";
    return { title, steps: mark(steps, 4) };
  }
  const buying: Steps = [
    ...listed,
    ["Đang bán", "Chờ người mua"],
    ["Bạn đặt mua", "Món được giữ khi đặt"],
    ["ReFit lấy hàng và giao", "Tận phòng bạn"],
    ["Đổi trả 7 ngày", "Tính từ ngày giao"],
  ];
  switch (tem.status) {
    case "live":
      return { title: "Đã kiểm định, đang chờ người mua", steps: mark(buying, 2) };
    case "sold": {
      const shipping: Steps = [...listed, ["Đặt mua", "Món đã được giữ"], ["ReFit lấy hàng và giao", "Tận phòng người mua"], ["Đổi trả 7 ngày", "Tính từ ngày giao"], ["Hoàn tất", "Sau 7 ngày đổi trả"]];
      return { title: "Đã có người mua, ReFit đang lấy hàng và giao", steps: mark(shipping, 3) };
    }
    case "returned":
      return { title: "Món đã đổi trả và trả về người bán", steps: mark(listed, 2) };
    case "withdrawn":
      return { title: "Người bán đã rút tin đăng", steps: mark(listed, 2) };
    default:
      return { title: "Đã kiểm định, chưa lên sàn", steps: mark(buying, 1) };
  }
}
