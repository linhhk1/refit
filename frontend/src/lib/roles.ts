// Roles and permissions, mirroring the backend's Role and Perm (docs: architecture.md "Users").
// The API sends the role as a string; parse it with asRole() before deciding anything on it.

export const ROLES = ["buyer", "seller", "admin", "ops", "inspector", "courier"] as const;
export type Role = (typeof ROLES)[number];
export type StaffRole = Exclude<Role, "buyer" | "seller">;
export const STAFF_ROLES: readonly StaffRole[] = ["admin", "ops", "inspector", "courier"];

export type Perm = "staff" | "orders" | "appointments" | "inspect" | "listings" | "returns" | "delivery" | "accounts" | "partner";

const PERMS: Record<Role, readonly Perm[]> = {
  buyer: [],
  seller: ["partner"],
  admin: ["staff", "orders", "appointments", "inspect", "listings", "returns", "delivery", "accounts"],
  ops: ["staff", "orders", "appointments", "listings", "returns"],
  inspector: ["staff", "inspect"],
  courier: ["staff", "delivery"],
};

/** The staff sections and the permissions that open each; route guards and the admin tabs both read this. */
export const SECTION_PERMS = {
  /** Điều phối: /admin/listings, /admin/orders, /admin/appointments, /admin/returns. */
  dispatch: ["orders", "appointments", "listings", "returns", "delivery"],
  /** Kiểm định và tem QR: /admin/qc. */
  qc: ["inspect"],
  /** Tài khoản và phân quyền: /admin/users. */
  users: ["accounts"],
} as const satisfies Record<string, readonly Perm[]>;
export type Section = keyof typeof SECTION_PERMS;

export const canSection = (role: Role, section: Section) => canAny(role, SECTION_PERMS[section]);

export const can = (role: Role, perm: Perm) => PERMS[role].includes(perm);
export const canAny = (role: Role, perms: readonly Perm[]) => perms.some((p) => can(role, p));

/** The jobs in the staff permission matrix, each with the permission the API checks for it. */
export const STAFF_JOBS: readonly (readonly [string, Perm])[] = [
  ["Xác nhận đơn hàng", "orders"],
  ["Ghép combo", "listings"],
  ["Xác nhận lịch hẹn kiểm định", "appointments"],
  ["Kiểm định tại nhà, làm sạch, chụp ảnh", "inspect"],
  ["Ghi Lỗi đã ghi nhận, gửi phí, in Tem kiểm định QR", "inspect"],
  ["Lấy hàng tại nhà người bán, giao cho người mua", "delivery"],
  ["Thu hồi món đổi trả", "delivery"],
  ["Xử lý Đổi trả 7 ngày với lỗi ẩn", "returns"],
  ["Theo dõi chi trả cho người bán", "orders"],
  ["Quản lý tài khoản và phân quyền", "accounts"],
];

/** Every role that holds at least one of `perms`, for route guards. */
export const rolesWith = (perms: readonly Perm[]): readonly Role[] => ROLES.filter((r) => canAny(r, perms));

export function asRole(value: string | null | undefined): Role | null {
  return (ROLES as readonly string[]).includes(value ?? "") ? (value as Role) : null;
}

export const isStaff = (role: Role) => can(role, "staff");

/** Where each role lands after signing in, and where a refused page sends it. */
export function roleHome(role: Role): string {
  if (role === "seller") return "/partner";
  if (canAny(role, ["orders", "appointments", "listings", "returns"])) return "/admin/listings";
  if (can(role, "inspect")) return "/admin/qc";
  if (can(role, "delivery")) return "/admin/orders";
  return "/";
}
