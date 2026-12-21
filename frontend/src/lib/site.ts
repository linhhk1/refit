import type { components } from "../api/schema";

/** Contact details printed in the footer; pages that repeat them read them from here. */
export const HOTLINE = "0243 777 2026";
export const HOTLINE_TEL = `tel:${HOTLINE.replace(/\s/g, "")}`;
export const EMAIL = "hotro@refit.vn";
export const HOURS = "8:00–21:00 mỗi ngày";
export const OFFICE = "Văn phòng ReFit, 144 Xuân Thủy, Cầu Giấy, Hà Nội";

/** The backend's district key (`users.district`, `appointments.district`, order address). */
export type DistrictKey = components["schemas"]["District"];

/** The 8 Hà Nội districts ReFit serves, for inspection and delivery alike: backend key → printed name, in service-list order. */
export const DISTRICT_NAME = {
  caugiay: "Cầu Giấy",
  dongda: "Đống Đa",
  haibatrung: "Hai Bà Trưng",
  thanhxuan: "Thanh Xuân",
  namtuliem: "Nam Từ Liêm",
  bactuliem: "Bắc Từ Liêm",
  badinh: "Ba Đình",
  hadong: "Hà Đông",
} as const satisfies Record<DistrictKey, string>;
export type District = (typeof DISTRICT_NAME)[DistrictKey];
export const DISTRICTS = Object.values(DISTRICT_NAME) as readonly District[];
/** Printed name → backend key, for selects that show names and send keys. */
export const DISTRICT_KEY = Object.fromEntries(Object.entries(DISTRICT_NAME).map(([k, n]) => [n, k])) as Record<District, DistrictKey>;

/** Demo staff accounts the admin role switcher signs in as (backend seed; architecture.md "API"). */
export const DEMO_STAFF = [
  { login: "admin@refit.vn", name: "Đặng Hải Yến", role: "admin" },
  { login: "mai.trinh@refit.vn", name: "Trịnh Mai", role: "ops" },
  { login: "huy.le@refit.vn", name: "Lê Quang Huy", role: "inspector" },
  { login: "an.bui@refit.vn", name: "Bùi An", role: "courier" },
] as const;
export const DEMO_PASSWORD = "refit2026";
