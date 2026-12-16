// Voice / AI bill builder: parse spoken Urdu / Pashto / English commands
// into bill actions (add / remove / edit lines, discount, received,
// customer, total, clear, save). Local rules-based, no API key needed.
import type { Customer, LineItem, Product } from "@/types";
import { normalizeDigits, parseSpokenNumber, NUMBER_WORDS } from "./voice";

export type BillAction =
  | { kind: "add"; name: string; productId?: string; qty: number; price?: number }
  | { kind: "remove"; name: string; productId?: string }
  | { kind: "setQty"; name: string; productId?: string; qty: number }
  | { kind: "setPrice"; name: string; productId?: string; price: number }
  | { kind: "discount"; amount: number }
  | { kind: "received"; amount: number }
  | { kind: "customer"; name: string; customerId?: string }
  | { kind: "clear" }
  | { kind: "total" }
  | { kind: "save" }
  | { kind: "unknown"; text: string };

// Common spoken (Urdu/Pashto) item names -> English words in product names.
const ALIASES: Record<string, string[]> = {
  "چاول": ["rice"], "وریجې": ["rice"], "چینی": ["sugar"], "بوره": ["sugar"],
  "آٹا": ["flour", "atta"], "اوړه": ["flour", "atta"], "تیل": ["oil"], "غوړي": ["oil"],
  "مرچ": ["chilli", "chili"], "ہلدی": ["turmeric"], "کورکمن": ["turmeric"],
  "چائے": ["tea"], "دودھ": ["milk"], "شیدې": ["milk"], "گھی": ["ghee"],
  "دال": ["lentil", "daal", "dal"], "نمک": ["salt"], "مالګه": ["salt"],
  "صابن": ["soap"], "مسالا": ["masala", "spice"], "مصالحہ": ["masala", "spice"],
  "سولر": ["solar"], "پینل": ["panel"], "تار": ["wire"], "کیبل": ["cable", "wire"],
};

const UNITS = ["کلو", "کلوگرام", "گرام", "دانے", "دانہ", "عدد", "پیکٹ", "بوتل", "لٹر", "لیٹر", "kg", "kilo", "gram", "pieces", "piece", "pcs", "packet", "packets", "bottle", "litre", "liter", "درجن", "dozen"];
const COMMAND_WORDS = [
  "بل میں شامل کرو", "بل میں شامل کریں", "شامل کرو", "شامل کریں", "شامل کر دو", "ڈال دو", "ڈالو",
  "add to bill", "add", "put", "اضافه کړه", "ور اضافه کړه", "بل", "bill", "میں", "کرو", "کریں", "کر دو",
  "قیمت", "بیه", "price", "روپے", "روپیہ", "روپۍ", "rs", "pkr", "مقدار", "qty", "quantity",
  "کے", "کا", "کی", "فی", "per", "each", "والا", "والی", "please", "براہ کرم",
];

const clean = (s: string) => normalizeDigits(s).replace(/[۔،,]/g, " ").replace(/\s+/g, " ").trim();
const has = (s: string, words: string[]) => words.some((w) => s.toLowerCase().includes(w));

interface NumHit { value: number; start: number; end: number; text: string }
/** All numbers (digits or spoken words) with their position in the text. */
export function extractNumbers(text: string): NumHit[] {
  const hits: NumHit[] = [];
  const digitRe = /\d+(?:\.\d+)?/g;
  let m: RegExpExecArray | null;
  while ((m = digitRe.exec(text))) hits.push({ value: Number(m[0]), start: m.index, end: m.index + m[0].length, text: m[0] });
  // Spoken number-word runs, e.g. "پانچ ہزار" or "دو سو پچاس".
  const tokens = [...text.matchAll(/\S+/g)];
  let run: { tok: string; start: number; end: number }[] = [];
  const flush = () => {
    if (run.length) {
      const v = parseSpokenNumber(run.map((r) => r.tok).join(" "));
      if (v !== null) hits.push({ value: v, start: run[0].start, end: run[run.length - 1].end, text: run.map((r) => r.tok).join(" ") });
      run = [];
    }
  };
  for (const t of tokens) {
    const tok = t[0].toLowerCase();
    if (tok in NUMBER_WORDS) run.push({ tok, start: t.index, end: t.index + t[0].length });
    else flush();
  }
  flush();
  return hits.sort((a, b) => a.start - b.start);
}

