import type { components } from "../api/schema";

type PhotoSlot = components["schemas"]["PhotoSlot"];

const NAME: Record<PhotoSlot, string> = { overview: "Toàn cảnh", front: "Mặt trước", defect: "Cận lỗi đã ghi nhận", label: "Nhãn và kích thước" };

/** The name of one ReFit photo; a close-up of an item without defects shows a detail, not a defect. */
export const photoName = (slot: PhotoSlot | undefined, hasDefects: boolean) => (slot === undefined ? "Ảnh ReFit" : slot === "defect" && !hasDefects ? "Cận chi tiết" : NAME[slot]);

/** The close-up of the recorded defects, if there is one. `slots` says what each of `ids` shows. */
export const defectPhoto = (ids: readonly string[], slots: readonly PhotoSlot[], hasDefects: boolean): string | undefined => (hasDefects ? ids[slots.indexOf("defect")] : undefined);
