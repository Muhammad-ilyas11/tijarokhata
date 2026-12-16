"use client";
import { useMemo, useState } from "react";
import { Download, Eye, Minus, Plus, RotateCcw, Search, Trash2, Truck } from "lucide-react";
import { useStore } from "@/lib/store";
import { downloadCSV, fmtDate, fmtMoney, lineTotals } from "@/lib/calc";
import { Badge, Btn, Card, Empty, Field, Input, Modal, Select, TableWrap } from "@/components/ui";
import type { LineItem, Product, Purchase } from "@/types";

const toneFor = (s: Purchase["status"]): "green" | "amber" | "red" | "slate" =>
  s === "completed" ? "green" : s === "partial" ? "amber" : s === "credit" ? "red" : "slate";

export default function Purchases() {
  const { state, t, notify, recordPurchase, returnPurchase } = useStore();
  const money = (n: number) => fmtMoney(n, state.settings.currency, state.settings.lang);
  const [search, setSearch] = useState("");
  const [histSearch, setHistSearch] = useState("");
  const [items, setItems] = useState<LineItem[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [extraCost, setExtraCost] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [paid, setPaid] = useState(0);
  const [view, setView] = useState<Purchase | null>(null);

  const branch = branchId || state.branches[0]?.id || "";
  const lt = useMemo(() => lineTotals(items), [items]);
  const total = Math.max(0, lt.total + extraCost - discount);
  const balance = Math.max(0, total - paid);

  const products = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.products
      .filter((p) => !q || [p.name, p.sku, p.barcode, p.category, p.brand].some((v) => v.toLowerCase().includes(q)))
      .slice(0, 24);
  }, [state.products, search]);

  const history = useMemo(() => {
    const q = histSearch.trim().toLowerCase();
    return state.purchases.filter((p) => !q || p.invoiceNo.toLowerCase().includes(q) || p.supplierName.toLowerCase().includes(q) || p.status.includes(q));
  }, [state.purchases, histSearch]);

  const addItem = (p: Product) => {
    const existing = items.find((i) => i.productId === p.id);
    if (existing) setItems(items.map((i) => (i.productId === p.id ? { ...i, qty: i.qty + 1 } : i)));
    else setItems([...items, { productId: p.id, name: p.name, qty: 1, price: p.purchasePrice, cost: p.purchasePrice, discount: 0, taxRate: p.taxRate }]);
  };

  const patchLine = (productId: string, patch: Partial<LineItem>) =>
    setItems(items.map((i) => (i.productId === productId ? { ...i, ...patch, ...(patch.price !== undefined ? { cost: patch.price } : {}) } : i)));

  const submit = () => {
    if (!supplierId) { notify("Please select a supplier"); return; }
    if (!branch) { notify("Please select a branch"); return; }
    if (items.length === 0) { notify("Add at least one product"); return; }
    const bad = items.find((i) => i.qty <= 0 || i.price < 0 || i.discount < 0 || i.discount > i.qty * i.price);
    if (bad) { notify(`Check quantity / price / discount for ${bad.name}`); return; }
    if (extraCost < 0 || discount < 0 || paid < 0) { notify("Amounts cannot be negative"); return; }
    if (discount > lt.total + extraCost) { notify("Discount cannot exceed the purchase total"); return; }
    const purchase = recordPurchase({ supplierId, items, extraCost, discount, paid, branchId: branch });
    setView(purchase);
    setItems([]); setExtraCost(0); setDiscount(0); setPaid(0); setSearch("");
  };

  const exportCSV = () => downloadCSV("purchases.csv", [
    ["Invoice", "Date", "Supplier", "Items", "Subtotal", "Extra Cost", "Discount", "Tax", "Total", "Paid", "Balance", "Status"],
    ...state.purchases.map((p) => [p.invoiceNo, p.date, p.supplierName, p.items.reduce((a, i) => a + i.qty, 0), p.subtotal, p.extraCost, p.discount, p.tax, p.total, p.paid, p.balance, p.status]),
  ]);

  const num = (v: string) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl"><Truck size={22} />{t("purchases")}</h2>
        <Btn variant="ghost" onClick={exportCSV}><Download size={16} />{t("exportCSV")}</Btn>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="space-y-3 lg:col-span-3">
          <h3 className="font-bold">{t("newPurchase")}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label={t("supplier")}>
              <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">— {t("supplier")} —</option>
                {state.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}{s.phone ? ` — ${s.phone}` : ""}{s.city ? ` — ${s.city}` : ""}</option>)}
              </Select>
            </Field>
            <Field label={t("branch")}>
              <Select value={branch} onChange={(e) => setBranchId(e.target.value)}>
                {state.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
          </div>
          {state.suppliers.length === 0 && <p className="text-sm text-amber-600 dark:text-amber-400">No suppliers yet — add one in the Suppliers section first.</p>}
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`${t("search")} ${t("products")}`} className="ps-9" />
          </div>
          {products.length === 0 ? <Empty text={t("noData")} /> : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {products.map((p) => (
                <button key={p.id} type="button" onClick={() => addItem(p)}
                  className="rounded-2xl border border-slate-200 p-3 text-start transition hover:border-emerald-400 hover:bg-emerald-50 dark:border-slate-700 dark:hover:bg-emerald-950">
                  <div className="truncate text-sm font-semibold">{p.name}</div>
                  <div className="truncate text-xs text-slate-400">{p.sku} · {p.category}</div>
                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{money(p.purchasePrice)}</span>
                    <Badge tone={p.stock <= p.minStock ? "amber" : "green"}>{t("stock")}: {p.stock}</Badge>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3 lg:col-span-2">
          <h3 className="font-bold">Purchase Items {items.length > 0 && <Badge tone="green">{lt.qty}</Badge>}</h3>
          {items.length === 0 ? <Empty text="No items yet — tap a product to add it" /> : (
            <div className="space-y-2">
              {items.map((i) => (
                <div key={i.productId} className="rounded-2xl border border-slate-100 p-2.5 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-sm font-semibold">{i.name}</span>
                    <span className="shrink-0 text-sm font-bold">{money(i.qty * i.price - i.discount)}</span>
                    <button type="button" aria-label={t("delete")} onClick={() => setItems(items.filter((x) => x.productId !== i.productId))}
                      className="shrink-0 rounded-full p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950"><Trash2 size={15} /></button>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    <Field label={t("qty")}>
                      <div className="flex items-center gap-1">
                        <button type="button" aria-label="-" className="rounded-lg border border-slate-200 p-1.5 dark:border-slate-700"
                          onClick={() => patchLine(i.productId, { qty: Math.max(1, i.qty - 1) })}><Minus size={13} /></button>
                        <Input voice={false} type="number" min={1} value={i.qty} className="px-1.5 text-center"
                          onChange={(e) => patchLine(i.productId, { qty: Math.max(0, num(e.target.value)) })} />
                        <button type="button" aria-label="+" className="rounded-lg border border-slate-200 p-1.5 dark:border-slate-700"
                          onClick={() => patchLine(i.productId, { qty: i.qty + 1 })}><Plus size={13} /></button>
                      </div>
                    </Field>
                    <Field label={t("purchasePrice")}>
                      <Input voice={false} type="number" min={0} value={i.price} className="px-1.5"
                        onChange={(e) => patchLine(i.productId, { price: Math.max(0, num(e.target.value)) })} />
                    </Field>
                    <Field label={t("discount")}>
                      <Input voice={false} type="number" min={0} value={i.discount} className="px-1.5"
                        onChange={(e) => patchLine(i.productId, { discount: Math.max(0, num(e.target.value)) })} />
                    </Field>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <Field label="Extra Cost"><Input type="number" min={0} value={extraCost} onChange={(e) => setExtraCost(Math.max(0, num(e.target.value)))} /></Field>
            <Field label={t("discount")}><Input type="number" min={0} value={discount} onChange={(e) => setDiscount(Math.max(0, num(e.target.value)))} /></Field>
            <Field label={t("paid")}><Input type="number" min={0} value={paid} onChange={(e) => setPaid(Math.max(0, num(e.target.value)))} /></Field>
          </div>
          <div className="space-y-1 border-t border-slate-100 pt-2 text-sm dark:border-slate-800">
            {([["Subtotal", lt.subtotal], [t("tax"), lt.tax], ["Extra Cost", extraCost], [t("discount"), -discount]] as [string, number][]).map(([label, v]) => (
              <div key={label} className="flex justify-between text-slate-500 dark:text-slate-400"><span>{label}</span><span>{money(v)}</span></div>
            ))}
            <div className="flex justify-between text-base font-bold"><span>{t("total")}</span><span>{money(total)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">{t("remaining")}</span><span className={balance > 0 ? "font-semibold text-red-500" : ""}>{money(balance)}</span></div>
          </div>
          <Btn onClick={submit} className="w-full justify-center py-3 text-base"><Truck size={18} />{t("newPurchase")}</Btn>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">Purchase History</h3>
        <div className="relative w-full sm:w-64">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input value={histSearch} onChange={(e) => setHistSearch(e.target.value)} placeholder={t("search")} className="ps-9" />
        </div>
      </div>
      {history.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
        <TableWrap>
          <thead><tr><th>{t("invoice")}</th><th>{t("date")}</th><th>{t("supplier")}</th><th>{t("total")}</th><th>{t("paid")}</th><th>{t("remaining")}</th><th>{t("status")}</th><th>{t("actions")}</th></tr></thead>
          <tbody>
            {history.map((p) => (
              <tr key={p.id}>
                <td className="font-semibold">{p.invoiceNo}</td>
                <td>{fmtDate(p.date, state.settings.lang)}</td>
                <td>{p.supplierName}</td>
                <td>{money(p.total)}</td><td>{money(p.paid)}</td>
                <td className={p.balance > 0 && p.status !== "returned" ? "font-semibold text-red-500" : ""}>{money(p.balance)}</td>
                <td><Badge tone={toneFor(p.status)}>{p.status}</Badge></td>
                <td>
                  <div className="flex gap-1">
                    <Btn variant="ghost" onClick={() => setView(p)}><Eye size={15} />{t("invoice")}</Btn>
                    {p.status !== "returned" && (
                      <Btn variant="danger" onClick={() => { if (window.confirm(`Return purchase ${p.invoiceNo}? Stock will be reduced.`)) returnPurchase(p.id); }}>
                        <RotateCcw size={15} />{t("returnSale")}
                      </Btn>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      <Modal open={view !== null} title={view ? `${t("invoice")} ${view.invoiceNo}` : t("invoice")} onClose={() => setView(null)}>
        {view && (
          <div className="space-y-3">
            <div className="text-sm">{fmtDate(view.date, state.settings.lang)} · {view.supplierName} <Badge tone={toneFor(view.status)}>{view.status}</Badge></div>
            <TableWrap>
              <thead><tr><th>{t("products")}</th><th>{t("qty")}</th><th>{t("purchasePrice")}</th><th>{t("discount")}</th><th>{t("total")}</th></tr></thead>
              <tbody>
                {view.items.map((i, idx) => (
                  <tr key={idx}><td>{i.name}</td><td>{i.qty}</td><td>{money(i.price)}</td><td>{money(i.discount)}</td><td>{money(i.qty * i.price - i.discount)}</td></tr>
                ))}
              </tbody>
            </TableWrap>
            <div className="ms-auto w-full max-w-xs space-y-1 text-sm">
              {([["Subtotal", view.subtotal], ["Extra Cost", view.extraCost], [t("discount"), -view.discount], [t("tax"), view.tax]] as [string, number][]).map(([label, v]) => (
                <div key={label} className="flex justify-between text-slate-500 dark:text-slate-400"><span>{label}</span><span>{money(v)}</span></div>
              ))}
              <div className="flex justify-between border-t border-slate-100 pt-1 text-base font-bold dark:border-slate-800"><span>{t("total")}</span><span>{money(view.total)}</span></div>
              <div className="flex justify-between"><span>{t("paid")}</span><span>{money(view.paid)}</span></div>
              <div className="flex justify-between"><span>{t("remaining")}</span><span className={view.balance > 0 ? "font-semibold text-red-500" : ""}>{money(view.balance)}</span></div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
