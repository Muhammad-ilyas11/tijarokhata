"use client";
import { useMemo, useState } from "react";
import { Plus, Pencil, Trash2, ArrowLeftRight, SlidersHorizontal, Download, Search, ListOrdered, Boxes } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtMoney, fmtDate, downloadCSV, downloadExcel, stockMap, today, uid } from "@/lib/calc";
import { Card, Btn, Input, Select, Field, Modal, Badge, Empty, TableWrap, Stat, Textarea } from "@/components/ui";
import type { Product } from "@/types";

const L: Record<string, Record<string, string>> = {
  en: { allCategories: "All categories", allStatus: "All statuses", lowOnly: "Low stock", outOnly: "Out of stock", out: "Out of stock", low: "Low", inStock: "In stock", editProduct: "Edit Product", description: "Description", minPrice: "Min Price", maxStock: "Max Stock", taxRate: "Tax %", expiry: "Expiry Date", variants: "Variants (comma separated)", customFields: "Custom Fields", image: "Image URL", noSupplier: "No supplier", nameRequired: "Product name is required", negative: "Prices and stock cannot be negative", minMax: "Min stock cannot exceed max stock", costValue: "Stock Value (Cost)", retailValue: "Stock Value (Retail)", potential: "Potential Profit", totalUnits: "Total Units", value: "Value", adjustQty: "Quantity", adjustHint: "For adjustment, enter a signed value (e.g. -5 or +10). Other types use a positive quantity.", note: "Note", movementType: "Movement Type", adjustment: "Adjustment", damaged: "Damaged", expired: "Expired", stockIn: "Stock In", stockOut: "Stock Out", toWarehouse: "Transfer To Warehouse", currentWarehouse: "Current Warehouse", sameWarehouse: "Choose a different warehouse", qtyPositive: "Enter a quantity greater than zero", notZero: "Quantity cannot be zero", wouldNegative: "This would make stock negative", showLedger: "Show Stock Ledger", hideLedger: "Hide Stock Ledger", exportLedger: "Export Ledger CSV", movement: "Movement", balanceAfter: "Balance After", opening: "Opening", transfer: "Transfer", return: "Return", in: "In", out2: "Out", expiresSoon: "Expiring soon", expiredBadge: "Expired", deleteBody: "will be permanently deleted. Stock history will be kept in the ledger." },
  ur: { allCategories: "تمام زمرے", allStatus: "تمام حیثیتیں", lowOnly: "کم اسٹاک", outOnly: "اسٹاک ختم", out: "اسٹاک ختم", low: "کم", inStock: "موجود", editProduct: "مصنوعہ تبدیل کریں", description: "تفصیل", minPrice: "کم از کم قیمت", maxStock: "زیادہ سے زیادہ اسٹاک", taxRate: "ٹیکس %", expiry: "میعاد ختم ہونے کی تاریخ", variants: "اقسام (کوما سے الگ)", customFields: "اضافی معلومات", image: "تصویر کا لنک", noSupplier: "کوئی سپلائر نہیں", nameRequired: "مصنوعہ کا نام ضروری ہے", negative: "قیمتیں اور اسٹاک منفی نہیں ہو سکتے", minMax: "کم از کم اسٹاک زیادہ سے زیادہ سے بڑا نہیں ہو سکتا", costValue: "اسٹاک مالیت (خرید)", retailValue: "اسٹاک مالیت (پرچون)", potential: "ممکنہ منافع", totalUnits: "کل یونٹس", value: "مالیت", adjustQty: "مقدار", adjustHint: "ایڈجسٹمنٹ کے لیے علامت کے ساتھ مقدار لکھیں (مثلاً -5 یا +10)۔ باقی اقسام میں مثبت مقدار لکھیں۔", note: "نوٹ", movementType: "حرکت کی قسم", adjustment: "ایڈجسٹمنٹ", damaged: "خراب", expired: "میعاد ختم", stockIn: "اسٹاک آمد", stockOut: "اسٹاک اخراج", toWarehouse: "کس گودام منتقل کریں", currentWarehouse: "موجودہ گودام", sameWarehouse: "کوئی دوسرا گودام منتخب کریں", qtyPositive: "صفر سے بڑی مقدار لکھیں", notZero: "مقدار صفر نہیں ہو سکتی", wouldNegative: "اس سے اسٹاک منفی ہو جائے گا", showLedger: "اسٹاک کھاتہ دکھائیں", hideLedger: "اسٹاک کھاتہ چھپائیں", exportLedger: "کھاتہ CSV برآمد", movement: "حرکت", balanceAfter: "بعد کا بیلنس", opening: "ابتدائی", transfer: "منتقلی", return: "واپسی", in: "آمد", out2: "اخراج", expiresSoon: "جلد میعاد ختم", expiredBadge: "میعاد ختم", deleteBody: "ہمیشہ کے لیے حذف ہو جائے گی۔ اسٹاک کی تاریخ کھاتے میں محفوظ رہے گی۔" },
  ps: { allCategories: "ټولې کټګورۍ", allStatus: "ټول حالتونه", lowOnly: "کم سټاک", outOnly: "سټاک ختم", out: "سټاک ختم", low: "کم", inStock: "شتون لري", editProduct: "محصول بدل کړئ", description: "تشریح", minPrice: "لږ تر لږه بیه", maxStock: "ډېر سټاک", taxRate: "مالیه %", expiry: "د پای نېټه", variants: "ډولونه (په کاما جلا)", customFields: "اضافي معلومات", image: "د انځور لینک", noSupplier: "عرضه کوونکی نشته", nameRequired: "د محصول نوم اړین دی", negative: "بیې او سټاک منفي نشي کېدای", minMax: "لږ سټاک له ډېر سټاک څخه نشي لویېدای", costValue: "د سټاک ارزښت (پېرود)", retailValue: "د سټاک ارزښت (پرچون)", potential: "ممکنه ګټه", totalUnits: "ټول یونټونه", value: "ارزښت", adjustQty: "مقدار", adjustHint: "د تنظیم لپاره مقدار له نښې سره ولیکئ (لکه -5 یا +10). نور ډولونه مثبت مقدار کاروي.", note: "یادښت", movementType: "د حرکت ډول", adjustment: "تنظیم", damaged: "خراب", expired: "موده ختمه", stockIn: "سټاک راتګ", stockOut: "سټاک وتل", toWarehouse: "کوم ګودام ته لېږد", currentWarehouse: "اوسنی ګودام", sameWarehouse: "بل ګودام وټاکئ", qtyPositive: "له صفر څخه لوی مقدار ولیکئ", notZero: "مقدار صفر نشي کېدای", wouldNegative: "دا به سټاک منفي کړي", showLedger: "د سټاک کھاتہ وښایئ", hideLedger: "د سټاک کھاتہ پټ کړئ", exportLedger: "کھاتہ CSV صادرول", movement: "حرکت", balanceAfter: "وروسته بیلانس", opening: "پیلنی", transfer: "لېږد", return: "بېرته ستنول", in: "راتګ", out2: "وتل", expiresSoon: "ژر موده ختمېږي", expiredBadge: "موده ختمه", deleteBody: "به د تل لپاره ړنګ شي. د سټاک تاریخ به په کھاتہ کې وساتل شي." },
};

