"use client";
// Bill photo -> OCR -> review -> add to bill / deduct from bill /
// add to customer or supplier khata / deduct (payment) from khata.
// Camera capture on mobile (capture="environment") or gallery upload.
// Nothing is applied until the user reviews/edits the lines and confirms.
import { useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, ScanText, Trash2, Plus, Check } from "lucide-react";
import { Btn, Card, Field, Input, Modal, Select } from "@/components/ui";
import { ocrBillImage, parseBillText, type OcrLine, type ParsedBill } from "@/lib/ocr";
import type { Customer, Product, Supplier } from "@/types";

export type BillPhotoMode = "cartAdd" | "cartDeduct" | "customerKhata" | "supplierKhata" | "khataDeduct";
export interface BillPhotoApply {
  mode: BillPhotoMode;
  items: OcrLine[];
  total: number;
  discount: number;
  received: number;
  partyId: string; // customer/supplier id for khata modes
  partyKind: "customer" | "supplier";
}

interface Props {
  lang: string;
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  money: (n: number) => string;
  notify: (msg: string) => void;
  onApply: (a: BillPhotoApply) => void;
}

const L = {
  ur: {
    title: "بل کی تصویر سے شامل کریں", hint: "کیمرے سے ہاتھ کے لکھے یا چھپے بل کی تصویر لیں، سامان اور رقم خود پڑھ کر آ جائے گی۔ شامل کرنے سے پہلے جانچ لیں۔",
    camera: "کیمرہ", gallery: "تصویر چنیں", reading: "بل پڑھ رہا ہے…", review: "بل کی جانچ کریں",
    name: "سامان", qty: "مقدار", price: "قیمت", amount: "رقم", total: "کل", discount: "رعایت", received: "وصول/ادا",
    raw: "پڑھا ہوا متن (درست کر کے دوبارہ پڑھیں)", reparse: "متن سے دوبارہ نکالیں", addRow: "لائن شامل کریں",
    mode: "کیا کرنا ہے؟", cartAdd: "موجودہ بل میں شامل کریں (جمع)", cartDeduct: "موجودہ بل سے کاٹیں",
    customerKhata: "گاہک کے کھاتے میں ادھار شامل کریں", supplierKhata: "سپلائر کے کھاتے میں شامل کریں (خریداری)",
    khataDeduct: "کھاتے سے کاٹیں (ادائیگی وصول/دی)", party: "نام چنیں", customer: "گاہک", supplier: "سپلائر",
    confirm: "تصدیق کریں", cancel: "بند کریں", noItems: "کوئی سامان نہیں ملا — صاف تصویر لیں یا متن درست کریں",
    fail: "تصویر نہیں پڑھی جا سکی۔ صاف روشنی میں دوبارہ تصویر لیں (پہلی بار انٹرنیٹ چاہیے)",
    matched: "اسٹاک سے ملا",
  },
  ps: {
    title: "د بل له انځور څخه اضافه کړئ", hint: "د لاس لیکلي یا چاپ شوي بل انځور واخلئ، توکي او پیسې به پخپله ولوستل شي. له اضافه کولو مخکې یې وګورئ.",
    camera: "کیمره", gallery: "انځور وټاکئ", reading: "بل لولي…", review: "بل وګورئ",
    name: "توکی", qty: "مقدار", price: "بیه", amount: "پیسې", total: "ټول", discount: "تخفیف", received: "ترلاسه/ورکړل",
    raw: "لوستل شوی متن (سم یې کړئ او بیا یې ولولئ)", reparse: "له متن څخه بیا راوباسئ", addRow: "کرښه اضافه کړئ",
    mode: "څه وکړو؟", cartAdd: "په اوسني بل کې اضافه کړئ", cartDeduct: "له اوسني بل څخه کم کړئ",
    customerKhata: "د پېرودونکي په کھاته کې پور اضافه کړئ", supplierKhata: "د سپلائر په کھاته کې اضافه کړئ (پېرودنه)",
    khataDeduct: "له کھاتې څخه کم کړئ (تادیه)", party: "نوم وټاکئ", customer: "پېرودونکی", supplier: "سپلائر",
    confirm: "تایید کړئ", cancel: "بند کړئ", noItems: "هیڅ توکی ونه موندل شو — روښانه انځور واخلئ یا متن سم کړئ",
    fail: "انځور ونه لوستل شو. په ښه رڼا کې بیا هڅه وکړئ (لومړی ځل انټرنېټ پکار دی)",
    matched: "له سټاک سره برابر",
  },
  en: {
    title: "Add from bill photo", hint: "Take a photo of a handwritten or printed bill — items and amounts are read automatically. Review before applying.",
    camera: "Camera", gallery: "Choose photo", reading: "Reading bill…", review: "Review bill",
    name: "Item", qty: "Qty", price: "Price", amount: "Amount", total: "Total", discount: "Discount", received: "Received/Paid",
    raw: "Recognised text (fix and re-read)", reparse: "Extract from text again", addRow: "Add line",
    mode: "What to do?", cartAdd: "Add to current bill", cartDeduct: "Deduct from current bill",
    customerKhata: "Add as customer khata (credit sale)", supplierKhata: "Add to supplier khata (purchase)",
    khataDeduct: "Deduct from khata (payment)", party: "Choose name", customer: "Customer", supplier: "Supplier",
    confirm: "Confirm", cancel: "Close", noItems: "No items found — take a clearer photo or fix the text",
    fail: "Could not read the photo. Retake in good light (internet needed first time)",
    matched: "matched stock",
  },
} as const;

