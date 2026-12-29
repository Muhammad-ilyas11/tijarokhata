"use client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { get, set } from "idb-keyval";
import type { AppState, LineItem, Payment, Product, Sale, Purchase } from "@/types";
import { seedState } from "./seed";
import { applyStock, lineTotals, nextInvoiceNo, stockMap, today, uid, weightedAvgCost } from "./calc";
import { locales, dirFor } from "@/locales";

const KEY = "tijarokhata-state-v1";

interface Store {
  state: AppState; ready: boolean; toast: string;
  t: (k: string) => string;
  update: (fn: (s: AppState) => AppState, audit?: string) => void;
  notify: (msg: string) => void;
  recordSale: (input: { customerId?: string; items: LineItem[]; discount: number; received: number; branchId: string }) => Sale;
  recordPurchase: (input: { supplierId: string; items: LineItem[]; extraCost: number; discount: number; paid: number; branchId: string }) => Purchase;
  recordPayment: (p: Omit<Payment, "id" | "date"> & { date?: string }) => void;
  adjustStock: (productId: string, delta: number, type: "adjustment" | "damaged" | "expired" | "return" | "in" | "out", note: string) => void;
  transferStock: (productId: string, qty: number, toWarehouseId: string) => void;
  returnSale: (saleId: string) => void;
  returnPurchase: (purchaseId: string) => void;
  addProduct: (p: Omit<Product, "id">) => void;
  resetDemo: () => void;
  importState: (s: AppState) => void;
}
const Ctx = createContext<Store | null>(null);
export const useStore = () => { const c = useContext(Ctx); if (!c) throw new Error("store missing"); return c; };

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => seedState());
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState("");
  const loaded = useRef(false);

  useEffect(() => {
    get(KEY).then((saved) => {
      if (saved) {
        try {
          const parsed = JSON.parse(saved as string) as AppState;
          // migrate legacy records: per-warehouse stock + invoice counters
          parsed.products?.forEach((p) => { if (!p.stockByWarehouse) p.stockByWarehouse = stockMap(p); });
          parsed.counters = parsed.counters ?? {
            sale: Math.max(1000, ...(parsed.sales ?? []).map((x) => parseInt(x.invoiceNo.replace("INV-", ""), 10) || 1000)),
            purchase: Math.max(500, ...(parsed.purchases ?? []).map((x) => parseInt(x.invoiceNo.replace("PUR-", ""), 10) || 500)),
          };
          setState(parsed);
        } catch { setToast("Saved data could not be read — sample data shown. Restore your JSON backup from Settings."); }
      }
      loaded.current = true; setReady(true);
    }).catch(() => { loaded.current = true; setReady(true); });
  }, []);
  useEffect(() => {
    if (loaded.current) set(KEY, JSON.stringify(state)).catch(() => setToast("⚠ Could not save on this device — download a backup from Settings."));
    document.documentElement.lang = state.settings.lang;
    document.documentElement.dir = dirFor(state.settings.lang);
    document.documentElement.classList.toggle("dark", state.settings.theme === "dark");
  }, [state]);

  const notify = useCallback((msg: string) => { setToast(msg); setTimeout(() => setToast(""), 3200); }, []);
  const t = useCallback((k: string) => locales[state.settings.lang][k] ?? locales.en[k] ?? k, [state.settings.lang]);

  const update = useCallback((fn: (s: AppState) => AppState, audit?: string) => {
    setState((prev) => {
      const next = fn(structuredClone(prev));
      if (audit) {
        next.audit.unshift({ id: uid(), date: today(), user: "Owner", action: audit, entity: "app", detail: audit });
        next.syncQueue.unshift({ id: uid(), date: today(), entity: "app", action: audit, status: "pending" });
        next.syncQueue = next.syncQueue.slice(0, 200);
        // generate low-stock notifications (deduped by product+day)
        for (const p of next.products) {
          if (p.stock <= p.minStock && !next.notifications.some((n) => n.date === today() && n.body.includes(p.name))) {
            next.notifications.unshift({ id: uid(), date: today(), title: "Low stock", body: `${p.name} — ${p.stock} ${p.unit} left`, read: false });
          }
        }
        next.notifications = next.notifications.slice(0, 50);
      }
      return next;
    });
  }, []);

  const recordSale: Store["recordSale"] = useCallback((input) => {
    // sanitize: positive qty/price, qty capped at available stock (aggregate per product)
    const wanted = new Map<string, number>();
    const items = input.items.map((i) => {
      const p = state.products.find((x) => x.id === i.productId);
      const already = wanted.get(i.productId) ?? 0;
      const cap = p ? Math.max(0, p.stock - already) : Math.max(0, i.qty);
      const qty = Math.max(0, Math.min(Math.max(0, i.qty), cap));
      wanted.set(i.productId, already + qty);
      return { ...i, qty, price: Math.max(0, i.price), discount: Math.max(0, Math.min(i.discount, i.qty * Math.max(0, i.price))) };
    }).filter((i) => i.qty > 0);
    const lt = lineTotals(items);
    const discount = Math.max(0, Math.min(input.discount, lt.total));
    const total = lt.total - discount;
    const received = Math.max(0, Math.min(input.received, total));
    const customer = state.customers.find((c) => c.id === input.customerId);
    const inv = nextInvoiceNo("INV-", 1000, state.sales.map((x) => x.invoiceNo), state.counters?.sale);
    const sale: Sale = {
      id: uid(), invoiceNo: inv.invoiceNo, date: today(),
      customerId: input.customerId, customerName: customer?.name ?? "Walk-in Customer",
      items, subtotal: lt.subtotal, discount, tax: lt.tax, total,
      received, balance: total - received,
      cogs: lt.cogs, profit: total - lt.tax - lt.cogs, branchId: input.branchId,
      status: received >= total ? "completed" : received > 0 ? "partial" : "credit",
    };
    update((s) => {
      s.counters = { sale: inv.counter, purchase: s.counters?.purchase ?? 500 };
      for (const item of items) {
        const p = s.products.find((x) => x.id === item.productId);
        if (p) { const wid = p.warehouseId; applyStock(p, -item.qty, wid); s.stockMovements.unshift({ id: uid(), date: today(), productId: p.id, productName: p.name, type: "out", qty: -item.qty, balanceAfter: p.stock, note: "Sale " + sale.invoiceNo, warehouseId: wid }); }
      }
      s.sales.unshift(sale);
      s.journal.unshift({ id: uid(), date: today(), memo: "Sale " + sale.invoiceNo, refId: sale.id, lines: [
        { account: "Cash in Hand", debit: sale.received, credit: 0 },
        { account: "Accounts Receivable", debit: sale.balance, credit: 0 },
        { account: "Sales Revenue", debit: 0, credit: sale.total - sale.tax },
        ...(sale.tax > 0 ? [{ account: "Tax Payable", debit: 0, credit: sale.tax }] : []),
        { account: "Cost of Goods Sold", debit: sale.cogs, credit: 0 },
        { account: "Inventory Asset", debit: 0, credit: sale.cogs },
      ]});
      return s;
    }, "create sale " + sale.invoiceNo);
    notify("Sale " + sale.invoiceNo + " saved");
    return sale;
  }, [state, update, notify]);

  const recordPurchase: Store["recordPurchase"] = useCallback((input) => {
    const items = input.items.filter((i) => i.qty > 0).map((i) => ({ ...i, price: Math.max(0, i.price), discount: Math.max(0, i.discount) }));
    const lt = lineTotals(items);
    const extraCost = Math.max(0, input.extraCost);
    const discount = Math.max(0, Math.min(input.discount, lt.total + extraCost));
    const total = lt.total + extraCost - discount;
    const paid = Math.max(0, Math.min(input.paid, total));
    const supplier = state.suppliers.find((x) => x.id === input.supplierId);
    const inv = nextInvoiceNo("PUR-", 500, state.purchases.map((x) => x.invoiceNo), state.counters?.purchase);
    const purchase: Purchase = {
      id: uid(), invoiceNo: inv.invoiceNo, date: today(),
      supplierId: input.supplierId, supplierName: supplier?.name ?? "",
      items, subtotal: lt.subtotal, extraCost, discount,
      tax: lt.tax, total, paid, balance: total - paid,
      branchId: input.branchId, status: paid >= total ? "completed" : paid > 0 ? "partial" : "credit",
    };
    update((s) => {
      s.counters = { sale: s.counters?.sale ?? 1000, purchase: inv.counter };
      const goodsValue = items.reduce((a, i) => a + i.qty * i.price - i.discount, 0) || 1;
      for (const item of items) {
        const p = s.products.find((x) => x.id === item.productId);
        if (p) {
          // landed unit cost: price net of line discount + share of extra cost/discount
          const share = (item.qty * item.price - item.discount) / goodsValue;
          const unitCost = item.qty > 0 ? (item.qty * item.price - item.discount + share * (extraCost - discount)) / item.qty : item.price;
          p.purchasePrice = weightedAvgCost(p.stock, p.purchasePrice, item.qty, Math.max(0, unitCost));
          const wid = p.warehouseId; applyStock(p, item.qty, wid);
          s.stockMovements.unshift({ id: uid(), date: today(), productId: p.id, productName: p.name, type: "in", qty: item.qty, balanceAfter: p.stock, note: "Purchase " + purchase.invoiceNo, warehouseId: wid });
        }
      }
      s.purchases.unshift(purchase);
      s.journal.unshift({ id: uid(), date: today(), memo: "Purchase " + purchase.invoiceNo, refId: purchase.id, lines: [
        { account: "Inventory Asset", debit: purchase.total, credit: 0 },
        { account: "Cash in Hand", debit: 0, credit: purchase.paid },
        { account: "Accounts Payable", debit: 0, credit: purchase.balance },
      ]});
      return s;
    }, "create purchase " + purchase.invoiceNo);
    notify("Purchase " + purchase.invoiceNo + " saved");
    return purchase;
  }, [state, update, notify]);

  const recordPayment: Store["recordPayment"] = useCallback((p) => {
    const amount = Math.max(0, p.amount);
    update((s) => {
      const pay = { ...p, amount, id: uid(), date: p.date ?? today() };
      s.payments.unshift(pay);
      const money = /bank|card|wallet|online/i.test(p.method) ? "Bank Account" : "Cash in Hand";
      const lines = p.kind === "customer_in"
        ? [{ account: money, debit: amount, credit: 0 }, { account: "Accounts Receivable", debit: 0, credit: amount }]
        : p.kind === "supplier_out"
          ? [{ account: "Accounts Payable", debit: amount, credit: 0 }, { account: money, debit: 0, credit: amount }]
          : p.kind === "income"
            ? [{ account: money, debit: amount, credit: 0 }, { account: "Other Income", debit: 0, credit: amount }]
            : p.kind === "expense"
              ? [{ account: "Expenses", debit: amount, credit: 0 }, { account: money, debit: 0, credit: amount }]
              : [];
      if (lines.length) s.journal.unshift({ id: uid(), date: pay.date, memo: `${p.kind} ${p.partyName}`, refId: pay.id, lines });
      return s;
    }, "payment " + p.partyName);
    notify("Payment recorded");
  }, [update, notify]);

  const adjustStock: Store["adjustStock"] = useCallback((productId, delta, type, note) => {
    update((s) => {
      const p = s.products.find((x) => x.id === productId);
      if (p) { const wid = p.warehouseId; const applied = applyStock(p, delta, wid, true); s.stockMovements.unshift({ id: uid(), date: today(), productId, productName: p.name, type, qty: applied, balanceAfter: p.stock, note, warehouseId: wid }); }
      return s;
    }, "stock " + type);
    notify("Stock updated");
  }, [update, notify]);

  const transferStock: Store["transferStock"] = useCallback((productId, qty, toWarehouseId) => {
    const prod = state.products.find((x) => x.id === productId);
    const moveQty = Math.max(0, Math.min(qty, prod?.stock ?? 0));
    if (!prod || moveQty <= 0) { notify("No stock to transfer"); return; }
    update((s) => {
      const p = s.products.find((x) => x.id === productId);
      if (p) {
        // source = warehouse (other than destination) holding the most stock
        const map = stockMap(p);
        const fromId = Object.entries(map).filter(([w]) => w !== toWarehouseId).sort((a, b) => b[1] - a[1])[0]?.[0] ?? p.warehouseId;
        const applied = -applyStock(p, -moveQty, fromId, true);
        if (applied > 0) {
          applyStock(p, applied, toWarehouseId);
          const toName = s.warehouses.find((w) => w.id === toWarehouseId)?.name ?? toWarehouseId;
          const fromName = s.warehouses.find((w) => w.id === fromId)?.name ?? fromId;
          s.stockMovements.unshift({ id: uid(), date: today(), productId, productName: p.name, type: "transfer", qty: applied, balanceAfter: p.stock, note: `Transfer ${fromName} → ${toName}`, warehouseId: toWarehouseId });
        }
      }
      return s;
    }, "stock transfer");
    notify("Stock transferred");
  }, [state, update, notify]);

  const returnSale = useCallback((saleId: string) => {
    update((s) => {
      const sale = s.sales.find((x) => x.id === saleId);
      if (sale && sale.status !== "returned") {
        sale.status = "returned";
        for (const item of sale.items) { const p = s.products.find((x) => x.id === item.productId); if (p) { const wid = p.warehouseId; applyStock(p, item.qty, wid); s.stockMovements.unshift({ id: uid(), date: today(), productId: p.id, productName: p.name, type: "return", qty: item.qty, balanceAfter: p.stock, note: "Return " + sale.invoiceNo, warehouseId: wid }); } }
        s.journal.unshift({ id: uid(), date: today(), memo: "Return " + sale.invoiceNo, refId: sale.id, lines: [
          { account: "Sales Revenue", debit: sale.total - sale.tax, credit: 0 },
          ...(sale.tax > 0 ? [{ account: "Tax Payable", debit: sale.tax, credit: 0 }] : []),
          { account: "Cash in Hand", debit: 0, credit: sale.received },
          { account: "Accounts Receivable", debit: 0, credit: sale.balance },
          { account: "Inventory Asset", debit: sale.cogs, credit: 0 },
          { account: "Cost of Goods Sold", debit: 0, credit: sale.cogs },
        ] });
      }
      return s;
    }, "return sale");
    notify("Sale returned, stock restored");
  }, [update, notify]);

  const returnPurchase = useCallback((purchaseId: string) => {
    update((s) => {
      const pur = s.purchases.find((x) => x.id === purchaseId);
      if (pur && pur.status !== "returned") {
        pur.status = "returned";
        for (const item of pur.items) { const p = s.products.find((x) => x.id === item.productId); if (p) { const wid = p.warehouseId; const applied = applyStock(p, -item.qty, wid, true); s.stockMovements.unshift({ id: uid(), date: today(), productId: p.id, productName: p.name, type: "return", qty: applied, balanceAfter: p.stock, note: "Purchase return " + pur.invoiceNo, warehouseId: wid }); } }
        s.journal.unshift({ id: uid(), date: today(), memo: "Purchase return " + pur.invoiceNo, refId: pur.id, lines: [
          { account: "Cash in Hand", debit: pur.paid, credit: 0 },
          { account: "Accounts Payable", debit: pur.balance, credit: 0 },
          { account: "Inventory Asset", debit: 0, credit: pur.total },
        ] });
      }
      return s;
    }, "return purchase");
    notify("Purchase returned");
  }, [update, notify]);

  const addProduct: Store["addProduct"] = useCallback((p) => {
    const product = { ...p, id: uid(), stockByWarehouse: p.stockByWarehouse ?? { [p.warehouseId]: p.stock } };
    update((s) => {
      s.products.unshift(product);
      if (product.stock > 0) s.stockMovements.unshift({ id: uid(), date: today(), productId: product.id, productName: product.name, type: "opening", qty: product.stock, balanceAfter: product.stock, note: "Opening stock", warehouseId: product.warehouseId });
      return s;
    }, "add product " + p.name);
    notify("Product added");
  }, [update, notify]);

  const resetDemo = useCallback(() => { const s = seedState(); s.onboarded = true; setState(s); notify("Sample data reset"); }, [notify]);
  const importState = useCallback((s: AppState) => { setState(s); notify("Data restored"); }, [notify]);

  const value = useMemo<Store>(() => ({ state, ready, toast, t, update, notify, recordSale, recordPurchase, recordPayment, adjustStock, transferStock, returnSale, returnPurchase, addProduct, resetDemo, importState }),
    [state, ready, toast, t, update, notify, recordSale, recordPurchase, recordPayment, adjustStock, transferStock, returnSale, returnPurchase, addProduct, resetDemo, importState]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