type ProductForm = Omit<Product, "id"> & { id?: string };
type AdjustType = "adjustment" | "damaged" | "expired" | "in" | "out";
const UNITS = ["Piece", "Packet", "Bag", "Box", "Dozen", "Kg", "Gram", "Litre", "Metre", "Pair", "Set", "Carton"];

export default function Inventory() {
  const { state, t, update, notify, addProduct, adjustStock, transferStock } = useStore();
  const lang = state.settings.lang;
  const l = (k: string) => L[lang]?.[k] ?? L.en[k] ?? k;
  const money = (n: number) => fmtMoney(n, state.settings.currency, lang);

  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showLedger, setShowLedger] = useState(false);
  const [form, setForm] = useState<ProductForm | null>(null);
  const [formError, setFormError] = useState("");
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [adjustType, setAdjustType] = useState<AdjustType>("adjustment");
  const [adjustQty, setAdjustQty] = useState("");
  const [adjustNote, setAdjustNote] = useState("");
  const [adjustError, setAdjustError] = useState("");
  const [transferring, setTransferring] = useState<Product | null>(null);
  const [transferQty, setTransferQty] = useState("");
  const [transferTo, setTransferTo] = useState("");
  const [transferError, setTransferError] = useState("");

  const categories = useMemo(() => {
    const names = new Set<string>([...state.categories.map((c) => c.name), ...state.products.map((p) => p.category).filter(Boolean)]);
    return [...names].sort();
  }, [state]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.products.filter((p) => {
      if (catFilter !== "all" && p.category !== catFilter) return false;
      if (statusFilter === "active" && p.status !== "active") return false;
      if (statusFilter === "inactive" && p.status !== "inactive") return false;
      if (statusFilter === "low" && !(p.stock > 0 && p.stock <= p.minStock)) return false;
      if (statusFilter === "out" && p.stock > 0) return false;
      if (!q) return true;
      return [p.name, p.sku, p.barcode, p.brand, p.category].join(" ").toLowerCase().includes(q);
    });
  }, [state.products, query, catFilter, statusFilter]);

  const valuation = useMemo(() => ({
    cost: state.products.reduce((a, p) => a + p.stock * p.purchasePrice, 0),
    retail: state.products.reduce((a, p) => a + p.stock * p.retailPrice, 0),
    units: state.products.reduce((a, p) => a + p.stock, 0),
    low: state.products.filter((p) => p.stock > 0 && p.stock <= p.minStock).length,
    out: state.products.filter((p) => p.stock <= 0).length,
  }), [state.products]);

  const ledger = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.stockMovements.filter((m) => !q || m.productName.toLowerCase().includes(q)).slice(0, 100);
  }, [state.stockMovements, query]);

  const warehouseName = (id: string) => state.warehouses.find((w) => w.id === id)?.name ?? "—";

  const blank = (): ProductForm => ({
    name: "", image: "", sku: "", barcode: "", category: categories[0] ?? "", brand: "", description: "",
    purchasePrice: 0, wholesalePrice: 0, retailPrice: 0, minPrice: 0, stock: 0, minStock: 0, maxStock: 0,
    unit: "Piece", warehouseId: state.warehouses[0]?.id ?? "", supplierId: undefined, taxRate: 0,
    expiry: undefined, status: "active", variants: "", customFields: "",
  });

  const saveProduct = () => {
    if (!form) return;
    if (!form.name.trim()) { setFormError(l("nameRequired")); return; }
    const nums = [form.purchasePrice, form.wholesalePrice, form.retailPrice, form.minPrice, form.stock, form.minStock, form.maxStock, form.taxRate];
    if (nums.some((n) => Number.isNaN(n) || n < 0)) { setFormError(l("negative")); return; }
    if (form.maxStock > 0 && form.minStock > form.maxStock) { setFormError(l("minMax")); return; }
    const clean: ProductForm = { ...form, name: form.name.trim(), category: form.category.trim(), expiry: form.expiry || undefined, image: form.image || undefined, supplierId: form.supplierId || undefined };
    if (clean.id) {
      const { id, ...rest } = clean;
      update((s) => {
        const idx = s.products.findIndex((p) => p.id === id);
        if (idx >= 0) {
          const old = s.products[idx];
          const delta = rest.stock - old.stock;
          const map = stockMap(old);
          map[rest.warehouseId] = Math.max(0, (map[rest.warehouseId] ?? 0) + delta);
          s.products[idx] = { ...rest, id, stockByWarehouse: map, stock: Object.values(map).reduce((a, v) => a + v, 0) };
          if (delta !== 0) s.stockMovements.unshift({ id: uid(), date: today(), productId: id, productName: rest.name, type: "adjustment", qty: delta, balanceAfter: s.products[idx].stock, note: "Edit product stock", warehouseId: rest.warehouseId });
        }
        if (rest.category && !s.categories.some((c) => c.name === rest.category)) s.categories.push({ id: uid(), name: rest.category });
        return s;
      }, "edit product " + clean.name);
      notify("Product updated");
    } else {
      const { id: _id, ...rest } = clean;
      void _id;
      addProduct(rest);
      if (rest.category && !state.categories.some((c) => c.name === rest.category)) {
        update((s) => { if (!s.categories.some((c) => c.name === rest.category)) s.categories.push({ id: uid(), name: rest.category }); return s; });
      }
    }
    setForm(null); setFormError("");
  };

  const confirmDelete = () => {
    if (!deleting) return;
    update((s) => { s.products = s.products.filter((p) => p.id !== deleting.id); return s; }, "delete product " + deleting.name);
    notify("Product deleted");
    setDeleting(null);
  };

  const saveAdjust = () => {
    if (!adjusting) return;
    const qty = Number(adjustQty);
    if (Number.isNaN(qty) || qty === 0) { setAdjustError(l("notZero")); return; }
    if (adjustType !== "adjustment" && qty < 0) { setAdjustError(l("qtyPositive")); return; }
    const delta = adjustType === "adjustment" ? qty : adjustType === "in" ? qty : -qty;
    if (adjusting.stock + delta < 0) { setAdjustError(l("wouldNegative")); return; }
    adjustStock(adjusting.id, delta, adjustType, adjustNote.trim());
    setAdjusting(null); setAdjustQty(""); setAdjustNote(""); setAdjustError("");
  };

  const saveTransfer = () => {
    if (!transferring) return;
    const qty = Number(transferQty);
    if (Number.isNaN(qty) || qty <= 0) { setTransferError(l("qtyPositive")); return; }
    if (qty > transferring.stock) { setTransferError(l("wouldNegative")); return; }
    if (!transferTo) { setTransferError(l("sameWarehouse")); return; }
    transferStock(transferring.id, qty, transferTo);
    setTransferring(null); setTransferQty(""); setTransferTo(""); setTransferError("");
  };

  const exportProducts = () => downloadCSV("inventory.csv", [
    ["Name", "SKU", "Barcode", "Category", "Brand", "Unit", "Stock", "Min Stock", "Purchase Price", "Wholesale Price", "Retail Price", "Stock Value", "Warehouse", "Expiry", "Status", "Variants", "Custom Fields"],
    ...filtered.map((p) => [p.name, p.sku, p.barcode, p.category, p.brand, p.unit, p.stock, p.minStock, p.purchasePrice, p.wholesalePrice, p.retailPrice, p.stock * p.purchasePrice, warehouseName(p.warehouseId), p.expiry ?? "", p.status, p.variants, p.customFields]),
  ]);
  const exportLedger = () => downloadCSV("stock-ledger.csv", [
    ["Date", "Product", "Type", "Qty", "Balance After", "Warehouse", "Note"],
    ...ledger.map((m) => [m.date, m.productName, m.type, m.qty, m.balanceAfter, m.warehouseId ? warehouseName(m.warehouseId) : "", m.note]),
  ]);

  const stockBadge = (p: Product) =>
    p.stock <= 0 ? <Badge tone="red">{l("out")} · {p.stock}</Badge>
      : p.stock <= p.minStock ? <Badge tone="amber">{l("low")} · {p.stock} {p.unit}</Badge>
        : <Badge tone="green">{p.stock} {p.unit}</Badge>;

  const expiryBadge = (p: Product) => {
    if (!p.expiry) return <span className="text-slate-400">—</span>;
    const days = Math.ceil((new Date(p.expiry).getTime() - Date.now()) / 86400000);
    return (
      <span className="whitespace-nowrap">{fmtDate(p.expiry, lang)}{" "}
        {days < 0 ? <Badge tone="red">{l("expiredBadge")}</Badge> : days <= 30 ? <Badge tone="amber">{l("expiresSoon")}</Badge> : null}
      </span>
    );
  };

  const numField = (label: string, key: "purchasePrice" | "wholesalePrice" | "retailPrice" | "minPrice" | "stock" | "minStock" | "maxStock" | "taxRate") => (
    <Field label={label}>
      <Input type="number" min={0} step="any" value={form ? String(form[key]) : "0"}
        onChange={(e) => form && setForm({ ...form, [key]: Number(e.target.value) })} />
    </Field>
  );
  const textField = (label: string, key: "name" | "sku" | "barcode" | "brand" | "image" | "variants" | "customFields", dir?: "ltr") => (
    <Field label={label}>
      <Input dir={dir} value={form ? String(form[key] ?? "") : ""}
        onChange={(e) => form && setForm({ ...form, [key]: e.target.value })} />
    </Field>
  );
  const textareaCls = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-emerald-900";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold sm:text-xl">{t("inventory")}</h2>
        <div className="flex flex-wrap gap-2">
          <Btn variant="ghost" onClick={() => setShowLedger((v) => !v)}><ListOrdered size={16} />{showLedger ? l("hideLedger") : l("showLedger")}</Btn>
          <Btn variant="soft" onClick={exportProducts}><Download size={16} />{t("exportCSV")}</Btn>
          <Btn variant="soft" onClick={() => downloadExcel("inventory", [["Name","SKU","Category","Stock","Purchase Price","Retail Price","Stock Value"], ...filtered.map((p) => [p.name, p.sku, p.category, p.stock, p.purchasePrice, p.retailPrice, p.stock * p.purchasePrice])])}><Download size={16} />Excel</Btn>
          <Btn onClick={() => { setForm(blank()); setFormError(""); }}><Plus size={16} />{t("addProduct")}</Btn>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Stat label={l("costValue")} value={money(valuation.cost)} icon={<Boxes size={20} />} tone="bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300" />
        <Stat label={l("retailValue")} value={money(valuation.retail)} icon={<Boxes size={20} />} tone="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" />
        <Stat label={l("potential")} value={money(valuation.retail - valuation.cost)} icon={<Boxes size={20} />} tone="bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300" />
        <Stat label={l("totalUnits")} value={valuation.units.toLocaleString()} icon={<Boxes size={20} />} tone="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" />
        <Stat label={`${t("lowStock")} / ${l("out")}`} value={`${valuation.low} / ${valuation.out}`} icon={<Boxes size={20} />} tone={valuation.out || valuation.low ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"} />
      </div>

      <Card className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input className="ps-9" placeholder={t("search")} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <Select className="sm:w-52" value={catFilter} onChange={(e) => setCatFilter(e.target.value)} aria-label={t("category")}>
          <option value="all">{l("allCategories")}</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <Select className="sm:w-52" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label={t("status")}>
          <option value="all">{l("allStatus")}</option>
          <option value="active">{t("active")}</option>
          <option value="inactive">{t("inactive")}</option>
          <option value="low">{l("lowOnly")}</option>
          <option value="out">{l("outOnly")}</option>
        </Select>
      </Card>

      {filtered.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
        <TableWrap>
          <thead>
            <tr>
              <th>{t("name")}</th><th>{t("category")}</th><th>{t("stock")}</th>
              <th>{t("purchasePrice")}</th><th>{t("retailPrice")}</th><th>{l("value")}</th>
              <th>{t("warehouse")}</th><th>{l("expiry")}</th><th>{t("status")}</th><th>{t("actions")}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr key={p.id}>
                <td>
                  <div className="flex items-center gap-2">
                    {p.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.image} alt="" className="h-9 w-9 rounded-lg object-cover" />
                    ) : null}
                    <span>
                      <span className="block font-medium">{p.name}</span>
                      <span className="block text-xs text-slate-400" dir="ltr">{[p.sku, p.barcode, p.brand].filter(Boolean).join(" · ")}</span>
                    </span>
                  </div>
                </td>
                <td>{p.category || "—"}</td>
                <td className="whitespace-nowrap">{stockBadge(p)}<span className="ms-1 text-xs text-slate-400">/ {p.minStock}</span></td>
                <td className="whitespace-nowrap">{money(p.purchasePrice)}</td>
                <td className="whitespace-nowrap">{money(p.retailPrice)}</td>
                <td className="whitespace-nowrap font-medium">{money(p.stock * p.purchasePrice)}</td>