export default function BillPhoto({ lang, products, customers, suppliers, money, notify, onApply }: Props) {
  const t = L[(lang as keyof typeof L) in L ? (lang as keyof typeof L) : "ur"];
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [preview, setPreview] = useState("");
  const [parsed, setParsed] = useState<ParsedBill | null>(null);
  const [rows, setRows] = useState<OcrLine[]>([]);
  const [rawText, setRawText] = useState("");
  const [discount, setDiscount] = useState(0);
  const [received, setReceived] = useState(0);
  const [mode, setMode] = useState<BillPhotoMode>("cartAdd");
  const [partyKind, setPartyKind] = useState<"customer" | "supplier">("customer");
  const [partyId, setPartyId] = useState("");

  const total = Math.max(0, rows.reduce((s, r) => s + r.qty * r.price, 0) - discount);

  const applyParsed = (p: ParsedBill) => {
    setParsed(p); setRows(p.items); setRawText(p.rawText);
    setDiscount(p.discount ?? 0); setReceived(p.received ?? 0);
    if (p.partyName) {
      const c = customers.find((x) => x.name.toLowerCase().includes(p.partyName!.toLowerCase()) || p.partyName!.toLowerCase().includes(x.name.toLowerCase()));
      const s = suppliers.find((x) => x.name.toLowerCase().includes(p.partyName!.toLowerCase()));
      if (c) { setPartyKind("customer"); setPartyId(c.id); }
      else if (s) { setPartyKind("supplier"); setPartyId(s.id); }
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    setBusy(true); setPct(0);
    try {
      const text = await ocrBillImage(file, (p) => setPct(p));
      applyParsed(parseBillText(text, products));
    } catch {
      notify(t.fail);
      applyParsed({ items: [], rawText: "" });
    } finally { setBusy(false); }
  };

  const patch = (i: number, p: Partial<OcrLine>) =>
    setRows(rows.map((r, idx) => (idx === i ? { ...r, ...p, amount: (p.qty ?? r.qty) * (p.price ?? r.price) } : r)));

  const confirm = () => {
    const items = rows.filter((r) => r.name.trim() && r.qty > 0);
    if (!items.length && mode !== "khataDeduct") { notify(t.noItems); return; }
    const needParty = mode === "customerKhata" || mode === "supplierKhata" || mode === "khataDeduct";
    const kind = mode === "supplierKhata" ? "supplier" : mode === "customerKhata" ? "customer" : partyKind;
    if (needParty && !partyId) { notify(t.party); return; }
    onApply({ mode, items, total, discount, received, partyId, partyKind: kind });
    setParsed(null); setRows([]); setPreview("");
  };

  return (
    <>
      <Card className="space-y-2 border-sky-200 bg-sky-50/60 dark:border-sky-900 dark:bg-sky-950/40">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sky-600 text-white shadow"><ScanText size={22} /></span>
          <div className="min-w-0 flex-1">
            <div className="font-bold">{t.title}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.hint}</div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => camRef.current?.click()} className="!bg-sky-600 hover:!bg-sky-700">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}{busy ? `${t.reading} ${pct}%` : t.camera}
          </Btn>
          <Btn variant="soft" onClick={() => galRef.current?.click()}><ImagePlus size={16} />{t.gallery}</Btn>
          {busy && <span className="self-center text-xs text-slate-500">{t.reading} {pct}%</span>}
        </div>
        <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden"
          onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={galRef} type="file" accept="image/*" className="hidden"
          onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
      </Card>

      <Modal open={parsed !== null} title={t.review} onClose={() => setParsed(null)}>
        <div className="space-y-3">
          {preview && /* eslint-disable-next-line @next/next/no-img-element */ <img src={preview} alt="bill" className="max-h-44 w-full rounded-2xl object-contain bg-slate-50 dark:bg-slate-800" />}
          {rows.length === 0 && <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700 dark:bg-amber-950 dark:text-amber-300">{t.noItems}</div>}
          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={i} className="rounded-2xl border border-slate-100 p-2.5 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1"><Input voice={false} value={r.name} onChange={(e) => patch(i, { name: e.target.value })} placeholder={t.name} /></div>
                  <span className="shrink-0 text-sm font-bold">{money(r.qty * r.price)}</span>
                  <button type="button" aria-label="delete" onClick={() => setRows(rows.filter((_, idx) => idx !== i))}
                    className="shrink-0 rounded-full p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950"><Trash2 size={15} /></button>
                </div>
                <div className="mt-2 grid grid-cols-3 items-end gap-2">
                  <Field label={t.qty}><Input voice={false} type="number" min={0} value={r.qty} onChange={(e) => patch(i, { qty: Math.max(0, Number(e.target.value) || 0) })} /></Field>
                  <Field label={t.price}><Input voice={false} type="number" min={0} value={r.price} onChange={(e) => patch(i, { price: Math.max(0, Number(e.target.value) || 0) })} /></Field>
                  <div className="pb-2 text-xs text-slate-400">{r.productId ? `✓ ${t.matched}` : r.raw}</div>
                </div>
              </div>
            ))}
          </div>
          <Btn variant="ghost" onClick={() => setRows([...rows, { name: "", qty: 1, price: 0, amount: 0, raw: "" }])}><Plus size={15} />{t.addRow}</Btn>

          <div className="grid grid-cols-3 gap-2">
            <Field label={t.discount}><Input voice={false} type="number" min={0} value={discount} onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))} /></Field>
            <Field label={t.received}><Input voice={false} type="number" min={0} value={received} onChange={(e) => setReceived(Math.max(0, Number(e.target.value) || 0))} /></Field>
            <div className="self-end pb-1 text-end"><div className="text-[11px] text-slate-500">{t.total}</div><div className="text-lg font-bold text-sky-700 dark:text-sky-300">{money(total)}</div></div>
          </div>
          {parsed?.total !== undefined && Math.abs(parsed.total - total) > 1 && (
            <div className="text-xs text-amber-600 dark:text-amber-400">⚠ {t.total} (bill): {money(parsed.total)}</div>
          )}

          <Field label={t.mode}>
            <Select value={mode} onChange={(e) => setMode(e.target.value as BillPhotoMode)}>
              <option value="cartAdd">{t.cartAdd}</option>
              <option value="cartDeduct">{t.cartDeduct}</option>
              <option value="customerKhata">{t.customerKhata}</option>
              <option value="supplierKhata">{t.supplierKhata}</option>
              <option value="khataDeduct">{t.khataDeduct}</option>
            </Select>
          </Field>
          {(mode === "customerKhata" || mode === "supplierKhata" || mode === "khataDeduct") && (
            <div className="grid grid-cols-2 gap-2">
              {mode === "khataDeduct" && (
                <Field label={t.party}>
                  <Select value={partyKind} onChange={(e) => { setPartyKind(e.target.value as "customer" | "supplier"); setPartyId(""); }}>
                    <option value="customer">{t.customer}</option>
                    <option value="supplier">{t.supplier}</option>
                  </Select>
                </Field>
              )}
              <Field label={t.party}>
                <Select value={partyId} onChange={(e) => setPartyId(e.target.value)}>
                  <option value="">{t.party}…</option>
                  {(mode === "supplierKhata" || (mode === "khataDeduct" && partyKind === "supplier") ? suppliers : customers)
                    .map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Field>
            </div>
          )}

          <details>
            <summary className="cursor-pointer text-xs text-slate-500">{t.raw}</summary>
            <textarea value={rawText} onChange={(e) => setRawText(e.target.value)} rows={6} dir="auto"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-900" />
            <Btn variant="soft" onClick={() => applyParsed(parseBillText(rawText, products))}><ScanText size={15} />{t.reparse}</Btn>
          </details>

          <div className="flex gap-2">
            <Btn onClick={confirm} className="flex-1 justify-center py-3 !bg-sky-600 hover:!bg-sky-700"><Check size={17} />{t.confirm} · {money(total)}</Btn>
            <Btn variant="ghost" onClick={() => setParsed(null)}>{t.cancel}</Btn>
          </div>
        </div>
      </Modal>
    </>
  );
}
