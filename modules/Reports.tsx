"use client";
import React, { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { fmtMoney, fmtDate, customerBalance, supplierBalance, dashboardStats, downloadCSV, downloadExcel } from "@/lib/calc";
import { Card, Btn, Select, Field, Badge, Empty, TableWrap } from "@/components/ui";
import { Printer, Download } from "lucide-react";

type Period = "daily" | "weekly" | "monthly" | "yearly";
type ReportId =
  | "sales" | "purchases" | "pl" | "inventory" | "customerLedgers" | "supplierLedgers"
  | "receivables" | "payables" | "expenses" | "cashflow" | "productPerformance" | "branchPerformance";

const REPORTS: { id: ReportId; label: string; period?: boolean }[] = [
  { id: "sales", label: "Sales", period: true }, { id: "purchases", label: "Purchases", period: true },
  { id: "pl", label: "Profit & Loss" }, { id: "inventory", label: "Inventory" },
  { id: "customerLedgers", label: "Customer Ledgers" }, { id: "supplierLedgers", label: "Supplier Ledgers" },
  { id: "receivables", label: "Receivables" }, { id: "payables", label: "Payables" },
  { id: "expenses", label: "Expenses", period: true }, { id: "cashflow", label: "Cash Flow" },
  { id: "productPerformance", label: "Product Performance" }, { id: "branchPerformance", label: "Branch Performance" },
];

function periodKey(date: string, period: Period): string {
  const d = new Date(date + "T00:00:00");
  if (period === "daily") return date;
  if (period === "monthly") return date.slice(0, 7);
  if (period === "yearly") return date.slice(0, 4);
  // ISO week (Mon-start)
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - day + 3);
  const firstThu = new Date(Date.UTC(x.getUTCFullYear(), 0, 4));
  const fday = (firstThu.getUTCDay() + 6) % 7; firstThu.setUTCDate(firstThu.getUTCDate() - fday + 3);
  const week = 1 + Math.round((x.getTime() - firstThu.getTime()) / (7 * 86400000));
  return `${x.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

interface Built { headers: string[]; rows: (string | number)[][]; moneyCols: number[]; totals?: (string | number)[]; }

export default function Reports() {
  const { state, t } = useStore();
  const [report, setReport] = useState<ReportId>("sales");
  const [period, setPeriod] = useState<Period>("monthly");
  const cur = state.settings.currency, lang = state.settings.lang;
  const m = (n: number) => fmtMoney(n, cur, lang);
  const meta = REPORTS.find((r) => r.id === report)!;

  const built = useMemo<Built>(() => {
    const s = state, stats = dashboardStats(s);
    const sum = (rows: (string | number)[][], col: number) => rows.reduce((a, r) => a + (typeof r[col] === "number" ? (r[col] as number) : 0), 0);
    switch (report) {
      case "sales": case "purchases": {
        const isSales = report === "sales";
        const src = isSales ? s.sales.filter((x) => x.status !== "returned") : s.purchases.filter((x) => x.status !== "returned");
        const map = new Map<string, { count: number; total: number; settled: number; balance: number; profit: number }>();
        src.forEach((x) => {
          const k = periodKey(x.date, period);
          const g = map.get(k) ?? { count: 0, total: 0, settled: 0, balance: 0, profit: 0 };
          g.count++; g.total += x.total; g.balance += x.balance;
          g.settled += isSales ? (x as typeof s.sales[number]).received : (x as typeof s.purchases[number]).paid;
          if (isSales) g.profit += (x as typeof s.sales[number]).profit;
          map.set(k, g);
        });
        const rows = [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]))
          .map(([k, g]) => isSales ? [k, g.count, g.total, g.settled, g.balance, g.profit] : [k, g.count, g.total, g.settled, g.balance]);
        return {
          headers: isSales ? ["Period", "Invoices", "Total", "Received", "Balance", "Gross Profit"] : ["Period", "Invoices", "Total", "Paid", "Balance"],
          rows, moneyCols: isSales ? [2, 3, 4, 5] : [2, 3, 4],
          totals: isSales ? ["Total", sum(rows, 1), sum(rows, 2), sum(rows, 3), sum(rows, 4), sum(rows, 5)] : ["Total", sum(rows, 1), sum(rows, 2), sum(rows, 3), sum(rows, 4)],
        };
      }
      case "pl": {
        const revenue = s.sales.filter((x) => x.status !== "returned").reduce((a, x) => a + (x.total - x.tax), 0);
        const cogs = s.sales.filter((x) => x.status !== "returned").reduce((a, x) => a + x.cogs, 0);
        const other = s.payments.filter((p) => p.kind === "income").reduce((a, p) => a + p.amount, 0);
        const byCat = new Map<string, number>();
        s.expenses.forEach((e) => byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount));
        const rows: (string | number)[][] = [["Sales Revenue", revenue], ["Cost of Goods Sold", -cogs], ["Gross Profit", revenue - cogs], ["Other Income", other],
          ...[...byCat.entries()].map(([c, v]) => ["Expense — " + c, -v] as (string | number)[])];
        return { headers: ["Item", "Amount"], rows, moneyCols: [1], totals: ["Net Profit", revenue - cogs + other - stats.totalExpenses] };
      }
      case "inventory": {
        const rows = s.products.map((p) => [p.name, p.sku, p.category, s.warehouses.find((w) => w.id === p.warehouseId)?.name ?? "—", p.stock, p.purchasePrice, p.stock * p.purchasePrice, p.stock <= p.minStock ? "Low" : "OK"]);
        return { headers: ["Product", "SKU", "Category", "Warehouse", "Stock", "Purchase Price", "Stock Value", "Status"], rows, moneyCols: [5, 6], totals: ["Total", "", "", "", sum(rows, 4), "", sum(rows, 6), ""] };
      }
      case "customerLedgers": case "receivables": {
        const all = s.customers.map((c) => ({ c, b: customerBalance(s, c.id) }));
        const list = report === "receivables" ? all.filter((x) => x.b.balance > 0).sort((a, b) => b.b.balance - a.b.balance) : all;
        const rows = list.map(({ c, b }) => [c.name, c.phone, c.city, b.opening, b.bought, b.paid, b.balance]);
        return { headers: ["Customer", "Phone", "City", "Opening", "Bought", "Paid", "Balance"], rows, moneyCols: [3, 4, 5, 6], totals: ["Total", "", "", sum(rows, 3), sum(rows, 4), sum(rows, 5), sum(rows, 6)] };
      }
      case "supplierLedgers": case "payables": {
        const all = s.suppliers.map((c) => ({ c, b: supplierBalance(s, c.id) }));
        const list = report === "payables" ? all.filter((x) => x.b.balance > 0).sort((a, b) => b.b.balance - a.b.balance) : all;
        const rows = list.map(({ c, b }) => [c.name, c.phone, c.city, b.opening, b.bought, b.paid, b.balance]);
        return { headers: ["Supplier", "Phone", "City", "Opening", "Purchased", "Paid", "Balance"], rows, moneyCols: [3, 4, 5, 6], totals: ["Total", "", "", sum(rows, 3), sum(rows, 4), sum(rows, 5), sum(rows, 6)] };
      }
      case "expenses": {
        const map = new Map<string, { count: number; total: number }>();
        s.expenses.forEach((e) => { const k = periodKey(e.date, period) + " · " + e.category; const g = map.get(k) ?? { count: 0, total: 0 }; g.count++; g.total += e.amount; map.set(k, g); });
        const rows = [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([k, g]) => [k, g.count, g.total]);
        return { headers: ["Period · Category", "Entries", "Amount"], rows, moneyCols: [2], totals: ["Total", sum(rows, 1), sum(rows, 2)] };
      }
      case "cashflow": {
        const rows: (string | number)[][] = [
          ["Cash received from sales", s.sales.filter((x) => x.status !== "returned").reduce((a, x) => a + x.received, 0)],
          ["Customer payments received", s.payments.filter((p) => p.kind === "customer_in").reduce((a, p) => a + p.amount, 0)],
          ["Other income", s.payments.filter((p) => p.kind === "income").reduce((a, p) => a + p.amount, 0)],
          ["Paid for purchases", -s.purchases.filter((x) => x.status !== "returned").reduce((a, x) => a + x.paid, 0)],
          ["Supplier payments", -s.payments.filter((p) => p.kind === "supplier_out").reduce((a, p) => a + p.amount, 0)],
          ["Expenses paid", -stats.totalExpenses],
        ];
        return { headers: ["Item", "Amount"], rows, moneyCols: [1], totals: ["Net Cash Flow", sum(rows, 1)] };
      }
      case "productPerformance": {
        const map = new Map<string, { name: string; qty: number; revenue: number; profit: number }>();
        s.sales.filter((x) => x.status !== "returned").forEach((sale) => sale.items.forEach((i) => {
          const g = map.get(i.productId) ?? { name: i.name, qty: 0, revenue: 0, profit: 0 };
          const rev = i.qty * i.price - i.discount;
          g.qty += i.qty; g.revenue += rev; g.profit += rev - i.qty * i.cost; map.set(i.productId, g);
        }));
        const rows = [...map.values()].sort((a, b) => b.revenue - a.revenue).map((g) => [g.name, g.qty, g.revenue, g.profit, g.revenue ? Math.round((g.profit / g.revenue) * 100) + "%" : "—"]);
        return { headers: ["Product", "Qty Sold", "Revenue", "Gross Profit", "Margin"], rows, moneyCols: [2, 3], totals: ["Total", sum(rows, 1), sum(rows, 2), sum(rows, 3), ""] };
      }
      case "branchPerformance": {
        const rows = s.branches.map((b) => {
          const sales = s.sales.filter((x) => x.branchId === b.id && x.status !== "returned");
          const purchases = s.purchases.filter((x) => x.branchId === b.id && x.status !== "returned");
          const whIds = s.warehouses.filter((w) => w.branchId === b.id).map((w) => w.id);
          const stock = s.products.filter((p) => whIds.includes(p.warehouseId)).reduce((a, p) => a + p.stock * p.purchasePrice, 0);
          return [b.name, b.city, sales.length, sales.reduce((a, x) => a + x.total, 0), purchases.reduce((a, x) => a + x.total, 0), sales.reduce((a, x) => a + x.profit, 0), stock];
        });
        return { headers: ["Branch", "City", "Invoices", "Sales", "Purchases", "Gross Profit", "Stock Value"], rows, moneyCols: [3, 4, 5, 6], totals: ["Consolidated", "", sum(rows, 2), sum(rows, 3), sum(rows, 4), sum(rows, 5), sum(rows, 6)] };
      }
    }
  }, [state, report, period]);

  const title = meta.label + (meta.period ? ` (${period})` : "");
  const cell = (v: string | number, col: number) =>
    typeof v === "number" && built.moneyCols.includes(col) ? m(v) : String(v);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold sm:text-xl">{t("reports")}</h2>
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={() => downloadCSV(`report-${report}${meta.period ? "-" + period : ""}.csv`, [built.headers, ...built.rows, ...(built.totals ? [built.totals] : [])])}><Download size={16} />{t("exportCSV")}</Btn>
          <Btn variant="ghost" onClick={() => downloadExcel(`report-${report}${meta.period ? "-" + period : ""}`, [built.headers, ...built.rows, ...(built.totals ? [built.totals] : [])])}><Download size={16} />Excel</Btn>
          <Btn variant="ghost" onClick={() => window.print()}><Printer size={16} />{t("print")}</Btn>
        </div>
      </div>

      <Card>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("reports")}>
            <Select value={report} onChange={(e) => setReport(e.target.value as ReportId)}>
              {REPORTS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </Select>
          </Field>
          {meta.period && (
            <Field label="Period">
              <Select value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
                <option value="daily">Daily</option><option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option><option value="yearly">Yearly</option>
              </Select>
            </Field>)}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {REPORTS.map((r) => (
            <button key={r.id} onClick={() => setReport(r.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${report === r.id ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"}`}>{r.label}</button>))}
        </div>
      </Card>

      <div className="flex items-center gap-2">
        <h3 className="font-bold">{title}</h3>
        <Badge>{state.business.name}</Badge>
        <span className="text-xs text-slate-400">{fmtDate(new Date().toISOString().slice(0, 10), lang)}</span>
      </div>

      {built.rows.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
        <TableWrap>
          <thead><tr>{built.headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {built.rows.map((r, i) => (
              <tr key={i}>{r.map((v, c) => (
                <td key={c} className={c === 0 ? "font-medium" : ""}>
                  {v === "Low" ? <Badge tone="red">Low</Badge> : v === "OK" ? <Badge tone="green">OK</Badge> : cell(v, c)}
                </td>))}
              </tr>))}
            {built.totals && (
              <tr className="bg-slate-50 font-bold dark:bg-slate-800/60">
                {built.totals.map((v, c) => <td key={c}>{cell(v, c)}</td>)}
              </tr>)}
          </tbody>
        </TableWrap>)}
    </div>
  );
}