<td>{warehouseName(p.warehouseId)}{Object.entries(stockMap(p)).filter(([, v]) => v !== 0).length > 1 && (
                  <span className="block text-xs text-slate-400">{Object.entries(stockMap(p)).filter(([, v]) => v !== 0).map(([w, v]) => `${warehouseName(w)}: ${v}`).join(" · ")}</span>
                )}</td>
                <td>{expiryBadge(p)}</td>
                <td><Badge tone={p.status === "active" ? "green" : "slate"}>{t(p.status)}</Badge></td>
                <td>
                  <div className="flex gap-1">
                    <button type="button" title={t("edit")} aria-label={t("edit")} className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => { setForm({ ...p }); setFormError(""); }}><Pencil size={16} /></button>
                    <button type="button" title={t("adjustStock")} aria-label={t("adjustStock")} className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => { setAdjusting(p); setAdjustType("adjustment"); setAdjustQty(""); setAdjustNote(""); setAdjustError(""); }}><SlidersHorizontal size={16} /></button>
                    <button type="button" title={t("transfer")} aria-label={t("transfer")} className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => { setTransferring(p); setTransferQty(String(Math.max(p.stock, 0))); setTransferTo(state.warehouses.find((w) => w.id !== p.warehouseId)?.id ?? ""); setTransferError(""); }}><ArrowLeftRight size={16} /></button>
                    <button type="button" title={t("delete")} aria-label={t("delete")} className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950" onClick={() => setDeleting(p)}><Trash2 size={16} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      {showLedger && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold">{t("stockLedger")}</h3>
            <Btn variant="soft" onClick={exportLedger}><Download size={16} />{l("exportLedger")}</Btn>
          </div>
          {ledger.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
            <TableWrap>
              <thead><tr><th>{t("date")}</th><th>{t("name")}</th><th>{l("movement")}</th><th>{t("qty")}</th><th>{l("balanceAfter")}</th><th>{t("warehouse")}</th><th>{l("note")}</th></tr></thead>
              <tbody>
                {ledger.map((m) => (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap">{fmtDate(m.date, lang)}</td>
                    <td className="font-medium">{m.productName}</td>
                    <td><Badge tone={m.qty >= 0 ? "green" : "red"}>{l(m.type === "out" ? "out2" : m.type)}</Badge></td>
                    <td className={m.qty >= 0 ? "text-emerald-600" : "text-red-600"}>{m.qty > 0 ? `+${m.qty}` : m.qty}</td>
                    <td>{m.balanceAfter}</td>
                    <td>{m.warehouseId ? warehouseName(m.warehouseId) : "—"}</td>
                    <td>{m.note || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </div>
      )}

      <Modal open={form !== null} title={form?.id ? l("editProduct") : t("addProduct")} onClose={() => setForm(null)}>
        {form && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              {textField(t("name") + " *", "name")}
              {textField(l("image"), "image", "ltr")}
              {textField(t("sku"), "sku", "ltr")}
              {textField(t("barcode"), "barcode", "ltr")}
              <Field label={t("category")}>
                <Input list="tk-categories" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
                <datalist id="tk-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
              </Field>
              {textField(t("brand"), "brand")}
              {numField(t("purchasePrice"), "purchasePrice")}
              {numField(t("wholesalePrice"), "wholesalePrice")}
              {numField(t("retailPrice"), "retailPrice")}
              {numField(l("minPrice"), "minPrice")}
              {numField(t("stock"), "stock")}
              {numField(t("minStock"), "minStock")}
              {numField(l("maxStock"), "maxStock")}
              <Field label={t("unit")}>
                <Input list="tk-units" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
                <datalist id="tk-units">{UNITS.map((u) => <option key={u} value={u} />)}</datalist>
              </Field>
              <Field label={t("warehouse")}>
                <Select value={form.warehouseId} onChange={(e) => setForm({ ...form, warehouseId: e.target.value })}>
                  {state.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </Select>
              </Field>
              <Field label={t("supplier")}>
                <Select value={form.supplierId ?? ""} onChange={(e) => setForm({ ...form, supplierId: e.target.value || undefined })}>
                  <option value="">{l("noSupplier")}</option>
                  {state.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}{s.phone ? ` — ${s.phone}` : ""}{s.city ? ` — ${s.city}` : ""}</option>)}
                </Select>
              </Field>
              {numField(l("taxRate"), "taxRate")}
              <Field label={l("expiry")}>
                <Input type="date" value={form.expiry ?? ""} onChange={(e) => setForm({ ...form, expiry: e.target.value || undefined })} />
              </Field>
              <Field label={t("status")}>
                <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Product["status"] })}>
                  <option value="active">{t("active")}</option>
                  <option value="inactive">{t("inactive")}</option>
                </Select>
              </Field>
              {textField(l("variants"), "variants")}
            </div>
            <Field label={l("description")}>
              <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <Field label={l("customFields")}>
              <Textarea rows={2} value={form.customFields} onChange={(e) => setForm({ ...form, customFields: e.target.value })} />
            </Field>
            {formError && <p className="text-sm text-red-600">{formError}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <Btn variant="ghost" onClick={() => setForm(null)}>{t("cancel")}</Btn>
              <Btn onClick={saveProduct}>{t("save")}</Btn>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={deleting !== null} title={t("confirmDelete")} onClose={() => setDeleting(null)}>
        {deleting && (
          <div className="space-y-4">
            <p className="text-sm"><span className="font-bold">{deleting.name}</span> {l("deleteBody")}</p>
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setDeleting(null)}>{t("cancel")}</Btn>
              <Btn variant="danger" onClick={confirmDelete}><Trash2 size={16} />{t("delete")}</Btn>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={adjusting !== null} title={t("adjustStock")} onClose={() => setAdjusting(null)}>
        {adjusting && (
          <div className="space-y-3">
            <p className="text-sm"><span className="font-bold">{adjusting.name}</span> · {t("stock")}: {adjusting.stock} {adjusting.unit}</p>
            <Field label={l("movementType")}>
              <Select value={adjustType} onChange={(e) => setAdjustType(e.target.value as AdjustType)}>
                <option value="adjustment">{l("adjustment")}</option>
                <option value="in">{l("stockIn")}</option>
                <option value="out">{l("stockOut")}</option>
                <option value="damaged">{l("damaged")}</option>
                <option value="expired">{l("expired")}</option>
              </Select>
            </Field>
            <Field label={l("adjustQty")}>
              <Input type="number" step="any" dir="ltr" value={adjustQty} onChange={(e) => setAdjustQty(e.target.value)} placeholder={adjustType === "adjustment" ? "-5 / +10" : "0"} />
            </Field>
            <p className="text-xs text-slate-400">{l("adjustHint")}</p>
            <Field label={l("note")}>
              <Input value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} />
            </Field>
            {adjustError && <p className="text-sm text-red-600">{adjustError}</p>}
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setAdjusting(null)}>{t("cancel")}</Btn>
              <Btn onClick={saveAdjust}>{t("save")}</Btn>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={transferring !== null} title={t("transfer")} onClose={() => setTransferring(null)}>
        {transferring && (
          <div className="space-y-3">
            <p className="text-sm"><span className="font-bold">{transferring.name}</span> · {t("stock")}: {transferring.stock} {transferring.unit}</p>
            <Field label={l("currentWarehouse")}>
              <Input value={warehouseName(transferring.warehouseId)} disabled />
            </Field>
            <Field label={l("toWarehouse")}>
              <Select value={transferTo} onChange={(e) => setTransferTo(e.target.value)}>
                <option value="">—</option>
                {state.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name} ({stockMap(transferring)[w.id] ?? 0})</option>)}
              </Select>
            </Field>
            <Field label={t("qty")}>
              <Input type="number" min={0} step="any" value={transferQty} onChange={(e) => setTransferQty(e.target.value)} />
            </Field>
            {transferError && <p className="text-sm text-red-600">{transferError}</p>}
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setTransferring(null)}>{t("cancel")}</Btn>
              <Btn onClick={saveTransfer}>{t("transfer")}</Btn>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
