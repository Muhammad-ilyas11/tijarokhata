import type { AppState, LineItem, Product } from "@/types";

export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
export const today = () => new Date().toISOString().slice(0, 10);

/** Per-warehouse stock map, derived from total for legacy records. */
export function stockMap(p: Product): Record<string, number> {
  if (p.stockByWarehouse && Object.keys(p.stockByWarehouse).length) return { ...p.stockByWarehouse };
  return { [p.warehouseId]: p.stock };
}
export function warehouseStock(p: Product, warehouseId: string) { return stockMap(p)[warehouseId] ?? 0; }
/** Mutate product stock by delta in one warehouse, keeping total in sync. Returns applied delta (clamped so warehouse stock never goes negative when delta<0 and clamp=true). */
export function applyStock(p: Product, delta: number, warehouseId = p.warehouseId, clamp = false): number {
  const map = stockMap(p);
  let applied = delta;
  if (clamp && delta < 0) applied = -Math.min(-delta, Math.max(0, map[warehouseId] ?? 0));
  map[warehouseId] = (map[warehouseId] ?? 0) + applied;
  p.stockByWarehouse = map;
  p.stock = Object.values(map).reduce((a, v) => a + v, 0);
  // primary warehouse = largest holding
  const top = Object.entries(map).sort((a, b) => b[1] - a[1])[0];
  if (top) p.warehouseId = top[0];
  return applied;
}
export function weightedAvgCost(oldStock: number, oldCost: number, qty: number, unitCost: number) {
  if (qty <= 0) return oldCost;
  if (oldStock <= 0) return unitCost;
  return (oldStock * oldCost + qty * unitCost) / (oldStock + qty);
}
/** Next invoice number from a persisted counter, never reusing existing numbers. */
export function nextInvoiceNo(prefix: string, base: number, existing: string[], counter?: number) {
  const maxExisting = existing.reduce((m, no) => {
    const n = parseInt(no.replace(prefix, ""), 10);
    return Number.isFinite(n) ? Math.max(m, n) : m;
  }, base);
  const next = Math.max(maxExisting, counter ?? base) + 1;
  return { invoiceNo: prefix + next, counter: next };
}
/** Local PIN hash (device lock only; not a substitute for cloud auth). */
export function hashPin(pin: string) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  const str = "tijarokhata:" + pin;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}
const isBankMethod = (m: string) => /bank|card|wallet|transfer|online/i.test(m);

export function lineTotals(items: LineItem[]) {
  const subtotal = items.reduce((s, i) => s + i.qty * i.price - i.discount, 0);
  const tax = items.reduce((s, i) => s + ((i.qty * i.price - i.discount) * i.taxRate) / 100, 0);
  const cogs = items.reduce((s, i) => s + i.qty * i.cost, 0);
  const qty = items.reduce((s, i) => s + i.qty, 0);
  return { subtotal, tax, cogs, qty, total: subtotal + tax };
}

export function customerBalance(s: AppState, id: string) {
  const c = s.customers.find((x) => x.id === id);
  const bought = s.sales.filter((x) => x.customerId === id && x.status !== "returned").reduce((a, x) => a + x.total, 0);
  const paidAtSale = s.sales.filter((x) => x.customerId === id && x.status !== "returned").reduce((a, x) => a + x.received, 0);
  const paidLater = s.payments.filter((p) => p.kind === "customer_in" && p.partyId === id).reduce((a, p) => a + p.amount, 0);
  const opening = c?.openingBalance ?? 0;
  return { opening, bought, paid: paidAtSale + paidLater, balance: opening + bought - paidAtSale - paidLater };
}

export function supplierBalance(s: AppState, id: string) {
  const sup = s.suppliers.find((x) => x.id === id);
  const bought = s.purchases.filter((x) => x.supplierId === id && x.status !== "returned").reduce((a, x) => a + x.total, 0);
  const paidAt = s.purchases.filter((x) => x.supplierId === id && x.status !== "returned").reduce((a, x) => a + x.paid, 0);
  const paidLater = s.payments.filter((p) => p.kind === "supplier_out" && p.partyId === id).reduce((a, p) => a + p.amount, 0);
  const opening = sup?.openingBalance ?? 0;
  return { opening, bought, paid: paidAt + paidLater, balance: opening + bought - paidAt - paidLater };
}

