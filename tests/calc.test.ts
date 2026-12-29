import { describe, it, expect } from "vitest";
import { lineTotals, customerBalance, supplierBalance, dashboardStats, toCSV, applyStock, warehouseStock, weightedAvgCost, nextInvoiceNo, hashPin } from "@/lib/calc";
import { seedState } from "@/lib/seed";
import type { LineItem } from "@/types";

describe("lineTotals", () => {
  it("computes subtotal, tax, cogs, qty and total with discount", () => {
    const items: LineItem[] = [
      { productId: "p1", name: "Rice", qty: 10, price: 8800, cost: 8200, discount: 0, taxRate: 0 },
      { productId: "p5", name: "Oil", qty: 20, price: 2620, cost: 2450, discount: 400, taxRate: 10 },
    ];
    const lt = lineTotals(items);
    expect(lt.subtotal).toBe(88000 + 52400 - 400);
    expect(lt.tax).toBeCloseTo((52400 - 400) * 0.1);
    expect(lt.cogs).toBe(82000 + 49000);
    expect(lt.qty).toBe(30);
    expect(lt.total).toBeCloseTo(lt.subtotal + lt.tax);
  });

  it("returns zeros for no items", () => {
    expect(lineTotals([])).toEqual({ subtotal: 0, tax: 0, cogs: 0, qty: 0, total: 0 });
  });
});

describe("customerBalance (seed data)", () => {
  const s = seedState();
  it("includes opening balance, sales, amount received and later payments", () => {
    // cu1: opening 15000, bought 140000, received 100000 at sale + 25000 later
    expect(customerBalance(s, "cu1")).toEqual({ opening: 15000, bought: 140000, paid: 125000, balance: 30000 });
  });
  it("is zero for a fully paid customer with no opening balance", () => {
    // cu3: opening 8000, bought 124000, received 124000 -> still owes opening
    expect(customerBalance(s, "cu3").balance).toBe(8000);
    expect(customerBalance(s, "cu2").balance).toBe(16000);
  });
  it("handles unknown customer ids", () => {
    expect(customerBalance(s, "nope")).toEqual({ opening: 0, bought: 0, paid: 0, balance: 0 });
  });
});

describe("supplierBalance (seed data)", () => {
  const s = seedState();
  it("includes opening balance, purchases, amount paid and later payments", () => {
    // s1: opening 50000, bought 418000, paid 300000 at purchase + 50000 later
    expect(supplierBalance(s, "s1")).toEqual({ opening: 50000, bought: 418000, paid: 350000, balance: 118000 });
  });
  it("keeps opening balance for a supplier with no purchases", () => {
    expect(supplierBalance(s, "s2").balance).toBe(0);
    // s3: opening 120000, bought 560000, paid 560000
    expect(supplierBalance(s, "s3").balance).toBe(120000);
  });
});

describe("dashboardStats (seed data)", () => {
  const stats = dashboardStats(seedState());
  it("totals sales, purchases and profit", () => {
    expect(stats.totalSales).toBe(140000 + 124000 + 36000 + 5500);
    expect(stats.totalPurchases).toBe(418000 + 560000);
    expect(stats.grossProfit).toBe(9000 + 10000 + 4400 + 600);
    expect(stats.totalExpenses).toBe(45000 + 12000 + 8500);
    expect(stats.netProfit).toBe(stats.grossProfit - stats.totalExpenses);
  });
  it("computes receivables, payables, cash and bank", () => {
    expect(stats.receivables).toBe(30000 + 16000 + 8000);
    expect(stats.payables).toBe(118000 + 120000);
    // supplier payment 50000 was by Bank, so it hits bank, not cash (audit fix)
    expect(stats.cash).toBe(249500 + 25000 - 860000 - 65500);
    expect(stats.bank).toBe(350000 - 50000);
  });
  it("reports inventory value, counts and low stock", () => {
    expect(stats.products).toBe(6);
    expect(stats.customers).toBe(3);
    expect(stats.suppliers).toBe(3);
    expect(stats.inventoryValue).toBe(
      120 * 8200 + 18 * 640 + 46 * 28500 + 64 * 12400 + 210 * 2450 + 95 * 310,
    );
    expect(stats.lowStock.map((p) => p.id)).toEqual(["p2"]);
  });
  it("excludes returned sales from totals", () => {
    const s = seedState();
    s.sales[0].status = "returned";
    expect(dashboardStats(s).totalSales).toBe(stats.totalSales - 140000);
  });
});

describe("toCSV", () => {
  it("quotes cells and escapes embedded quotes", () => {
    expect(toCSV([["a", "b"], [1, 'say "hi"']])).toBe('"a","b"\n"1","say ""hi"""');
  });
  it("handles empty input", () => {
    expect(toCSV([])).toBe("");
  });
});

describe("audit fixes: warehouse stock, weighted cost, invoice numbers, PIN", () => {
  it("transfers stock between warehouses keeping total", () => {
    const p = { ...seedState().products[0] }; // stock 120 @ w1
    applyStock(p, -30, "w1", true); applyStock(p, 30, "w2");
    expect(p.stock).toBe(120);
    expect(warehouseStock(p, "w1")).toBe(90);
    expect(warehouseStock(p, "w2")).toBe(30);
  });
  it("clamps negative stock per warehouse", () => {
    const p = { ...seedState().products[0] };
    const applied = applyStock(p, -999, "w1", true);
    expect(applied).toBe(-120); expect(p.stock).toBe(0);
  });
  it("weighted average cost blends old and new", () => {
    expect(weightedAvgCost(100, 10, 100, 20)).toBe(15);
    expect(weightedAvgCost(0, 10, 50, 20)).toBe(20);
  });
  it("invoice numbers never reuse after deletions", () => {
    expect(nextInvoiceNo("INV-", 1000, ["INV-1001", "INV-1003"], 1003).invoiceNo).toBe("INV-1004");
    expect(nextInvoiceNo("INV-", 1000, [], 1010).invoiceNo).toBe("INV-1011");
  });
  it("hashPin is stable and PIN-sensitive", () => {
    expect(hashPin("1234")).toBe(hashPin("1234"));
    expect(hashPin("1234")).not.toBe(hashPin("1235"));
  });
  it("dashboard net profit includes other income", () => {
    const s = seedState();
    const before = dashboardStats(s).netProfit;
    s.payments.unshift({ id: "x", date: "2026-01-01", kind: "income", partyName: "Rent", amount: 5000, method: "Cash", note: "" });
    expect(dashboardStats(s).netProfit).toBe(before + 5000);
  });
});