export function matchProduct(products: Product[], query: string): Product | undefined {
  const q = query.toLowerCase();
  const qTokens = new Set(q.split(/[^a-z0-9\u0600-\u06FF]+/).filter(Boolean));
  const aliasWords = Object.entries(ALIASES).filter(([k]) => qTokens.has(k)).flatMap(([, v]) => v);
  let best: Product | undefined; let bestScore = 0;
  for (const p of products) {
    if (p.status !== "active") continue;
    const name = p.name.toLowerCase();
    const nameTokens = new Set(name.split(/[^a-z0-9]+/).filter(Boolean));
    let score = 0;
    if (q.includes(name)) score += 10;
    for (const tok of nameTokens) if (tok.length > 2 && qTokens.has(tok)) score += 3;
    for (const a of aliasWords) if (nameTokens.has(a) || p.category.toLowerCase().split(/\s+/).includes(a)) score += 4;
    if (q.includes(p.sku.toLowerCase()) || (p.barcode && q.includes(p.barcode))) score += 10;
    if (score > bestScore) { bestScore = score; best = p; }
  }
  return bestScore >= 3 ? best : undefined;
}

function matchCustomer(customers: Customer[], query: string): Customer | undefined {
  const q = query.toLowerCase();
  return customers.find((c) => q.includes(c.name.toLowerCase()))
    ?? customers.find((c) => c.name.toLowerCase().split(/\s+/).some((tok) => tok.length > 2 && q.includes(tok)));
}

/** Item name left after removing numbers, units and command words. */
function itemName(segment: string, product?: Product): string {
  if (product) return product.name;
  let out = " " + segment + " ";
  for (const n of extractNumbers(segment)) out = out.split(n.text).join(" ");
  for (const w of [...COMMAND_WORDS, ...UNITS]) out = out.split(w).join(" ");
  return out.replace(/\s+/g, " ").trim();
}

