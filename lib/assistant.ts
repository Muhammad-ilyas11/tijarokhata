// In-app AI assistant: local rules-based engine (no API key needed).
// Understands Urdu / Pashto / English commands to search the khata and
// add entries. Returns a reply plus an optional action for the UI to apply.
import type { AppState, View } from "@/types";
import { customerBalance, supplierBalance, dashboardStats, fmtMoney, today } from "./calc";
import { parseSpokenNumber, normalizeDigits } from "./voice";

export type AssistantAction =
  | { kind: "addCustomer"; name: string; phone: string }
  | { kind: "addSupplier"; name: string; phone: string }
  | { kind: "addProduct"; name: string; price: number; stock: number }
  | { kind: "expense"; amount: number; note: string }
  | { kind: "customerPayment"; customerId: string; partyName: string; amount: number }
  | { kind: "supplierPayment"; supplierId: string; partyName: string; amount: number }
  | { kind: "sale"; customerId?: string; productId: string; qty: number; received: number }
  | { kind: "navigate"; view: View }
  | { kind: "bill"; command: string };

export interface AssistantResult { text: string; action?: AssistantAction }

const L = {
  ur: {
    help: "میں یہ کر سکتا ہوں:\n• تلاش: «چاول تلاش کرو» یا «احمد کا بقایا»\n• خلاصہ: «آج کی فروخت» / «خلاصہ بتاؤ»\n• کم اسٹاک: «کم اسٹاک بتاؤ»\n• نیا گاہک: «نیا گاہک شامل کرو احمد خان 03001234567»\n• نیا سامان: «نیا سامان شامل کرو چینی قیمت 180 اسٹاک 50»\n• خرچ: «خرچ 500 چائے»\n• وصولی: «احمد سے 5000 ملے»\n• فروخت: «2 چاول احمد کو فروخت کرو»\n• بل: «بل بناؤ 2 چاول اور 1 تیل» / «بل میں چینی شامل کرو»",
    notFound: (q: string) => `«${q}» نہیں ملا۔ نام دوبارہ واضح بولیں یا «مدد» لکھیں۔`,
    summary: (s: string) => `خلاصہ:\n${s}`,
    added: (what: string) => `✅ ${what} شامل ہو گیا۔`,
    done: (what: string) => `✅ ${what}`,
    lowNone: "تمام اسٹاک ٹھیک ہے، کوئی سامان کم نہیں۔",
    askAmount: "رقم واضح نہیں ہوئی۔ مثال: «خرچ 500 چائے» یا «احمد سے پانچ ہزار ملے»۔",
    askName: "نام واضح نہیں ہوا۔ مثال: «نیا گاہک شامل کرو احمد خان»۔",
  },
  ps: {
    help: "زه دا کولای شم:\n• لټون: «وریجې ولټوه» یا «د احمد پاتې پیسې»\n• لنډیز: «د نن پلور»\n• کم سټاک: «کم سټاک وښیه»\n• نوی پېرودونکی: «نوی پېرودونکی احمد خان»\n• لګښت: «لګښت 500 چای»\n• ترلاسه: «له احمد څخه 5000 ترلاسه شول»\n• پلور: «2 وریجې احمد ته وپلوره»",
    notFound: (q: string) => `«${q}» ونه موندل شو۔ نوم بیا ووایاست یا «مرسته» ولیکئ۔`,
    summary: (s: string) => `لنډیز:\n${s}`,
    added: (what: string) => `✅ ${what} اضافه شو۔`,
    done: (what: string) => `✅ ${what}`,
    lowNone: "ټول سټاک سم دی۔",
    askAmount: "مبلغ روښانه نه شو۔ بېلګه: «لګښت 500 چای»۔",
    askName: "نوم روښانه نه شو۔",
  },
  en: {
    help: "I can:\n• Search: \"find rice\" or \"balance of Ahmed\"\n• Summary: \"today sales\" / \"summary\"\n• Low stock: \"low stock\"\n• Add customer: \"add customer Ahmed Khan 03001234567\"\n• Add product: \"add product Sugar price 180 stock 50\"\n• Expense: \"expense 500 tea\"\n• Received: \"received 5000 from Ahmed\"\n• Sale: \"sell 2 rice to Ahmed\"\n• Bill: \"make bill 2 rice and 1 oil\"",
    notFound: (q: string) => `\"${q}\" not found. Say the name clearly or type \"help\".`,
    summary: (s: string) => `Summary:\n${s}`,
    added: (what: string) => `✅ ${what} added.`,
    done: (what: string) => `✅ ${what}`,
    lowNone: "All stock levels are healthy.",
    askAmount: "Amount not clear. Example: \"expense 500 tea\".",
    askName: "Name not clear. Example: \"add customer Ahmed Khan\".",
  },
} as const;

