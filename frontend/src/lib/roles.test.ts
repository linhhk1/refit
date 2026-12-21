import { describe, expect, it } from "vitest";
import { asRole, canSection, roleHome, rolesWith, SECTION_PERMS } from "./roles";

describe("roles", () => {
  it("sends each role to a page it may open", () => {
    expect(roleHome("admin")).toBe("/admin/listings");
    expect(roleHome("ops")).toBe("/admin/listings");
    expect(roleHome("inspector")).toBe("/admin/qc");
    expect(roleHome("courier")).toBe("/admin/orders");
    expect(roleHome("seller")).toBe("/partner");
    expect(roleHome("buyer")).toBe("/");
  });
  it("opens staff sections by permission", () => {
    expect(rolesWith(SECTION_PERMS.dispatch)).toEqual(["admin", "ops", "courier"]);
    expect(rolesWith(SECTION_PERMS.qc)).toEqual(["admin", "inspector"]);
    expect(rolesWith(SECTION_PERMS.users)).toEqual(["admin"]);
    expect(canSection("inspector", "dispatch")).toBe(false);
  });
  it("treats an unknown role as none", () => {
    expect(asRole("tech")).toBeNull();
    expect(asRole("courier")).toBe("courier");
  });
});