function parseSegment(segRaw: string, products: Product[], customers: Customer[]): BillAction {
  const seg = clean(segRaw);
  const low = seg.toLowerCase();
  if (!seg) return { kind: "unknown", text: segRaw };
  const nums = extractNumbers(seg);
  const amount = nums.length ? nums[nums.length - 1].value : parseSpokenNumber(seg);

  if (has(low, ["بل محفوظ", "محفوظ کرو", "محفوظ کریں", "save bill", "save invoice", "checkout", "فروخت مکمل", "بل مکمل", "خوندي کړه", "بل بند کرو"]))
    return { kind: "save" };
  if (has(low, ["بل صاف", "صاف کرو", "clear bill", "clear cart", "خالي کړه", "سب نکال", "سارا بل ختم"]))
    return { kind: "clear" };
  if (has(low, ["کل کتنا", "کل بتاؤ", "کل رقم", "ٹوٹل", "total", "څومره شو", "ټول څومره"]))
    return { kind: "total" };
  if (has(low, ["رعایت", "ڈسکاؤنٹ", "discount", "تخفیف", "کم کر دو", "کمی کر"])) {
    if (amount !== null && amount !== undefined) return { kind: "discount", amount };
  }
  if (has(low, ["وصول", "ملے", "مل گئے", "received", "ترلاسه", "نقد ملے", "ادائیگی ملی"])) {
    if (amount !== null && amount !== undefined) return { kind: "received", amount };
  }
  if (has(low, ["گاہک", "customer", "پېرودونکی"])) {
    const c = matchCustomer(customers, seg);
    const name = c?.name ?? itemName(seg.replace(/گاہک|customer|پېرودونکی/gi, ""));
    if (name) return { kind: "customer", name, customerId: c?.id };
  }

  const product = matchProduct(products, seg);
  const name = itemName(seg, product);

  // Remove a line: "چاول نکال دو / کاٹ دو / remove rice"
  if (has(low, ["نکال", "کاٹ دو", "کاٹو", "حذف", "remove", "delete", "لرې کړه", "وکاږه", "ختم کرو"])) {
    if (name) return { kind: "remove", name, productId: product?.id };
    return { kind: "unknown", text: seg };
  }

  // Explicit price / qty markers.
  const priceMatch = seg.match(/(?:قیمت|بیه|price|روپے|روپیہ|rs\.?|pkr)\s*([^\s]+(?:\s+(?:ہزار|سو|لاکھ|زر|سل|thousand|hundred|lakh))?)/i);
  const priceFromMarker = priceMatch ? parseSpokenNumber(priceMatch[1]) : null;
  const qtyMatch = seg.match(/(?:مقدار|qty|quantity|عدد)\s*([^\s]+)/i);
  const qtyFromMarker = qtyMatch ? parseSpokenNumber(qtyMatch[1]) : null;

  const isEdit = has(low, ["کر دو", "کر دیں", "بدل", "change", "set", "بدل کړه", "کړه"]);
  if (isEdit && name && nums.length) {
    if (priceFromMarker !== null || has(low, ["قیمت", "price", "بیه"]))
      return { kind: "setPrice", name, productId: product?.id, price: priceFromMarker ?? nums[nums.length - 1].value };
    if (qtyFromMarker !== null || has(low, ["مقدار", "عدد", "qty", ...UNITS]))
      return { kind: "setQty", name, productId: product?.id, qty: qtyFromMarker ?? nums[nums.length - 1].value };
  }

  // Add: work out qty vs price from the numbers present.
  if (!name) return { kind: "unknown", text: seg };
  let qty = qtyFromMarker ?? 1;
  let price: number | undefined = priceFromMarker ?? undefined;
  const bare = nums.filter((n) => n.value !== priceFromMarker && n.value !== qtyFromMarker);
  if (bare.length >= 2) {
    // "2 چاول 500" / "چاول 2 500": smaller first number is qty, larger is price.
    const [a, b] = bare;
    if (qtyFromMarker === null) qty = a.value;
    if (price === undefined) price = b.value;
  } else if (bare.length === 1) {
    const n = bare[0];
    const beforeName = product ? n.start < low.indexOf(product.name.toLowerCase().split(" ")[0]) : n.start === 0;
    if (has(low, UNITS) || beforeName || n.value <= 20) { if (qtyFromMarker === null) qty = n.value; }
    else if (price === undefined) price = n.value;
  }
  if (qty <= 0) qty = 1;
  return { kind: "add", name, productId: product?.id, qty, price };
}

/** Parse one spoken/typed utterance; may contain several items joined by اور/پھر/and. */
export function parseBillCommand(raw: string, products: Product[], customers: Customer[]): BillAction[] {
  const text = clean(raw);
  if (!text) return [{ kind: "unknown", text: raw }];
  const segments = text.split(/\s+(?:اور|پھر|بیا|او|and|then)\s+/i).map((s) => s.trim()).filter(Boolean);
  return (segments.length ? segments : [text]).map((s) => parseSegment(s, products, customers));
}

export interface BillState { cart: LineItem[]; discount: number; received: number; customerId: string }
export interface BillApplyResult extends BillState { messages: string[]; save: boolean; showTotal: boolean }

const lineMatches = (line: LineItem, a: { name: string; productId?: string }) =>
  (a.productId && line.productId === a.productId) ||
  line.name.toLowerCase() === a.name.toLowerCase() ||
  line.name.toLowerCase().includes(a.name.toLowerCase()) ||
  a.name.toLowerCase().includes(line.name.toLowerCase());

