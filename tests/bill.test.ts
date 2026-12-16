import { describe, it, expect } from "vitest";
import { parseBillCommand, applyBillActions, type BillState } from "@/lib/bill";
import { seedState } from "@/lib/seed";

const s = seedState();
const empty: BillState = { cart: [], discount: 0, received: 0, customerId: "" };
const fmt = (n: number) => `Rs ${n}`;
const run = (bill: BillState, cmd: string) =>
  applyBillActions(bill, parseBillCommand(cmd, s.products, s.customers), s.products, fmt, "ur");

describe("voice bill", () => {
  it("adds items by spoken qty and price (Urdu + English + alias)", () => {
    let r = run(empty, "2 Basmati Rice شامل کرو");
    expect(r.cart[0]).toMatchObject({ name: "Basmati Rice 25kg Bag", qty: 2, price: 9200 });
    r = run(r, "چاول ایک اور تیل 2 قیمت 2700");
    expect(r.cart.find((i) => i.name.includes("Rice"))?.qty).toBe(3);
    expect(r.cart.find((i) => i.name.includes("Oil"))).toMatchObject({ qty: 2, price: 2700 });
    r = run(empty, "add 3 sugar price 180");
    expect(r.cart[0]).toMatchObject({ name: "sugar", qty: 3, price: 180 });
    r = run(empty, "چینی پانچ کلو قیمت ایک سو اسی");
    expect(r.cart[0].qty).toBe(5);
  });
  it("removes and edits lines by voice", () => {
    let r = run(empty, "2 Basmati Rice اور 1 Cooking Oil");
    r = run(r, "تیل نکال دو");
    expect(r.cart).toHaveLength(1);
    r = run(r, "چاول مقدار تین کر دو");
    expect(r.cart[0].qty).toBe(3);
    r = run(r, "چاول قیمت 9000 کر دو");
    expect(r.cart[0].price).toBe(9000);
  });
  it("discount, received, customer, total, clear, save", () => {
    let r = run(empty, "1 Basmati Rice");
    r = run(r, "رعایت 200");
    expect(r.discount).toBe(200);
    r = run(r, "پانچ ہزار وصول");
    expect(r.received).toBe(5000);
    r = run(r, "گاہک Haji Muhammad");
    expect(r.customerId).toBe("cu1");
    expect(run(r, "کل کتنا ہوا").showTotal).toBe(true);
    expect(run(r, "بل محفوظ کرو").save).toBe(true);
    expect(run(r, "بل صاف کرو").cart).toHaveLength(0);
  });
  it("caps qty at stock and reports unknown", () => {
    const r = run(empty, "999 Basmati Rice");
    expect(r.cart).toHaveLength(0);
    expect(r.messages[0]).toContain("⚠");
  });
});
