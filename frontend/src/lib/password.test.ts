import { expect, it } from "vitest";
import { passwordOk, passwordStrength } from "./password";

it("lights a second bar only for a password the backend accepts", () => {
  for (const [value, bars] of [["", 0], ["abc123", 0], ["chitoanchucaithoi", 1], ["refit2026", 2], ["refit2026moi", 3], ["refit-26", 3]] as const) {
    expect(passwordStrength(value).bars, value).toBe(bars);
    expect(passwordOk(value), value).toBe(bars >= 2);
  }
});
