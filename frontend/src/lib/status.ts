import type { components } from "../api/schema";
// Vietnamese labels and pill tones for every workflow status, one table per enum (architecture.md).
// The backend sends canonical values; where the design words a state differently for staff, sellers
// and buyers, the table has one column per audience. Labels marked "inferred" have no wording in the
// final designs.

import type { Role } from "./roles";

/** A `.pill` class: refit.css has st-wait/prep/ship/done/red; styles/app.css adds st-bad and st-off. */
export type Tone = "st-wait" | "st-prep" | "st-ship" | "st-done" | "st-red" | "st-bad" | "st-off";

export interface StatusView {
  label: string;
  tone: Tone;
}

const v = (label: string, tone: Tone): StatusView => ({ label, tone });

// ---------- Listings ----------

export type ListingStatus = "submitted" | "inspected" | "live" | "sold" | "returned" | "refused" | "withdrawn";

export const LISTING_STATUS: Record<"staff" | "seller" | "buyer", Record<ListingStatus, StatusView>> = {
  // Admin listings table and the Kiểm định queue.
  staff: {
    submitted: v("Chờ kiểm định", "st-prep"),
    inspected: v("Chờ đồng ý phí", "st-prep"),
    live: v("Đang bán", "st-wait"),
    sold: v("Đã bán", "st-done"),
    returned: v("Đổi trả · trả về người bán", "st-bad"), // inferred
    refused: v("Không đạt", "st-bad"),
    withdrawn: v("Đã rút tin", "st-off"),
  },
  // Kênh người bán. "Đã nhận tiền" is the payout's state, not the listing's: see PAYOUT_STATUS.
  seller: {
    submitted: v("Chờ kiểm định", "st-prep"),
    inspected: v("Chờ bạn đồng ý phí", "st-ship"),
    live: v("Đang bán", "st-wait"),
    sold: v("Đã bán · chờ hết hạn đổi trả", "st-prep"),
    returned: v("Người mua đã trả lại", "st-bad"), // inferred
    refused: v("Không đạt", "st-bad"),
    withdrawn: v("Đã rút tin", "st-off"),
  },
  // Tem kiểm định QR page and listing pages. A delivered item reads "Đã giao dd/mm" on the page.
  buyer: {
    submitted: v("Chờ kiểm định", "st-prep"), // inferred
    inspected: v("Sắp lên sàn", "st-prep"), // inferred
    live: v("Đang bán", "st-wait"),
    sold: v("Đã bán", "st-done"),
    returned: v("Ngừng bán", "st-off"), // inferred
    refused: v("Không đạt kiểm định", "st-off"), // inferred
    withdrawn: v("Ngừng bán", "st-off"), // inferred
  },
};

/** The seller's listing tracker, in order (Partner). */
export const LISTING_STEPS = ["Kiểm định", "Đồng ý phí", "Đang bán", "Đã bán", "Nhận tiền"] as const;

// ---------- Grades ----------

export type Grade = "A" | "B" | "C";

/** `.stamp.gA|gB|gC`, the grade's name and the line the grade explainer prints. */
export const GRADE: Record<Grade, { stamp: `g${Grade}`; name: string; text: string }> = {
  A: { stamp: "gA", name: "Gần như mới", text: "Không có lỗi nào được ghi nhận về ngoại hình lẫn công năng." },
  B: { stamp: "gB", name: "Có vết dùng nhẹ", text: "Dùng ổn định, có 1–2 vết xước hoặc ố nhẹ bề mặt đã chụp rõ trong ảnh." },
  C: { stamp: "gC", name: "Còn dùng tốt, có lỗi nhỏ", text: "Kết cấu chắc chắn, có vết trầy hoặc lỗi chức năng nhỏ được ghi cụ thể trên tem và trong ảnh." },
};

// ---------- Appointments ----------

export type AppointmentStatus = "new" | "confirmed" | "done" | "cancelled";

export const APPOINTMENT_STATUS: Record<"staff" | "seller", Record<AppointmentStatus, StatusView>> = {
  staff: {
    new: v("Mới", "st-wait"),
    confirmed: v("Đã xác nhận", "st-ship"),
    done: v("Đã kiểm định", "st-done"),
    cancelled: v("Đã hủy", "st-off"),
  },
  seller: {
    new: v("Chờ ReFit xác nhận lịch", "st-wait"), // inferred
    confirmed: v("Đã xác nhận lịch hẹn", "st-ship"), // inferred
    done: v("Đã kiểm định", "st-done"),
    cancelled: v("Đã hủy lịch", "st-off"), // inferred
  },
};

