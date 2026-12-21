import { describe, expect, it } from "vitest";
import { gradeOf } from "./qcGrade";

const ten = (...marks: Parameters<typeof gradeOf>[0]) => [...marks, ...Array(10 - marks.length).fill("pass")];

describe("gradeOf", () => {
  it("waits until every criterion is marked", () => {
    expect(gradeOf([...ten().slice(0, 9), null])).toBeNull();
  });

  it("grades by the defect count", () => {
    expect(gradeOf(ten())).toBe("A");
    expect(gradeOf(ten("defect", "defect"))).toBe("B");
    expect(gradeOf(ten("defect", "defect", "defect"))).toBe("C");
  });

  it("refuses once a criterion fails", () => {
    expect(gradeOf(ten("fail"))).toBe("X");
    expect(gradeOf([...ten("fail").slice(0, 9), null])).toBe("X");
  });

  it("counts na as marked but neither a pass nor a defect", () => {
    expect(gradeOf(ten("na"))).toBe("A");
    expect(gradeOf(ten("na", "defect"))).toBe("B");
    expect(gradeOf(ten("na", "na", "defect", "defect", "defect"))).toBe("C");
  });

  it("still refuses a fail next to na", () => {
    expect(gradeOf(ten("na", "fail"))).toBe("X");
  });

  it("gives no grade when every criterion is na", () => {
    expect(gradeOf(Array(10).fill("na"))).toBeNull();
  });
});
