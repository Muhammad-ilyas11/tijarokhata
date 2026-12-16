import { describe, it, expect } from "vitest";
import { parseSpokenNumber, voiceLangFor, normalizeDigits } from "@/lib/voice";

describe("voiceLangFor", () => {
  it("maps app language to recognition language", () => {
    expect(voiceLangFor("ur")).toBe("ur-PK");
    expect(voiceLangFor("ps")).toBe("ps-AF");
    expect(voiceLangFor("en")).toBe("en-US");
  });
});
describe("parseSpokenNumber", () => {
  it("parses digits in English, Urdu and Arabic scripts", () => {
    expect(parseSpokenNumber("5000")).toBe(5000);
    expect(parseSpokenNumber("5,000 روپے")).toBe(5000);
    expect(parseSpokenNumber("۵۰۰")).toBe(500);
    expect(normalizeDigits("١٢٣")).toBe("123");
  });
  it("parses Urdu number words", () => {
    expect(parseSpokenNumber("پانچ ہزار")).toBe(5000);
    expect(parseSpokenNumber("دو لاکھ پچاس ہزار")).toBe(250000);
    expect(parseSpokenNumber("تین سو پچاس")).toBe(350);
  });
  it("parses Pashto and English number words", () => {
    expect(parseSpokenNumber("پنځه زره")).toBe(5000);
    expect(parseSpokenNumber("پنځه زر")).toBe(5000);
    expect(parseSpokenNumber("two hundred fifty")).toBe(250);
  });
  it("returns null for non-numbers", () => {
    expect(parseSpokenNumber("احمد خان")).toBeNull();
  });
});
