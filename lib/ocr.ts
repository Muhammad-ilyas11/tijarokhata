// Bill-photo OCR: parse recognised text (Tesseract.js eng+urd, loaded in the
// browser) into reviewable bill lines. Pure parser — unit tested; the user
// reviews/edits every line before anything is added to or deducted from
// the bill/khata, because OCR (especially handwriting) can misread.
import type { Product } from "@/types";
import { normalizeDigits } from "./voice";
import { matchProduct } from "./bill";

export interface OcrLine {
  name: string;
  qty: number;
  price: number; // per unit
  amount: number; // qty * price (as read / derived)
  productId?: string;
  raw: string;
}
export interface ParsedBill {
  items: OcrLine[];
  total?: number;
  discount?: number;
  received?: number; // paid / received amount printed on the bill
  balance?: number;
  partyName?: string;
  date?: string;
  rawText: string;
}

const TOTAL_RE = /(grand\s*total|total|کل|مجموع|ټول|جمع)/i;
const DISCOUNT_RE = /(discount|رعایت|تخفیف|چھوٹ)/i;
const RECEIVED_RE = /(received|paid|وصول|ادا|ترلاسه|نقد)/i;
const BALANCE_RE = /(balance|remaining|بقایا|باقی|پاتې)/i;
const SKIP_RE = /(invoice|bill\s*no|receipt|phone|mobile|tel|address|thank|شكريه|شکریہ|مننه|date|تاریخ|نیټه|qty|quantity|item|description|rate|amount|مقدار|تفصیل|قیمت|رقم)/i;
const PARTY_RE = /(?:customer|supplier|name|گاہک|نام|پېرودونکی|نوم)\s*[:：-]?\s*(.+)/i;
const DATE_RE = /(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/;
const UNITS_RE = /\b(kg|kilo|gram|g|pcs|piece|pieces|packet|packets|bottle|litre|liter|dozen|rs\.?|pkr)\b|کلو|گرام|دانے|دانہ|عدد|پیکٹ|بوتل|لٹر|لیٹر|درجن|روپے|روپیہ/gi;

const numbersIn = (line: string): number[] =>
  (normalizeDigits(line).replace(/(\d),(?=\d{3}\b)/g, "$1").match(/\d+(?:\.\d+)?/g) ?? [])
    .map(Number).filter((n) => Number.isFinite(n));

const cleanName = (line: string): string =>
  normalizeDigits(line)
    .replace(/\d+(?:\.\d+)?/g, " ")
    .replace(UNITS_RE, " ")
    .replace(/[x×*@=|_#:.،؛\-–—/\\()[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, b * 0.02);

/** Work out qty / unit-price / amount from the numbers on one bill line. */
function qtyPriceAmount(nums: number[]): { qty: number; price: number; amount: number } | null {
  if (!nums.length) return null;
  if (nums.length === 1) return { qty: 1, price: nums[0], amount: nums[0] };
  if (nums.length === 2) {
    const [a, b] = nums;
    // "2  900" qty+amount  |  "450  900" price+amount  |  "2  450" qty+price
    if (a <= 100 && b > a && near(b % a, 0)) return { qty: a, price: b / a, amount: b };
    if (b > a && a > 0 && near(b % a, 0) && b / a <= 1000) return { qty: b / a, price: a, amount: b };
    return { qty: a <= 100 ? a : 1, price: a <= 100 ? b : a, amount: (a <= 100 ? a : 1) * (a <= 100 ? b : a) };
  }
  // 3+ numbers: find qty × price = amount among first three (any order).
  const [a, b, c] = nums;
  if (near(a * b, c)) return { qty: a, price: b, amount: c };
  if (near(a * c, b)) return { qty: a, price: c, amount: b };
  if (near(b * c, a)) return { qty: b, price: c, amount: a };
  const amount = Math.max(a, b, c);
  const qty = Math.min(a, b, c) <= 1000 ? Math.min(a, b, c) : 1;
  return { qty, price: qty ? amount / qty : amount, amount };
}

export function parseBillText(rawText: string, products: Product[] = []): ParsedBill {
  const out: ParsedBill = { items: [], rawText };
  for (const rawLine of rawText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const nums = numbersIn(line);
    const last = nums.length ? nums[nums.length - 1] : undefined;

    const date = line.match(DATE_RE);
    if (date && !out.date) { out.date = date[1]; if (/date|تاریخ|نیټه/i.test(line)) continue; }
    const party = line.match(PARTY_RE);
    if (party && !/\d{3,}/.test(party[1])) { out.partyName = cleanName(party[1]) || party[1].trim(); continue; }

    if (TOTAL_RE.test(line) && last !== undefined && !/sub/i.test(line)) { out.total = last; continue; }
    if (DISCOUNT_RE.test(line) && last !== undefined) { out.discount = last; continue; }
    if (BALANCE_RE.test(line) && last !== undefined) { out.balance = last; continue; }
    if (RECEIVED_RE.test(line) && last !== undefined) { out.received = last; continue; }
    if (SKIP_RE.test(line) && cleanName(line).split(" ").length <= 3) continue;
    if (!nums.length) continue;

    const name = cleanName(line);
    if (!name || name.length < 2) continue;
    // Phone / invoice numbers: one long number, no real item name value.
    if (nums.length === 1 && nums[0] >= 1000000) continue;
    const qpa = qtyPriceAmount(nums);
    if (!qpa || qpa.amount <= 0) continue;
    const product = matchProduct(products, name);
    out.items.push({
      name: product?.name ?? name,
      qty: qpa.qty,
      price: Math.round(qpa.price * 100) / 100,
      amount: Math.round(qpa.amount * 100) / 100,
      productId: product?.id,
      raw: line,
    });
  }
  if (out.total === undefined && out.items.length)
    out.total = out.items.reduce((s, i) => s + i.amount, 0) - (out.discount ?? 0);
  return out;
}

// ---- Browser OCR engine (Tesseract.js from CDN, eng+urd) ----
// Loaded on demand so the app bundle stays small; first use needs internet,
// afterwards the browser/PWA cache keeps it. No API key, photo never leaves
// the device.
declare global {
  interface Window { Tesseract?: { recognize: (img: Blob | string, lang: string, opts?: { logger?: (m: { status: string; progress: number }) => void }) => Promise<{ data: { text: string } }> } }
}
let loading: Promise<void> | null = null;
function loadTesseract(): Promise<void> {
  if (window.Tesseract) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
    s.onload = () => resolve();
    s.onerror = () => { loading = null; reject(new Error("OCR load failed — internet needed first time")); };
    document.head.appendChild(s);
  });
  return loading;
}

export async function ocrBillImage(
  file: Blob,
  onProgress?: (pct: number, status: string) => void,
): Promise<string> {
  await loadTesseract();
  if (!window.Tesseract) throw new Error("OCR unavailable");
  const { data } = await window.Tesseract.recognize(file, "eng+urd", {
    logger: (m) => onProgress?.(Math.round((m.progress ?? 0) * 100), m.status),
  });
  return data.text;
}
