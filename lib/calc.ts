import type { AppState, LineItem } from "@/types";

export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
export const today = () => new Date().toISOString().slice(0, 10);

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
  const cashIn = sales.reduce((a, x) => a + x.received, 0) + s.payments.filter((p) => p.kind === "customer_in" || p.kind === "income").reduce((a, p) => a + p.amount, 0);
  const cashOut = purchases.reduce((a, x) => a + x.paid, 0) + s.payments.filter((p) => p.kind === "supplier_out").reduce((a, p) => a + p.amount, 0) + totalExpenses;
  return {
    totalSales, totalPurchases, grossProfit, netProfit: grossProfit - totalExpenses, totalExpenses,
    receivables, payables, cash: cashIn - cashOut,
    bank: s.accounts.filter((a) => a.type === "bank").reduce((a, x) => a + x.balance, 0),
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
export function downloadCSV(name: string, rows: (string | number)[][]) {
  const blob = new Blob(["\ufeff" + toCSV(rows)], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  URL.revokeObjectURL(a.href);
}
