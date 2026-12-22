import { describe, expect, it } from "vitest";
import { defectPhoto, photoName } from "./photos";

describe("ReFit photos", () => {
  it("names a photo by what it shows", () => {
    expect(photoName("label", true)).toBe("Nhãn và kích thước");
    expect(photoName("defect", true)).toBe("Cận lỗi đã ghi nhận");
    expect(photoName("defect", false)).toBe("Cận chi tiết");
  });
  it("finds the defect close-up wherever it sits", () => {
    expect(defectPhoto(["a", "b"], ["overview", "defect"], true)).toBe("b");
    expect(defectPhoto(["a", "b", "c"], ["overview", "front", "label"], true)).toBeUndefined();
    expect(defectPhoto(["a", "b"], ["overview", "defect"], false)).toBeUndefined();
  });
});