const clean = (s: string) => normalizeDigits(s).trim();
const has = (s: string, words: string[]) => words.some((w) => s.toLowerCase().includes(w));
const stripWords = (s: string, words: string[]) => {
  let out = " " + s + " ";
  for (const w of words) out = out.split(w).join(" ");
  return out.replace(/\s+/g, " ").trim();
};
function matchByName<T extends { name: string }>(items: T[], query: string): T | undefined {
  const q = query.toLowerCase().trim();
  if (!q) return undefined;
  return items.find((i) => i.name.toLowerCase() === q)
    ?? items.find((i) => q.includes(i.name.toLowerCase()) || i.name.toLowerCase().includes(q))
    ?? items.find((i) => i.name.toLowerCase().split(/\s+/).some((tok) => tok.length > 2 && q.includes(tok)));
}
const phoneIn = (s: string) => s.match(/0?3\d{2}[- ]?\d{7}|\+?\d[\d -]{9,}\d/)?.[0]?.replace(/[ -]/g, "") ?? "";

export function assistantReply(state: AppState, raw: string, lang: "ur" | "ps" | "en"): AssistantResult {
  const t = L[lang] ?? L.ur;
  const input = clean(raw);
  const low = input.toLowerCase();
  const money = (n: number) => fmtMoney(n, state.settings.currency, lang);
  const amount = parseSpokenNumber(input);

  if (!input || has(low, ["مدد", "مرسته", "help", "کیا کر سکتے", "څه کولای"])) return { text: t.help };

  // Navigate
  const navMap: [string[], View][] = [
    [["انوینٹری", "اسٹاک کھولو", "inventory", "موجودي"], "inventory"],
    [["فروخت کھولو", "sales page", "پلور پاڼه"], "sales"],
    [["گاہک کھولو", "customers page", "پېرودونکي"], "customers"],
    [["رپورٹ", "reports", "راپور"], "reports"],
    [["ڈیش بورڈ", "dashboard"], "dashboard"],
  ];
  for (const [words, view] of navMap) if (has(low, words) && has(low, ["کھولو", "open", "پرانیز", "وښیه"])) return { text: t.done(view), action: { kind: "navigate", view } };

  // Low stock
  if (has(low, ["کم اسٹاک", "low stock", "کم سټاک", "اسٹاک کم"])) {
    const lowItems = state.products.filter((p) => p.stock <= p.minStock);
    if (!lowItems.length) return { text: t.lowNone };
    return { text: lowItems.map((p) => `⚠️ ${p.name}: ${p.stock} ${p.unit} (min ${p.minStock})`).join("\n") };
  }

  // Summary / today
  if (has(low, ["خلاصہ", "لنډیز", "summary", "آج کی فروخت", "د نن پلور", "today sales", "today's sales", "منافع", "ګټه", "profit"])) {
    const st = dashboardStats(state);
    const todaySales = state.sales.filter((s) => s.date === today() && s.status !== "returned").reduce((a, s) => a + s.total, 0);
    const lines = [
      `📅 ${today()}: ${money(todaySales)}`,
      `🧾 Sales: ${money(st.totalSales ?? 0)} · Purchases: ${money(st.totalPurchases ?? 0)}`,
      `📈 Profit: ${money(st.netProfit ?? 0)} · Expenses: ${money(st.totalExpenses ?? 0)}`,
      `🤲 Receivables: ${money(st.receivables)} · Payables: ${money(st.payables)}`,
      `💵 Cash: ${money(st.cash)} · Bank: ${money(st.bank)}`,
    ];
    return { text: t.summary(lines.join("\n")) };
  }

  // Add customer / supplier
  if (has(low, ["نیا گاہک", "گاہک شامل", "add customer", "نوی پېرودونکی", "پېرودونکی اضافه"])) {
    const name = stripWords(input, ["نیا گاہک شامل کرو", "نیا گاہک شامل کریں", "گاہک شامل کرو", "add customer", "نوی پېرودونکی", "پېرودونکی اضافه کړه", phoneIn(input)]).trim();
    if (!name) return { text: t.askName };
    return { text: t.added(name), action: { kind: "addCustomer", name, phone: phoneIn(input) } };
  }
  if (has(low, ["نیا سپلائر", "سپلائر شامل", "add supplier", "نوی عرضه کوونکی"])) {
    const name = stripWords(input, ["نیا سپلائر شامل کرو", "سپلائر شامل کرو", "add supplier", "نوی عرضه کوونکی", phoneIn(input)]).trim();
    if (!name) return { text: t.askName };
    return { text: t.added(name), action: { kind: "addSupplier", name, phone: phoneIn(input) } };
  }

  // Add product: name + price + stock
  if (has(low, ["نیا سامان", "سامان شامل", "add product", "نوی محصول", "محصول اضافه"])) {
    const priceM = input.match(/(?:قیمت|بیه|price)\s*([\d,.]+)/i);
    const stockM = input.match(/(?:اسٹاک|سټاک|stock|مقدار)\s*([\d,.]+)/i);
    const name = stripWords(input, ["نیا سامان شامل کرو", "سامان شامل کرو", "add product", "نوی محصول", "محصول اضافه کړه"])
      .replace(/(?:قیمت|بیه|price)\s*[\d,.]+/i, "").replace(/(?:اسٹاک|سټاک|stock|مقدار)\s*[\d,.]+/i, "").trim();
    if (!name) return { text: t.askName };
    const price = priceM ? Number(priceM[1].replace(/,/g, "")) : 0;
    const stock = stockM ? Number(stockM[1].replace(/,/g, "")) : 0;
    return { text: t.added(`${name} · ${money(price)} · stock ${stock}`), action: { kind: "addProduct", name, price, stock } };
  }

  // Expense
  if (has(low, ["خرچ", "لګښت", "expense"])) {
    if (!amount) return { text: t.askAmount };
    const note = stripWords(input, ["خرچ", "لګښت", "expense", String(amount)]).replace(/[\d,]+/g, "").trim() || "Expense";
    return { text: t.done(`${note}: ${money(amount)}`), action: { kind: "expense", amount, note } };
  }

  // Voice bill: hand the command to the Sales bill builder.
  if (has(low, ["بل بناؤ", "بل بنائیں", "بل میں", "بل شامل", "make bill", "bill add", "add to bill", "بل جوړ", "په بل کې"])) {
    const command = input.replace(/بل بناؤ|بل بنائیں|make bill|بل جوړ کړه/gi, "").trim() || input;
    return { text: t.done(lang === "en" ? "Opening bill builder…" : "بل بنانے والا صفحہ کھول رہا ہوں…"), action: { kind: "bill", command } };
  }

  // Sale: sell qty product to customer
  if (has(low, ["فروخت کرو", "فروخت کریں", "sell", "وپلوره", "پلور کړه"])) {
    const product = matchByName(state.products, input);
    if (!product) return { text: t.notFound(input) };
    const customer = matchByName(state.customers, input);
    const qtyM = input.match(/\d+(?:\.\d+)?/);
    const qty = qtyM ? Math.max(1, Number(qtyM[0])) : 1;
    if (qty > product.stock) return { text: `⚠️ ${product.name}: stock ${product.stock} ${product.unit}` };
    const received = has(low, ["نقد", "cash", "نغد"]) ? qty * product.retailPrice : 0;
    return {
      text: t.done(`${product.name} × ${qty} = ${money(qty * product.retailPrice)}${customer ? ` → ${customer.name}` : ""}`),
      action: { kind: "sale", customerId: customer?.id, productId: product.id, qty, received },
    };
  }

  // Payment received from customer / paid to supplier
  if (has(low, ["ملے", "وصول", "received", "ترلاسه", "ادائیگی", "paid", "ورکړل", "دے دیے", "دے دی"])) {
    if (!amount) return { text: t.askAmount };
    const customer = matchByName(state.customers, input);
    const supplier = matchByName(state.suppliers, input);
    const toSupplier = has(low, ["سپلائر", "supplier", "عرضه کوونکی"]) || (!customer && !!supplier);
    if (toSupplier && supplier) return { text: t.done(`${supplier.name}: ${money(amount)}`), action: { kind: "supplierPayment", supplierId: supplier.id, partyName: supplier.name, amount } };
    if (customer) return { text: t.done(`${customer.name}: ${money(amount)}`), action: { kind: "customerPayment", customerId: customer.id, partyName: customer.name, amount } };
    return { text: t.notFound(input) };
  }

  // Balance query
  if (has(low, ["بقایا", "بیلنس", "balance", "پاتې", "کتنے دینے", "کتنے لینے"])) {
    const customer = matchByName(state.customers, input);
    if (customer) {
      const b = customerBalance(state, customer.id);
      return { text: `👤 ${customer.name}\nBought: ${money(b.bought)} · Paid: ${money(b.paid)}\nBalance: ${money(b.balance)}` };
    }
    const supplier = matchByName(state.suppliers, input);
    if (supplier) {
      const b = supplierBalance(state, supplier.id);
      return { text: `🏭 ${supplier.name}\nBalance: ${money(b.balance)}` };
    }
    return { text: t.notFound(input) };
  }

  // Search (default): products, customers, suppliers
  const q = stripWords(input, ["تلاش کرو", "تلاش کریں", "ڈھونڈو", "find", "search", "ولټوه", "لټون"]);
  const products = state.products.filter((p) => matchByName([p], q));
  const customers = state.customers.filter((c) => matchByName([c], q));
  const suppliers = state.suppliers.filter((s) => matchByName([s], q));
  const lines: string[] = [
    ...products.slice(0, 5).map((p) => `📦 ${p.name} · ${money(p.retailPrice)} · stock ${p.stock} ${p.unit}`),
    ...customers.slice(0, 5).map((c) => `👤 ${c.name} ${c.phone} · balance ${money(customerBalance(state, c.id).balance)}`),
    ...suppliers.slice(0, 5).map((s) => `🏭 ${s.name} ${s.phone} · balance ${money(supplierBalance(state, s.id).balance)}`),
  ];
  if (lines.length) return { text: lines.join("\n") };
  return { text: t.notFound(q || input) + "\n\n" + t.help };
}