/** The three inspection and delivery slots. */
export const SLOTS = ["8:00–11:00", "13:00–16:00", "18:00–21:00"] as const;

// ---------- Orders ----------

export type OrderStatus = "pending" | "picking" | "delivering" | "delivered" | "cancelled";

/** Same words for staff and buyer. Staff selects use the long "Đang lấy hàng từ người bán" too. */
export const ORDER_STATUS: Record<OrderStatus, StatusView> = {
  pending: v("Chờ xác nhận", "st-wait"),
  picking: v("Đang lấy hàng từ người bán", "st-wait"),
  delivering: v("Đang giao", "st-ship"),
  delivered: v("Đã giao", "st-done"),
  cancelled: v("Đã hủy", "st-off"),
};

/** Derived, never stored: delivered, the 7-day window is over and no return is open. */
export const ORDER_COMPLETED: StatusView = v("Hoàn tất", "st-done");

/** The buyer's and staff's order tracker, in order. */
export const ORDER_STEPS: readonly OrderStatus[] = ["pending", "picking", "delivering", "delivered"];

// ---------- Payouts ----------

export type PayoutStatus = "held" | "paid" | "cancelled";

export const PAYOUT_STATUS: Record<PayoutStatus, StatusView> = {
  held: v("Chờ hết 7 ngày", "st-prep"),
  paid: v("Đã chuyển", "st-done"),
  cancelled: v("Hủy do đổi trả", "st-bad"),
};

/** A held payout whose release day has come: ReFit transfers it within 24 h. */
export const PAYOUT_DUE: StatusView = v("Chờ chuyển", "st-wait");

// ---------- Returns (7-day hidden-defect returns) ----------

export type ReturnStatus = components["schemas"]["ReturnStatus"];
export type ReturnResolution = "refund" | "swap";
export type ReturnIssue = components["schemas"]["ReturnIssue"];
export type ReturnRejectReason = "on_tem" | "over_7_days" | "not_hidden";

export const RETURN_STATUS: Record<ReturnStatus, StatusView> = {
  new: v("Đang xem xét", "st-wait"),
  accepted: v("Chấp nhận", "st-done"),
  refunded: v("Đã xử lý xong", "st-done"),
  rejected: v("Từ chối", "st-prep"),
};

export const RETURN_RESOLUTION: Record<ReturnResolution, StatusView> = {
  refund: v("Chấp nhận · Đã hoàn tiền", "st-done"),
  swap: v("Chấp nhận · Đã đổi món", "st-done"),
};

/** An accepted return whose resolution is not chosen yet: Giao vận still has to collect the item. */
export const RETURN_PICKUP: StatusView = v("Chấp nhận · Chờ Giao vận lấy lại", "st-prep");

/** One pill for a return: accepted waits for Giao vận to collect the item; refunded is done, by refund or swap. */
export function returnView(status: ReturnStatus, resolution: ReturnResolution | null | undefined): StatusView {
  if (status === "refunded") return RETURN_RESOLUTION[resolution ?? "refund"];
  if (status === "accepted") return RETURN_PICKUP;
  return RETURN_STATUS[status];
}

export const RETURN_ISSUE: Record<ReturnIssue, string> = {
  khung_nut: "Khung nứt, gãy",
  moi_mot: "Mối mọt",
  oc_long: "Ốc long không siết lại được",
  chan_gap: "Chân gấp không khóa được",
  den_dien: "Đèn hoặc phần điện không sáng",
  ngan_keo: "Ngăn kéo kẹt ray, không kéo ra được",
  khac: "Lỗi ẩn khác",
};
export const issueText = (issues: readonly ReturnIssue[]) => issues.map((i) => RETURN_ISSUE[i]).join("; ");

export const RETURN_REJECT_REASON: Record<ReturnRejectReason, string> = {
  on_tem: "Lỗi đã ghi nhận trên tem hoặc thấy rõ trong ảnh",
  over_7_days: "Quá 7 ngày kể từ ngày giao hàng",
  not_hidden: "Không phải lỗi ẩn (hư hại sau khi nhận, hao mòn thường hoặc đổi ý)",
};

// ---------- Roles ----------

/** As the pages print them: "Đặng Hải Yến · Quản trị". */
export const ROLE_LABEL: Record<Role, string> = {
  buyer: "Người mua",
  seller: "Người bán",
  admin: "Quản trị",
  ops: "Vận hành",
  inspector: "Kiểm định viên",
  courier: "Giao vận",
};
