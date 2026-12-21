import { describe, expect, it } from "vitest";
import { journey, normalizeCode, windowDays } from "./tem";

describe("normalizeCode", () => {
  it("reads a tem code typed with odd spacing, case or no dashes", () => {
    expect(normalizeCode("  rf-ks-0170 ")).toBe("RF-KS-0170");
    expect(normalizeCode("rf ks 0170")).toBe("RF-KS-0170");
    expect(normalizeCode("rfgx0236")).toBe("RF-GX-0236");
  });
  it("returns null for anything that is not RF-XX-0000", () => {
    expect(normalizeCode("")).toBeNull();
    expect(normalizeCode("LH-2412-02")).toBeNull();
    expect(normalizeCode("RF-BL10-0142")).toBeNull();
  });
});

const WINDOW = { order_code: "RF2426", delivered_on: "2026-12-12", return_until: "2026-12-19", days_left: 6, open: true };

describe("windowDays", () => {
  it("lists the 7 days after delivery and marks today", () => {
    const days = windowDays(WINDOW);
    expect(days.map((d) => d.label)).toEqual(["Nay", "14", "15", "16", "17", "18", "19"]);
    expect(days.filter((d) => d.today)).toHaveLength(1);
    expect(days[0]).toMatchObject({ day: "13/12", today: true });
  });
  it("crosses a month end", () => {
    const days = windowDays({ ...WINDOW, delivered_on: "2026-12-28", return_until: "2027-01-04", days_left: 0 });
    expect(days.map((d) => d.label)).toEqual(["29", "30", "31", "1", "2", "3", "Nay"]);
  });
  it("marks no day once the window has closed", () => {
    expect(windowDays({ ...WINDOW, days_left: 0, open: false }).some((d) => d.today)).toBe(false);
  });
});

const states = (steps: ReturnType<typeof journey>["steps"]) => steps.map((s) => s.state);

describe("journey", () => {
  it("shows a live item waiting for a buyer", () => {
    const j = journey({ status: "live", inspected_on: "2026-12-04", return_window: null, open_return_code: null });
    expect(j.title).toBe("Đã kiểm định, đang chờ người mua");
    expect(states(j.steps)).toEqual(["done", "done", "current", "todo", "todo", "todo"]);
  });
  it("shows a delivered item inside its return window", () => {
    const j = journey({ status: "sold", inspected_on: "2026-12-05", return_window: WINDOW, open_return_code: null });
    expect(j.title).toBe("Đã giao đến bạn, đang trong hạn đổi trả");
    expect(states(j.steps)).toEqual(["done", "done", "done", "done", "current", "todo"]);
    expect(j.steps[2]!.title).toBe("Đặt mua · đơn RF2426");
    expect(j.steps[4]!.when).toBe("12/12 – 19/12");
  });
  it("names the open return on the return step", () => {
    const j = journey({ status: "sold", inspected_on: "2026-12-05", return_window: WINDOW, open_return_code: "DT-1053" });
    expect(j.title).toBe("Đã giao đến bạn, yêu cầu đổi trả đang được xem xét");
    expect(j.steps[4]!.when).toBe("Đang xem xét DT-1053");
  });
  it("completes once the window has closed", () => {
    const j = journey({ status: "sold", inspected_on: "2026-12-05", return_window: { ...WINDOW, days_left: 0, open: false }, open_return_code: null });
    expect(j.title).toBe("Đã giao đến bạn, hạn đổi trả đã kết thúc");
    expect(states(j.steps)).toEqual(["done", "done", "done", "done", "done", "current"]);
  });
  it("shows a sold item still on its way", () => {
    const j = journey({ status: "sold", inspected_on: "2026-12-05", return_window: null, open_return_code: null });
    expect(states(j.steps)).toEqual(["done", "done", "done", "current", "todo", "todo"]);
  });
});
