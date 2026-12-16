"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Barcode, Download, Eye, Minus, Plus, Printer, RotateCcw, Search, Share2, ShoppingCart, Trash2, Mic, Square, MessageCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { downloadCSV, fmtDate, fmtMoney, lineTotals } from "@/lib/calc";
import { Badge, Btn, Card, Empty, Field, Input, Modal, Select, TableWrap } from "@/components/ui";
import type { LineItem, Product, Sale } from "@/types";
import { parseBillCommand, applyBillActions, type BillState } from "@/lib/bill";
import { voiceLangFor } from "@/lib/voice";
import BillPhoto, { type BillPhotoApply } from "@/components/BillPhoto";

const toneFor = (s: Sale["status"]): "green" | "amber" | "red" | "slate" =>
  s === "completed" ? "green" : s === "partial" ? "amber" : s === "credit" ? "red" : "slate";

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export default function Sales() {
  const { state, t, notify, recordSale, recordPurchase, recordPayment, returnSale } = useStore();
  const money = (n: number) => fmtMoney(n, state.settings.currency, state.settings.lang);
  const [search, setSearch] = useState("");
  const [barcode, setBarcode] = useState("");
  const [histSearch, setHistSearch] = useState("");
  const [cart, setCart] = useState<LineItem[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [discount, setDiscount] = useState(0);
  const [received, setReceived] = useState(0);
  const [invoice, setInvoice] = useState<Sale | null>(null);
  const [billCmd, setBillCmd] = useState("");
  const [billLog, setBillLog] = useState<string[]>([]);
  const [listening, setListening] = useState(false);
  const recRef = useRef<{ stop: () => void } | null>(null);

  const branch = branchId || state.branches[0]?.id || "";
  const lt = useMemo(() => lineTotals(cart), [cart]);
  const total = Math.max(0, lt.total - discount);
  const profit = total - lt.tax - lt.cogs;
  const balance = Math.max(0, total - received);
  const change = Math.max(0, received - total);

  const products = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.products
      .filter((p) => p.status === "active")
      .filter((p) => !q || [p.name, p.sku, p.barcode, p.category, p.brand].some((v) => v.toLowerCase().includes(q)))
      .slice(0, 24);
  }, [state.products, search]);

  const history = useMemo(() => {
    const q = histSearch.trim().toLowerCase();
    return state.sales.filter((s) => !q || s.invoiceNo.toLowerCase().includes(q) || s.customerName.toLowerCase().includes(q) || s.status.includes(q));
  }, [state.sales, histSearch]);

  const addToCart = (p: Product) => {
    const existing = cart.find((i) => i.productId === p.id);
    const nextQty = (existing?.qty ?? 0) + 1;
    if (p.stock <= 0) { notify(`⚠ ${p.name} is out of stock`); return; }
    if (nextQty > p.stock) { notify(`⚠ Only ${p.stock} × ${p.name} in stock — cannot sell more`); return; }
    if (existing) setCart(cart.map((i) => (i.productId === p.id ? { ...i, qty: nextQty } : i)));
    else setCart([...cart, { productId: p.id, name: p.name, qty: 1, price: p.retailPrice, cost: p.purchasePrice, discount: 0, taxRate: p.taxRate }]);
  };

  const scanBarcode = () => {
    const code = barcode.trim().toLowerCase();
    if (!code) return;
    const p = state.products.find((x) => x.barcode.toLowerCase() === code || x.sku.toLowerCase() === code);
    if (!p) { notify(`No product found for barcode/SKU "${barcode.trim()}"`); return; }
    addToCart(p);
    setBarcode("");
  };

  const patchLine = (productId: string, patch: Partial<LineItem>) => {
    const product = state.products.find((p) => p.id === productId);
    if (patch.qty !== undefined && product && patch.qty > product.stock) {
      notify(`⚠ Only ${product.stock} × ${product.name} in stock — quantity capped`);
      patch = { ...patch, qty: product.stock };
    }
    setCart(cart.map((i) => (i.productId === productId ? { ...i, ...patch } : i)));
  };

  const checkout = (override?: BillState) => {
    const cCart = override?.cart ?? cart;
    const cDiscount = override?.discount ?? discount;
    const cReceived = override?.received ?? received;
    const cCustomer = override?.customerId ?? customerId;
    const cLt = lineTotals(cCart);
    if (cCart.length === 0) { notify("Cart is empty — add a product first"); return; }
    if (!branch) { notify("Please select a branch"); return; }
    const over = cCart.find((i) => {
      const p = state.products.find((x) => x.id === i.productId);
      return i.qty <= 0 || (!!p && i.qty > p.stock);
    });
    if (over) { notify(`⚠ ${over.name}: quantity exceeds available stock`); return; }
    if (cDiscount < 0 || cDiscount > cLt.total) { notify("Discount cannot exceed the bill total"); return; }
    if (cReceived < 0) { notify("Received amount cannot be negative"); return; }
    const sale = recordSale({ customerId: cCustomer || undefined, items: cCart, discount: cDiscount, received: cReceived, branchId: branch });
    setInvoice(sale);
    setCart([]); setDiscount(0); setReceived(0); setSearch(""); setBarcode("");
  };



  // Bill photo (OCR) reviewed lines -> add/deduct bill or khata.
  const applyBillPhoto = (a: BillPhotoApply) => {
    const toLine = (i: BillPhotoApply["items"][number]): LineItem => {
      const p = i.productId ? state.products.find((x) => x.id === i.productId) : undefined;
      return { productId: p?.id ?? `custom-${i.name.toLowerCase().replace(/\s+/g, "-")}`, name: p?.name ?? i.name,
        qty: i.qty, price: i.price || p?.retailPrice || 0, cost: p?.purchasePrice ?? 0, discount: 0, taxRate: p?.taxRate ?? 0 };
    };
    if (a.mode === "cartAdd") {
      let next = [...cart];
      for (const item of a.items) {
        const line = toLine(item);
        const ex = next.find((x) => x.productId === line.productId || x.name.toLowerCase() === line.name.toLowerCase());
        const prod = state.products.find((x) => x.id === line.productId);
        const qty = (ex?.qty ?? 0) + line.qty;
        if (prod && qty > prod.stock) { notify(`⚠ ${prod.name}: stock ${prod.stock}`); continue; }
        next = ex ? next.map((x) => (x === ex ? { ...x, qty, price: line.price || x.price } : x)) : [...next, line];
      }
      setCart(next);
      if (a.discount) setDiscount(a.discount);
      if (a.received) setReceived(a.received);
      notify(`✅ ${a.items.length} · ${money(a.total)}`);
    } else if (a.mode === "cartDeduct") {
      let next = [...cart];
      for (const item of a.items) {
        const ex = next.find((x) => (item.productId && x.productId === item.productId) || x.name.toLowerCase().includes(item.name.toLowerCase()) || item.name.toLowerCase().includes(x.name.toLowerCase()));
        if (!ex) { notify(`⚠ ${item.name}`); continue; }
        const qty = ex.qty - item.qty;
        next = qty <= 0 ? next.filter((x) => x !== ex) : next.map((x) => (x === ex ? { ...x, qty } : x));
      }
      setCart(next);
      notify(`✅ ${money(a.total)}`);
    } else if (a.mode === "customerKhata") {
      const sale = recordSale({ customerId: a.partyId, items: a.items.map(toLine), discount: a.discount, received: a.received, branchId: branch });
      setInvoice(sale);
    } else if (a.mode === "supplierKhata") {
      recordPurchase({ supplierId: a.partyId, items: a.items.map(toLine), extraCost: 0, discount: a.discount, paid: a.received, branchId: branch });
    } else {
      const party = a.partyKind === "customer" ? state.customers.find((c) => c.id === a.partyId) : state.suppliers.find((c) => c.id === a.partyId);
      const amount = a.received || a.total;
      recordPayment({ kind: a.partyKind === "customer" ? "customer_in" : "supplier_out", partyId: a.partyId,
        partyName: party?.name ?? "", amount, method: "Cash", note: "Bill photo" });
    }
  };

  const speak = (text: string) => {
    try {
      const u = new SpeechSynthesisUtterance(text.replace(/[✅⚠🗑❓]/g, " "));
      u.lang = voiceLangFor(state.settings.lang);
      window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
    } catch { /* speech not available */ }
  };

  const applyBillText = (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    const actions = parseBillCommand(text, state.products, state.customers);
    const r = applyBillActions({ cart, discount, received, customerId }, actions, state.products, money, state.settings.lang);
    const newTotal = Math.max(0, lineTotals(r.cart).total - r.discount);
    const msgs = [...r.messages];
    if (r.showTotal || r.cart.length) msgs.push(`🧾 ${t("total")}: ${money(newTotal)} · ${t("remaining")}: ${money(Math.max(0, newTotal - r.received))}`);
    setCart(r.cart); setDiscount(r.discount); setReceived(r.received); setCustomerId(r.customerId);
    setBillLog((log) => [...msgs, ...log].slice(0, 6));
    setBillCmd("");
    speak(msgs.join(". "));
    if (r.save) checkout(r);
  };

  const toggleBillMic = () => {
    if (listening) { try { recRef.current?.stop(); } catch { /* noop */ } return; }
    const w = window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) { notify("آواز اس براؤزر میں نہیں چلتی — Chrome استعمال کریں / Voice needs Chrome"); return; }
    const rec = new Ctor();
    rec.lang = voiceLangFor(state.settings.lang);
    rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    rec.onresult = (e: any) => {
      let interim = "", final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) final += r[0].transcript; else interim += r[0].transcript;
      }
      if (interim) setBillCmd(interim);
      if (final) applyBillText(final);
    };
    rec.onerror = (e: any) => {
      setListening(false);
      if (e.error === "not-allowed" || e.error === "service-not-allowed") notify("مائیک کی اجازت نہیں ملی — Allow کریں / Microphone permission denied");
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    try { rec.start(); setListening(true); } catch { setListening(false); }
  };

  // Bill command handed over from the AI assistant.
  useEffect(() => {
    const take = () => {
      try {
        const pending = localStorage.getItem("tijarokhata-bill-command");
        if (pending) { localStorage.removeItem("tijarokhata-bill-command"); applyBillText(pending); }
      } catch { /* storage unavailable */ }
    };
    take();
    window.addEventListener("tijarokhata-bill", take);
    return () => window.removeEventListener("tijarokhata-bill", take);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const invoiceText = (s: Sale) => [
    state.business.name, state.business.address, state.business.phone, "",
    `${t("invoice")}: ${s.invoiceNo}`, `${t("date")}: ${fmtDate(s.date, state.settings.lang)}`,
    `${t("customer")}: ${s.customerName}`, "-".repeat(40),
    ...s.items.map((i) => `${i.name}  ${i.qty} × ${money(i.price)}${i.discount ? ` − ${money(i.discount)}` : ""}  =  ${money(i.qty * i.price - i.discount)}`),
    "-".repeat(40),
    `Subtotal: ${money(s.subtotal)}`, `${t("discount")}: ${money(s.discount)}`, `${t("tax")}: ${money(s.tax)}`,
    `${t("total")}: ${money(s.total)}`, `${t("received")}: ${money(s.received)}`, `${t("remaining")}: ${money(s.balance)}`,
    "", "Thank you for your business!",
  ].join("\n");

  const downloadInvoice = (s: Sale, kind: "txt" | "html") => {
    const content = kind === "txt"
      ? invoiceText(s)
      : `<!doctype html><html><head><meta charset="utf-8"><title>${esc(s.invoiceNo)}</title><style>body{font-family:sans-serif;max-width:640px;margin:24px auto}table{width:100%;border-collapse:collapse}td,th{padding:6px;border-bottom:1px solid #ddd;text-align:start}.r{text-align:end}</style></head><body><h2>${esc(state.business.name)}</h2><p>${esc(s.invoiceNo)} · ${esc(fmtDate(s.date, state.settings.lang))}<br>${esc(t("customer"))}: ${esc(s.customerName)}</p><table><tr><th>${esc(t("products"))}</th><th>${esc(t("qty"))}</th><th>${esc(t("price"))}</th><th class="r">${esc(t("total"))}</th></tr>${s.items.map((i) => `<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td>${esc(money(i.price))}</td><td class="r">${esc(money(i.qty * i.price - i.discount))}</td></tr>`).join("")}</table><p>Subtotal: ${esc(money(s.subtotal))}<br>${esc(t("discount"))}: ${esc(money(s.discount))}<br>${esc(t("tax"))}: ${esc(money(s.tax))}<br><b>${esc(t("total"))}: ${esc(money(s.total))}</b><br>${esc(t("received"))}: ${esc(money(s.received))}<br>${esc(t("remaining"))}: ${esc(money(s.balance))}</p></body></html>`;
    const blob = new Blob([content], { type: kind === "txt" ? "text/plain;charset=utf-8" : "text/html;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${s.invoiceNo}.${kind}`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const whatsappInvoice = (s: Sale) => {
    const customer = state.customers.find((c) => c.id === s.customerId);
    let phone = (customer?.phone || "").replace(/\D/g, "");
    if (phone.startsWith("00")) phone = phone.slice(2);
    if (phone.startsWith("0")) phone = `92${phone.slice(1)}`;
    if (!phone) { notify("کسٹمر کا WhatsApp نمبر محفوظ نہیں — پہلے کسٹمر میں نمبر لکھیں"); return; }
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(invoiceText(s))}`, "_blank");
  };

  const shareInvoice = async (s: Sale) => {
    const text = invoiceText(s);
    if (navigator.share) {
      try { await navigator.share({ title: `${t("invoice")} ${s.invoiceNo}`, text }); return; }
      catch { /* user cancelled or share failed — fall through to copy */ }
    }
    try { await navigator.clipboard.writeText(text); notify("Invoice copied — paste it anywhere to share"); }
    catch { notify("Sharing is not available on this device"); }
  };

  const exportCSV = () => downloadCSV("sales.csv", [
    ["Invoice", "Date", "Customer", "Items", "Subtotal", "Discount", "Tax", "Total", "Received", "Balance", "Profit", "Status"],
    ...state.sales.map((s) => [s.invoiceNo, s.date, s.customerName, s.items.reduce((a, i) => a + i.qty, 0), s.subtotal, s.discount, s.tax, s.total, s.received, s.balance, s.profit, s.status]),
  ]);

  const num = (v: string) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl"><ShoppingCart size={22} />{t("sales")}</h2>
        <Btn variant="ghost" onClick={exportCSV}><Download size={16} />{t("exportCSV")}</Btn>
      </div>


      <Card className="space-y-2 border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/40">
        <div className="flex items-center gap-2">
          <button type="button" onClick={toggleBillMic} aria-label="Voice bill / آواز سے بل"
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white shadow transition active:scale-95 ${listening ? "animate-pulse bg-red-500" : "bg-emerald-600 hover:bg-emerald-700"}`}>
            {listening ? <Square size={20} /> : <Mic size={22} />}
          </button>
          <div className="min-w-0 flex-1">
            <div className="font-bold">{state.settings.lang === "en" ? "Bill by voice / AI" : state.settings.lang === "ps" ? "په غږ بل جوړ کړئ" : "آواز سے بل بنائیں"}</div>
            <div className="truncate text-xs text-slate-500 dark:text-slate-400">
              {listening ? "سن رہا ہے… بولیں" : "مثال: «2 چاول اور 1 تیل قیمت 2700» · «تیل نکال دو» · «رعایت 200» · «کل کتنا ہوا» · «بل محفوظ کرو»"}
            </div>
          </div>
          <div className="shrink-0 text-end">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{t("total")}</div>
            <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300">{money(total)}</div>
          </div>
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); applyBillText(billCmd); }}>
          <div className="min-w-0 flex-1">
            <Input voice={false} value={billCmd} onChange={(e) => setBillCmd(e.target.value)}
              placeholder={state.settings.lang === "en" ? "Type a bill command…" : "بل کا حکم لکھیں یا مائیک دبا کر بولیں…"} />
          </div>
          <Btn type="submit"><Plus size={16} />{t("add")}</Btn>
        </form>
        {billLog.length > 0 && (
          <div className="space-y-0.5 text-[13px]">
            {billLog.map((m, i) => <div key={i} className={i === 0 ? "font-semibold" : "text-slate-500 dark:text-slate-400"}>{m}</div>)}
          </div>
        )}
      </Card>

      <BillPhoto lang={state.settings.lang} products={state.products} customers={state.customers}
        suppliers={state.suppliers} money={money} notify={notify} onApply={applyBillPhoto} />

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="space-y-3 lg:col-span-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("search")} className="ps-9" />
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Barcode size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input value={barcode} onChange={(e) => setBarcode(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); scanBarcode(); } }}
                  placeholder={`${t("barcode")} / ${t("sku")} ⏎`} className="ps-9" />
              </div>
              <Btn variant="soft" onClick={scanBarcode}><Plus size={16} />{t("add")}</Btn>
            </div>
          </div>
          {products.length === 0 ? <Empty text={t("noData")} /> : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {products.map((p) => (
                <button key={p.id} type="button" onClick={() => addToCart(p)}
                  className="rounded-2xl border border-slate-200 p-3 text-start transition hover:border-emerald-400 hover:bg-emerald-50 dark:border-slate-700 dark:hover:bg-emerald-950">
                  <div className="truncate text-sm font-semibold">{p.name}</div>
                  <div className="truncate text-xs text-slate-400">{p.sku} · {p.category}</div>
                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{money(p.retailPrice)}</span>
                    <Badge tone={p.stock <= 0 ? "red" : p.stock <= p.minStock ? "amber" : "green"}>{t("stock")}: {p.stock}</Badge>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3 lg:col-span-2">
          <h3 className="font-bold">Cart {cart.length > 0 && <Badge tone="green">{lt.qty}</Badge>}</h3>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t("customer")}>
              <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">{t("walkIn")}</option>
                {state.customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` — ${c.phone}` : ""}{c.city ? ` — ${c.city}` : ""}</option>)}
              </Select>
            </Field>
            <Field label={t("branch")}>
              <Select value={branch} onChange={(e) => setBranchId(e.target.value)}>
                {state.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
          </div>

          {cart.length === 0 ? <Empty text="Cart is empty — tap a product or scan a barcode" /> : (
            <div className="space-y-2">
              {cart.map((i) => {
                const p = state.products.find((x) => x.id === i.productId);
                return (
                  <div key={i.productId} className="rounded-2xl border border-slate-100 p-2.5 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-sm font-semibold">{i.name}</span>
                      <span className="shrink-0 text-sm font-bold">{money(i.qty * i.price - i.discount)}</span>
                      <button type="button" aria-label={t("delete")} onClick={() => setCart(cart.filter((x) => x.productId !== i.productId))}
                        className="shrink-0 rounded-full p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950"><Trash2 size={15} /></button>
                    </div>
                    <div className="mt-2 grid grid-cols-4 items-end gap-1.5">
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
                      <Field label={t("price")}>
                        <Input voice={false} type="number" min={0} value={i.price} className="px-1.5"
                          onChange={(e) => patchLine(i.productId, { price: Math.max(0, num(e.target.value)) })} />
                      </Field>
                      <Field label={t("discount")}>
                        <Input voice={false} type="number" min={0} value={i.discount} className="px-1.5"
                          onChange={(e) => patchLine(i.productId, { discount: Math.max(0, num(e.target.value)) })} />
                      </Field>
                      <div className="pb-1 text-xs text-slate-400">{p ? `${t("stock")}: ${p.stock}` : "—"}{p && i.qty > p.stock ? " ⚠" : ""}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Field label={t("discount")}><Input type="number" min={0} value={discount} onChange={(e) => setDiscount(Math.max(0, num(e.target.value)))} /></Field>
            <Field label={t("received")}><Input type="number" min={0} value={received} onChange={(e) => setReceived(Math.max(0, num(e.target.value)))} /></Field>
          </div>
          <div className="space-y-1 border-t border-slate-100 pt-2 text-sm dark:border-slate-800">
            {([["Subtotal", lt.subtotal], [t("tax"), lt.tax], [t("discount"), -discount]] as [string, number][]).map(([label, v]) => (
              <div key={label} className="flex justify-between text-slate-500 dark:text-slate-400"><span>{label}</span><span>{money(v)}</span></div>
            ))}
            <div className="flex justify-between text-base font-bold"><span>{t("total")}</span><span>{money(total)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">{t("remaining")}</span><span className={balance > 0 ? "font-semibold text-red-500" : ""}>{money(balance)}</span></div>
            {change > 0 && <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Change to return</span><span className="font-semibold text-emerald-600">{money(change)}</span></div>}
            <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">{t("grossProfit")}</span><span className={profit < 0 ? "font-semibold text-red-500" : "font-semibold text-emerald-600"}>{money(profit)}</span></div>
          </div>
          <Btn onClick={() => checkout()} className="w-full justify-center py-3 text-base"><ShoppingCart size={18} />{t("checkout")}</Btn>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">Sales History</h3>
        <div className="relative w-full sm:w-64">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input value={histSearch} onChange={(e) => setHistSearch(e.target.value)} placeholder={t("search")} className="ps-9" />
        </div>
      </div>
      {history.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
        <TableWrap>
          <thead><tr><th>{t("invoice")}</th><th>{t("date")}</th><th>{t("customer")}</th><th>{t("total")}</th><th>{t("received")}</th><th>{t("remaining")}</th><th>{t("grossProfit")}</th><th>{t("status")}</th><th>{t("actions")}</th></tr></thead>
          <tbody>
            {history.map((s) => (
              <tr key={s.id}>
                <td className="font-semibold">{s.invoiceNo}</td>
                <td>{fmtDate(s.date, state.settings.lang)}</td>
                <td>{s.customerName}</td>
                <td>{money(s.total)}</td><td>{money(s.received)}</td>
                <td className={s.balance > 0 && s.status !== "returned" ? "font-semibold text-red-500" : ""}>{money(s.balance)}</td>
                <td>{money(s.profit)}</td>
                <td><Badge tone={toneFor(s.status)}>{s.status}</Badge></td>
                <td>
                  <div className="flex gap-1">
                    <Btn variant="ghost" onClick={() => setInvoice(s)}><Eye size={15} />{t("invoice")}</Btn>
                    {s.status !== "returned" && (
                      <Btn variant="danger" onClick={() => { if (window.confirm(`Return sale ${s.invoiceNo}? Stock will be restored.`)) returnSale(s.id); }}>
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

      <Modal open={invoice !== null} title={invoice ? `${t("invoice")} ${invoice.invoiceNo}` : t("invoice")} onClose={() => setInvoice(null)}>
        {invoice && (
          <div className="space-y-3">
            <div className="text-center">
              <div className="text-lg font-bold">{state.business.name}</div>
              <div className="text-xs text-slate-400">{state.business.address}{state.business.phone ? ` · ${state.business.phone}` : ""}</div>
              <div className="mt-1 text-sm">{invoice.invoiceNo} · {fmtDate(invoice.date, state.settings.lang)} · {invoice.customerName} <Badge tone={toneFor(invoice.status)}>{invoice.status}</Badge></div>
            </div>
            <TableWrap>
              <thead><tr><th>{t("products")}</th><th>{t("qty")}</th><th>{t("price")}</th><th>{t("discount")}</th><th>{t("total")}</th></tr></thead>
              <tbody>
                {invoice.items.map((i, idx) => (
                  <tr key={idx}><td>{i.name}</td><td>{i.qty}</td><td>{money(i.price)}</td><td>{money(i.discount)}</td><td>{money(i.qty * i.price - i.discount)}</td></tr>
                ))}
              </tbody>
            </TableWrap>
            <div className="ms-auto w-full max-w-xs space-y-1 text-sm">
              {([["Subtotal", invoice.subtotal], [t("discount"), -invoice.discount], [t("tax"), invoice.tax]] as [string, number][]).map(([label, v]) => (
                <div key={label} className="flex justify-between text-slate-500 dark:text-slate-400"><span>{label}</span><span>{money(v)}</span></div>
              ))}
              <div className="flex justify-between border-t border-slate-100 pt-1 text-base font-bold dark:border-slate-800"><span>{t("total")}</span><span>{money(invoice.total)}</span></div>
              <div className="flex justify-between"><span>{t("received")}</span><span>{money(invoice.received)}</span></div>
              <div className="flex justify-between"><span>{t("remaining")}</span><span className={invoice.balance > 0 ? "font-semibold text-red-500" : ""}>{money(invoice.balance)}</span></div>
            </div>
            <div className="flex flex-wrap gap-2 print:hidden">
              <Btn onClick={() => window.print()}><Printer size={16} />{t("print")}</Btn>
              <Btn variant="soft" onClick={() => void shareInvoice(invoice)}><Share2 size={16} />{t("share")}</Btn>
              <Btn variant="soft" onClick={() => whatsappInvoice(invoice)}><MessageCircle size={16} />WhatsApp</Btn>
              <Btn variant="ghost" onClick={() => downloadInvoice(invoice, "txt")}><Download size={16} />.txt</Btn>
              <Btn variant="ghost" onClick={() => downloadInvoice(invoice, "html")}><Download size={16} />.html</Btn>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
