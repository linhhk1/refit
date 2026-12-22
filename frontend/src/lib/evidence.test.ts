import { describe, expect, it } from "vitest";
import { addEvidence, evidenceFull } from "./evidence";

const file = (name: string, type: string, mb = 1) => Object.defineProperty(new File([], name, { type }), "size", { value: mb * 1024 * 1024 });
const photo = (name: string, mb?: number) => file(name, "image/jpeg", mb);
const video = (name: string, mb?: number) => file(name, "video/mp4", mb);
const names = (r: { files: File[] }) => r.files.map((f) => f.name);

describe("addEvidence", () => {
  it("takes up to 3 photos", () => {
    const r = addEvidence([photo("1")], [photo("2"), photo("3"), photo("4")]);
    expect(names(r)).toEqual(["1", "2", "3"]);
    expect(r.error).toContain("tối đa 3 ảnh hoặc 1 video");
    expect(evidenceFull(r.files)).toBe(true);
  });

  it("takes one video alone, never beside a photo", () => {
    expect(addEvidence([], [video("v")])).toMatchObject({ error: "" });
    expect(names(addEvidence([], [video("v"), video("w")]))).toEqual(["v"]);
    expect(names(addEvidence([video("v")], [photo("1")]))).toEqual(["v"]);
    expect(names(addEvidence([photo("1")], [video("v")]))).toEqual(["1"]);
  });

  it("refuses other types and oversized files but keeps the good ones", () => {
    expect(names(addEvidence([], [file("a.pdf", "application/pdf"), photo("1")]))).toEqual(["1"]);
    expect(addEvidence([], [photo("big", 9)])).toMatchObject({ files: [], error: expect.stringContaining("8 MB") });
    expect(addEvidence([], [video("big", 31)])).toMatchObject({ files: [], error: expect.stringContaining("30 MB") });
    expect(names(addEvidence([], [video("ok", 30)]))).toEqual(["ok"]);
  });
});
