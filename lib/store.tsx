"use client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { get, set } from "idb-keyval";
import type { AppState, LineItem, Payment, Product, Sale, Purchase } from "@/types";
import { seedState } from "./seed";
import { lineTotals, today, uid } from "./calc";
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
      if (saved) { try { setState(JSON.parse(saved as string)); } catch { /* keep seed */ } }
      loaded.current = true; setReady(true);
    }).catch(() => { loaded.current = true; setReady(true); });
  }, []);
  useEffect(() => {
    if (loaded.current) set(KEY, JSON.stringify(state)).catch(() => {});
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
      }
      return next;
    });
  }, []);

  const recordSale: Store["recordSale"] = useCallback((input) => {
    const lt = lineTotals(input.items);
    const total = lt.total - input.discount;
    const customer = state.customers.find((c) => c.id === input.customerId);
    const sale: Sale = {
      id: uid(), invoiceNo: "INV-" + (1000 + state.sales.length + 1), date: today(),
      customerId: input.customerId, customerName: customer?.name ?? "Walk-in Customer",
      items: input.items, subtotal: lt.subtotal, discount: input.discount, tax: lt.tax, total,
      received: Math.min(input.received, total), balance: total - Math.min(input.received, total),
      cogs: lt.cogs, profit: total - lt.tax - lt.cogs, branchId: input.branchId,
      status: input.received >= total ? "completed" : input.received > 0 ? "partial" : "credit",
    };
    update((s) => {
      for (const item of input.items) {
        const p = s.products.find((x) => x.id === item.productId);
        if (p) { p.stock -= item.qty; s.stockMovements.unshift({ id: uid(), date: today(), productId: p.id, productName: p.name, type: "out", qty: -item.qty, balanceAfter: p.stock, note: "Sale " + sale.invoiceNo, warehouseId: p.warehouseId }); }
      }
      s.sales.unshift(sale);
      s.journal.unshift({ id: uid(), date: today(), memo: "Sale " + sale.invoiceNo, refId: sale.id, lines: [
        { account: "Cash in Hand", debit: sale.received, credit: 0 },
        { account: "Accounts Receivable", debit: sale.balance, credit: 0 },
        { account: "Sales Revenue", debit: 0, credit: sale.total },
      ]});
      return s;
    }, "create sale " + sale.invoiceNo);
    notify("Sale " + sale.invoiceNo + " saved");
    return sale;
  }, [state, update, notify]);

  const recordPurchase: Store["recordPurchase"] = useCallback((input) => {
    const lt = lineTotals(input.items);
    const total = lt.total + input.extraCost - input.discount;
    const supplier = state.suppliers.find((x) => x.id === input.supplierId);
    const purchase: Purchase = {
      id: uid(), invoiceNo: "PUR-" + (500 + state.purchases.length + 1), date: today(),
      supplierId: input.supplierId, supplierName: supplier?.name ?? "",
      items: input.items, subtotal: lt.subtotal, extraCost: input.extraCost, discount: input.discount,
      tax: lt.tax, total, paid: Math.min(input.paid, total), balance: total - Math.min(input.paid, total),
      branchId: input.branchId, status: input.paid >= total ? "completed" : input.paid > 0 ? "partial" : "credit",
    };
    update((s) => {
      for (const item of input.items) {
        const p = s.products.find((x) => x.id === item.productId);
        if (p) { p.stock += item.qty; p.purchasePrice = item.price; s.stockMovements.unshift({ id: uid(), date: today(), productId: p.id, productName: p.name, type: "in", qty: item.qty, balanceAfter: p.stock, note: "Purchase " + purchase.invoiceNo, warehouseId: p.warehouseId }); }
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
    update((s) => { s.payments.unshift({ ...p, id: uid(), date: p.date ?? today() }); return s; }, "payment " + p.partyName);
    notify("Payment recorded");
  }, [update, notify]);

  const adjustStock: Store["adjustStock"] = useCallback((productId, delta, type, note) => {
    update((s) => {
      const p = s.products.find((x) => x.id === productId);
      if (p) { p.stock += delta; s.stockMovements.unshift({ id: uid(), date: today(), productId, productName: p.name, type, qty: delta, balanceAfter: p.stock, note, warehouseId: p.warehouseId }); }
      return s;
    }, "stock " + type);
    notify("Stock updated");
  }, [update, notify]);

  const transferStock: Store["transferStock"] = useCallback((productId, qty, toWarehouseId) => {
    update((s) => {
      const p = s.products.find((x) => x.id === productId);
      if (p) { p.warehouseId = toWarehouseId; s.stockMovements.unshift({ id: uid(), date: today(), productId, productName: p.name, type: "transfer", qty, balanceAfter: p.stock, note: "Transfer to " + (s.warehouses.find((w) => w.id === toWarehouseId)?.name ?? toWarehouseId), warehouseId: toWarehouseId }); }
      return s;
    }, "stock transfer");
    notify("Stock transferred");
  }, [update, notify]);

  const returnSale = useCallback((saleId: string) => {
    update((s) => {
      const sale = s.sales.find((x) => x.id === saleId);
      if (sale && sale.status !== "returned") {
        sale.status = "returned";
        for (const item of sale.items) { const p = s.products.find((x) => x.id === item.productId); if (p) { p.stock += item.qty; s.stockMovements.unshift({ id: uid(), date: today(), productId: p.id, productName: p.name, type: "return", qty: item.qty, balanceAfter: p.stock, note: "Return " + sale.invoiceNo }); } }
        s.journal.unshift({ id: uid(), date: today(), memo: "Return " + sale.invoiceNo, refId: sale.id, lines: [{ account: "Sales Revenue", debit: sale.total, credit: 0 }, { account: "Cash in Hand", debit: 0, credit: sale.received }, { account: "Accounts Receivable", debit: 0, credit: sale.balance }] });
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
        for (const item of pur.items) { const p = s.products.find((x) => x.id === item.productId); if (p) { p.stock -= item.qty; s.stockMovements.unshift({ id: uid(), date: today(), productId: p.id, productName: p.name, type: "return", qty: -item.qty, balanceAfter: p.stock, note: "Purchase return " + pur.invoiceNo }); } }
      }
      return s;
    }, "return purchase");
    notify("Purchase returned");
  }, [update, notify]);

  const addProduct: Store["addProduct"] = useCallback((p) => {
    const product = { ...p, id: uid() };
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