/** Apply parsed actions to the current bill. Pure — used by Sales UI + tests. */
export function applyBillActions(
  bill: BillState, actions: BillAction[], products: Product[],
  fmt: (n: number) => string, lang: "ur" | "ps" | "en" = "ur",
): BillApplyResult {
  let { cart, discount, received, customerId } = { ...bill, cart: [...bill.cart] };
  const messages: string[] = [];
  let save = false, showTotal = false;
  const T = {
    ur: { added: "شامل", removed: "نکال دیا", notInBill: "بل میں نہیں ہے", cleared: "بل صاف ہو گیا", disc: "رعایت", recv: "وصول", cust: "گاہک", qty: "مقدار", price: "قیمت", unknown: "سمجھ نہیں آیا", stock: "اسٹاک صرف" },
    ps: { added: "اضافه شو", removed: "لرې شو", notInBill: "په بل کې نشته", cleared: "بل خالي شو", disc: "تخفیف", recv: "ترلاسه", cust: "پېرودونکی", qty: "مقدار", price: "بیه", unknown: "پوه نه شوم", stock: "سټاک یوازې" },
    en: { added: "added", removed: "removed", notInBill: "not in bill", cleared: "bill cleared", disc: "Discount", recv: "Received", cust: "Customer", qty: "Qty", price: "Price", unknown: "Did not understand", stock: "Stock only" },
  }[lang] ?? { added: "شامل", removed: "نکال دیا", notInBill: "بل میں نہیں ہے", cleared: "بل صاف ہو گیا", disc: "رعایت", recv: "وصول", cust: "گاہک", qty: "مقدار", price: "قیمت", unknown: "سمجھ نہیں آیا", stock: "اسٹاک صرف" };

  for (const a of actions) {
    switch (a.kind) {
      case "add": {
        const p = a.productId ? products.find((x) => x.id === a.productId) : undefined;
        const price = a.price ?? p?.retailPrice ?? 0;
        const existing = cart.find((i) => lineMatches(i, a));
        const nextQty = (existing?.qty ?? 0) + a.qty;
        if (p && nextQty > p.stock) { messages.push(`⚠ ${p.name}: ${T.stock} ${p.stock}`); break; }
        if (existing) cart = cart.map((i) => (i === existing ? { ...i, qty: nextQty, price: a.price ?? i.price } : i));
        else cart = [...cart, {
          productId: p?.id ?? `custom-${a.name.toLowerCase().replace(/\s+/g, "-")}`,
          name: p?.name ?? a.name, qty: a.qty, price, cost: p?.purchasePrice ?? 0,
          discount: 0, taxRate: p?.taxRate ?? 0,
        }];
        messages.push(`✅ ${p?.name ?? a.name} × ${a.qty} · ${fmt(price)} ${T.added}`);
        break;
      }
      case "remove": {
        const line = cart.find((i) => lineMatches(i, a));
        if (!line) { messages.push(`⚠ ${a.name} ${T.notInBill}`); break; }
        cart = cart.filter((i) => i !== line);
        messages.push(`🗑 ${line.name} ${T.removed}`);
        break;
      }
      case "setQty": {
        const line = cart.find((i) => lineMatches(i, a));
        if (!line) { messages.push(`⚠ ${a.name} ${T.notInBill}`); break; }
        const p = products.find((x) => x.id === line.productId);
        const qty = p ? Math.min(a.qty, p.stock) : a.qty;
        cart = qty <= 0 ? cart.filter((i) => i !== line) : cart.map((i) => (i === line ? { ...i, qty } : i));
        messages.push(`✅ ${line.name} ${T.qty}: ${qty}`);
        break;
      }
      case "setPrice": {
        const line = cart.find((i) => lineMatches(i, a));
        if (!line) { messages.push(`⚠ ${a.name} ${T.notInBill}`); break; }
        cart = cart.map((i) => (i === line ? { ...i, price: a.price } : i));
        messages.push(`✅ ${line.name} ${T.price}: ${fmt(a.price)}`);
        break;
      }
      case "discount": discount = Math.max(0, a.amount); messages.push(`✅ ${T.disc}: ${fmt(discount)}`); break;
      case "received": received = Math.max(0, a.amount); messages.push(`✅ ${T.recv}: ${fmt(received)}`); break;
      case "customer": customerId = a.customerId ?? customerId; messages.push(`✅ ${T.cust}: ${a.name}`); break;
      case "clear": cart = []; discount = 0; received = 0; messages.push(`✅ ${T.cleared}`); break;
      case "total": showTotal = true; break;
      case "save": save = true; break;
      case "unknown": messages.push(`❓ ${T.unknown}: «${a.text}»`); break;
    }
  }
  return { cart, discount, received, customerId, messages, save, showTotal };
}
