import { describe, it, expect } from "vitest";
import { parseBillText } from "@/lib/ocr";
import { seedState } from "@/lib/seed";

const s = seedState();

describe("bill photo OCR parser", () => {
  it("parses printed English bill: qty x price = amount, total/discount/received", () => {
    const p = parseBillText([
      "Qudrati Ahmad Foods",
      "Customer: Haji Muhammad",
      "Date: 16/12/2026",
      "Basmati Rice 2 x 9200 = 18400",
      "Cooking Oil 1 2700 2700",
      "Sugar 5kg 180 900",
      "Discount 200",
      "Total 21800",
      "Received 10000",
      "Balance 11800",
    ].join("\n"), s.products);
    expect(p.partyName).toContain("Haji");
    expect(p.items).toHaveLength(3);
    expect(p.items[0]).toMatchObject({ qty: 2, price: 9200, amount: 18400 });
    expect(p.items[0].productId).toBeTruthy(); // matched stock
    expect(p.items[2]).toMatchObject({ qty: 5, price: 180, amount: 900 });
    expect(p.discount).toBe(200);
    expect(p.total).toBe(21800);
    expect(p.received).toBe(10000);
    expect(p.balance).toBe(11800);
  });

  it("parses Urdu digits and Urdu total lines, qty+amount form", () => {
    const p = parseBillText("چاول ۲ ۱۸۴۰۰\nتیل ۱ ۲۷۰۰\nکل ۲۱۱۰۰", s.products);
    expect(p.items).toHaveLength(2);
    expect(p.items[0]).toMatchObject({ qty: 2, price: 9200, amount: 18400 });
    expect(p.total).toBe(21100);
  });

  it("single amount line and derived total; skips phone/header lines", () => {
    const p = parseBillText("Invoice No 1234\nPhone 03001234567\nItem Qty Rate Amount\nTea 850\nSoap 3 120 360", s.products);
    expect(p.items.map((i) => i.name)).toEqual(["Tea", "Soap"]);
    expect(p.items[1]).toMatchObject({ qty: 3, price: 120, amount: 360 });
    expect(p.total).toBe(1210);
  });
});
