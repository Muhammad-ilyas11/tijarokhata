import { describe, it, expect } from "vitest";
import { assistantReply } from "@/lib/assistant";
import { seedState } from "@/lib/seed";
const s = seedState();
describe("assistant", () => {
  it("searches products and customers", () => {
    expect(assistantReply(s, "Basmati تلاش کرو", "ur").text).toContain("Basmati Rice");
    expect(assistantReply(s, "Haji Muhammad کا بقایا", "ur").text).toContain("Balance");
  });
  it("summary and low stock", () => {
    expect(assistantReply(s, "خلاصہ بتاؤ", "ur").text).toContain("Receivables");
    expect(assistantReply(s, "کم اسٹاک بتاؤ", "ur").text).toContain("Red Chilli");
  });
  it("adds entries by command", () => {
    expect(assistantReply(s, "نیا گاہک شامل کرو احمد خان 03001234567", "ur").action).toMatchObject({ kind: "addCustomer", name: "احمد خان" });
    expect(assistantReply(s, "خرچ 500 چائے", "ur").action).toMatchObject({ kind: "expense", amount: 500 });
    expect(assistantReply(s, "Haji Muhammad سے پانچ ہزار ملے", "ur").action).toMatchObject({ kind: "customerPayment", amount: 5000 });
    expect(assistantReply(s, "نیا سامان شامل کرو چینی قیمت 180 اسٹاک 50", "ur").action).toMatchObject({ kind: "addProduct", name: "چینی", price: 180, stock: 50 });
  });
  it("sale command matches product", () => {
    expect(assistantReply(s, "sell 2 Basmati Rice نقد", "en").action).toMatchObject({ kind: "sale", qty: 2 });
  });
});