export function dashboardStats(s: AppState) {
  const sales = s.sales.filter((x) => x.status !== "returned");
  const purchases = s.purchases.filter((x) => x.status !== "returned");
  const totalSales = sales.reduce((a, x) => a + x.total, 0);
  const totalPurchases = purchases.reduce((a, x) => a + x.total, 0);
  const grossProfit = sales.reduce((a, x) => a + x.profit, 0);
  const totalExpenses = s.expenses.reduce((a, x) => a + x.amount, 0);
  const receivables = s.customers.reduce((a, c) => a + Math.max(0, customerBalance(s, c.id).balance), 0);
  const payables = s.suppliers.reduce((a, c) => a + Math.max(0, supplierBalance(s, c.id).balance), 0);
  const otherIncome = s.payments.filter((p) => p.kind === "income").reduce((a, p) => a + p.amount, 0);
  const cashIn = sales.reduce((a, x) => a + x.received, 0) + s.payments.filter((p) => (p.kind === "customer_in" || p.kind === "income") && !isBankMethod(p.method)).reduce((a, p) => a + p.amount, 0);
  const cashOut = purchases.reduce((a, x) => a + x.paid, 0) + s.payments.filter((p) => p.kind === "supplier_out" && !isBankMethod(p.method)).reduce((a, p) => a + p.amount, 0) + totalExpenses;
  // Cash<->bank transfers adjust account balances directly; mirror the cash side here so BS does not double-count.
  const cashTransferAdj = s.journal.filter((j) => j.memo.startsWith("Transfer ")).flatMap((j) => j.lines)
    .filter((l) => l.account === "Cash in Hand").reduce((a, l) => a + l.debit - l.credit, 0);
  const bankPayments = s.payments.filter((p) => isBankMethod(p.method) && p.kind !== "transfer")
    .reduce((a, p) => a + ((p.kind === "customer_in" || p.kind === "income") ? p.amount : p.kind === "supplier_out" ? -p.amount : 0), 0);
  return {
    totalSales, totalPurchases, grossProfit, otherIncome, netProfit: grossProfit + otherIncome - totalExpenses, totalExpenses,
    receivables, payables, cash: cashIn - cashOut + cashTransferAdj,
    bank: s.accounts.filter((a) => a.type === "bank").reduce((a, x) => a + x.balance, 0) + bankPayments,
    products: s.products.length,
    lowStock: s.products.filter((p) => p.stock <= p.minStock),
    customers: s.customers.length, suppliers: s.suppliers.length,
    inventoryValue: s.products.reduce((a, p) => a + p.stock * p.purchasePrice, 0),
  };
}

export function fmtMoney(n: number, currency = "PKR", lang = "en") {
  try {
    return new Intl.NumberFormat(lang === "en" ? "en-PK" : lang === "ur" ? "ur-PK" : "ps-AF", {
      style: "currency", currency, maximumFractionDigits: 0,
    }).format(n);
  } catch { return `${currency} ${Math.round(n).toLocaleString()}`; }
}
export function fmtDate(d: string, lang = "en") {
  try { return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : lang === "ur" ? "ur-PK" : "ps-AF").format(new Date(d)); }
  catch { return d; }
}
export function toCSV(rows: (string | number)[][]) {
  return rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
}
/** Excel file (.xls, HTML table) that opens natively in Excel/Sheets with Urdu text intact. */
export function downloadExcel(name: string, rows: (string | number)[][]) {
  const esc = (c: string | number) => String(c).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table></body></html>`;
  const blob = new Blob(["\ufeff" + html], { type: "application/vnd.ms-excel;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name.replace(/\.csv$/i, "") + ".xls"; a.click();
  URL.revokeObjectURL(a.href);
}
export function downloadCSV(name: string, rows: (string | number)[][]) {
  const blob = new Blob(["\ufeff" + toCSV(rows)], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  URL.revokeObjectURL(a.href);
}
