"use client";
import { useMemo, useState } from "react";
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from "recharts";
import {
  TrendingUp, TrendingDown, ShoppingCart, ShoppingBag, Receipt, HandCoins,
  CreditCard, Wallet, Landmark, Package, AlertTriangle, Users, Truck, Boxes,
  Plus, ArrowRight,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { dashboardStats, fmtMoney, fmtDate, customerBalance } from "@/lib/calc";
import { Card, Btn, Badge, Empty, TableWrap, Stat } from "@/components/ui";
import type { View } from "@/types";

type Range = "all" | "today" | "7d" | "30d";

const L: Record<string, Record<string, string>> = {
  en: { all: "All time", today: "Today", d7: "Last 7 days", d30: "Last 30 days", daily: "Daily Sales vs Purchases (7 days)", monthly: "Monthly Sales, Purchases & Profit", expCat: "Expenses by Category", outstanding: "Outstanding Customers", inventoryValue: "Inventory Value", viewAll: "View all", manage: "Manage Inventory", soldQty: "Qty Sold", revenue: "Revenue", product: "Product", type: "Type", amount: "Amount", sale: "Sale", purchase: "Purchase", payment: "Payment", expense: "Expense", noLow: "All stock levels are healthy", min: "Min" },
  ur: { all: "تمام وقت", today: "آج", d7: "گزشتہ 7 دن", d30: "گزشتہ 30 دن", daily: "روزانہ فروخت بمقابلہ خریداری (7 دن)", monthly: "ماہانہ فروخت، خریداری اور منافع", expCat: "زمرہ کے مطابق اخراجات", outstanding: "بقایا گاہک", inventoryValue: "انوینٹری کی مالیت", viewAll: "سب دیکھیں", manage: "اسٹاک سنبھالیں", soldQty: "فروخت مقدار", revenue: "آمدنی", product: "مصنوعہ", type: "قسم", amount: "رقم", sale: "فروخت", purchase: "خریداری", payment: "ادائیگی", expense: "خرچ", noLow: "تمام اسٹاک ٹھیک ہے", min: "کم از کم" },
  ps: { all: "ټول وخت", today: "نن", d7: "تېرې 7 ورځې", d30: "تېرې 30 ورځې", daily: "ورځنی پلور د پېرودنې په وړاندې (7 ورځې)", monthly: "میاشتنی پلور، پېرودنې او ګټه", expCat: "د کټګورۍ له مخې لګښتونه", outstanding: "پاتې پېرودونکي", inventoryValue: "د موجودۍ ارزښت", viewAll: "ټول وګورئ", manage: "موجودي اداره کړئ", soldQty: "پلورل شوی مقدار", revenue: "عاید", product: "محصول", type: "ډول", amount: "مبلغ", sale: "پلور", purchase: "پېرودنه", payment: "ورکړه", expense: "لګښت", noLow: "ټول سټاک سم دی", min: "لږ تر لږه" },
};
const PIE_COLORS = ["#059669", "#0ea5e9", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316"];
const isoDaysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };

export default function Dashboard({ go }: { go: (v: View) => void }) {
  const { state, t } = useStore();
  const [range, setRange] = useState<Range>("all");
  const lang = state.settings.lang;
  const cur = state.settings.currency;
  const l = (k: string) => L[lang]?.[k] ?? L.en[k] ?? k;
  const money = (n: number) => fmtMoney(n, cur, lang);
  const stats = useMemo(() => dashboardStats(state), [state]);

  const from = range === "today" ? isoDaysAgo(0) : range === "7d" ? isoDaysAgo(6) : range === "30d" ? isoDaysAgo(29) : "0000-01-01";
  const inRange = (d: string) => d >= from;
  const period = useMemo(() => {
    const sales = state.sales.filter((s) => s.status !== "returned" && inRange(s.date));
    const purchases = state.purchases.filter((p) => p.status !== "returned" && inRange(p.date));
    const expenses = state.expenses.filter((e) => inRange(e.date)).reduce((a, e) => a + e.amount, 0);
    const gross = sales.reduce((a, s) => a + s.profit, 0);
    const otherIncome = state.payments.filter((p) => p.kind === "income" && inRange(p.date)).reduce((a, p) => a + p.amount, 0);
    return {
      sales: sales.reduce((a, s) => a + s.total, 0),
      purchases: purchases.reduce((a, p) => a + p.total, 0),
      gross, expenses, net: gross + otherIncome - expenses,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, range]);

  const daily = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const date = isoDaysAgo(6 - i);
    return {
      date: fmtDate(date, lang),
      [t("sales")]: state.sales.filter((s) => s.date === date && s.status !== "returned").reduce((a, s) => a + s.total, 0),
      [t("purchases")]: state.purchases.filter((p) => p.date === date && p.status !== "returned").reduce((a, p) => a + p.total, 0),
    };
  }), [state, lang, t]);

  const monthly = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - i));
    const key = d.toISOString().slice(0, 7);
    const sales = state.sales.filter((s) => s.date.startsWith(key) && s.status !== "returned");
    return {
      month: new Intl.DateTimeFormat(lang === "en" ? "en-GB" : lang === "ur" ? "ur-PK" : "ps-AF", { month: "short", year: "2-digit" }).format(d),
      [t("sales")]: sales.reduce((a, s) => a + s.total, 0),
      [t("purchases")]: state.purchases.filter((p) => p.date.startsWith(key) && p.status !== "returned").reduce((a, p) => a + p.total, 0),
      [t("grossProfit")]: sales.reduce((a, s) => a + s.profit, 0),
    };
  }), [state, lang, t]);

  const expensePie = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of state.expenses) map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [state]);

  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const s of state.sales) {
      if (s.status === "returned") continue;
      for (const item of s.items) {
        const cur2 = map.get(item.productId) ?? { name: item.name, qty: 0, revenue: 0 };
        cur2.qty += item.qty; cur2.revenue += item.qty * item.price - item.discount;
        map.set(item.productId, cur2);
      }
    }
    return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  }, [state]);

  const outstanding = useMemo(() => state.customers
    .map((c) => ({ customer: c, balance: customerBalance(state, c.id).balance }))
    .filter((x) => x.balance > 0).sort((a, b) => b.balance - a.balance).slice(0, 5), [state]);

  const recent = useMemo(() => {
    const rows: { id: string; date: string; type: string; label: string; amount: number; tone: "green" | "red" | "amber" | "slate"; view: View }[] = [
      ...state.sales.map((s) => ({ id: "s" + s.id, date: s.date, type: l("sale"), label: `${s.invoiceNo} · ${s.customerName}`, amount: s.total, tone: "green" as const, view: "sales" as View })),
      ...state.purchases.map((p) => ({ id: "p" + p.id, date: p.date, type: l("purchase"), label: `${p.invoiceNo} · ${p.supplierName}`, amount: p.total, tone: "amber" as const, view: "purchases" as View })),
      ...state.payments.map((p) => ({ id: "pay" + p.id, date: p.date, type: l("payment"), label: `${p.partyName} · ${p.method}`, amount: p.amount, tone: "slate" as const, view: "accounting" as View })),
      ...state.expenses.map((e) => ({ id: "e" + e.id, date: e.date, type: l("expense"), label: e.category + (e.note ? ` · ${e.note}` : ""), amount: e.amount, tone: "red" as const, view: "accounting" as View })),
    ];
    return rows.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, lang]);

  const tone = {
    green: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    blue: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
    amber: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    red: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
    violet: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
    slate: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  };
  const ranges: { key: Range; label: string }[] = [
    { key: "all", label: l("all") }, { key: "today", label: l("today") },
    { key: "7d", label: l("d7") }, { key: "30d", label: l("d30") },
  ];
  const axisTick = { fontSize: 10, fill: "#94a3b8" };
  const tipFmt = (v: unknown) => money(Number(v ?? 0));

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div>
          <h2 className="text-lg font-bold sm:text-xl">{t("dashboard")}</h2>
          <p className="truncate text-xs text-slate-500 sm:text-sm dark:text-slate-400">{state.business.name} · {fmtDate(isoDaysAgo(0), lang)}</p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <div className="grid grid-cols-4 rounded-xl border border-slate-200 p-1 dark:border-slate-700 sm:flex" role="group" aria-label="Date range">
            {ranges.map((r) => (
              <button key={r.key} type="button" onClick={() => setRange(r.key)}
                className={`truncate rounded-lg px-1.5 py-1.5 text-xs sm:px-3 sm:text-sm font-medium transition ${range === r.key ? "bg-emerald-600 text-white" : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"}`}>
                {r.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1.5 sm:flex sm:gap-2">
            <Btn onClick={() => go("sales")}><Plus size={15} /><span className="truncate">{t("newSale")}</span></Btn>
            <Btn variant="soft" onClick={() => go("purchases")}><Plus size={15} /><span className="truncate">{t("newPurchase")}</span></Btn>
            <Btn variant="ghost" onClick={() => go("inventory")}><Plus size={15} /><span className="truncate">{t("addProduct")}</span></Btn>
          </div>
        </div>
      </div>

      <Card className="!p-3 sm:!p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold">{l("monthly")}</div>
          <Badge tone={period.net >= 0 ? "green" : "red"}>{t("netProfit")}: {money(period.net)}{period.sales > 0 ? ` · ${Math.round((period.net / period.sales) * 100)}%` : ""}</Badge>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center text-[11px] text-slate-500 dark:text-slate-400 sm:text-xs">
          <div className="rounded-lg bg-emerald-50 px-1 py-2 dark:bg-emerald-950"><div className="truncate font-bold text-emerald-700 dark:text-emerald-300">{money(period.sales)}</div>{t("sales")}</div>
          <div className="rounded-lg bg-amber-50 px-1 py-2 dark:bg-amber-950"><div className="truncate font-bold text-amber-700 dark:text-amber-300">{money(period.purchases)}</div>{t("purchases")}</div>
          <div className="rounded-lg bg-red-50 px-1 py-2 dark:bg-red-950"><div className="truncate font-bold text-red-600 dark:text-red-300">{money(period.expenses)}</div>{t("expenses")}</div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-4">
        <Stat label={t("totalSales")} value={money(period.sales)} icon={<ShoppingCart size={20} />} tone={tone.green} />
        <Stat label={t("totalPurchases")} value={money(period.purchases)} icon={<ShoppingBag size={20} />} tone={tone.amber} />
        <Stat label={t("grossProfit")} value={money(period.gross)} icon={<TrendingUp size={20} />} tone={tone.green} />
        <Stat label={t("netProfit")} value={money(period.net)} icon={period.net >= 0 ? <TrendingUp size={20} /> : <TrendingDown size={20} />} tone={period.net >= 0 ? tone.violet : tone.red} />
        <Stat label={t("expenses")} value={money(period.expenses)} icon={<Receipt size={20} />} tone={tone.red} />
        <Stat label={t("receivables")} value={money(stats.receivables)} icon={<HandCoins size={20} />} tone={tone.blue} />
        <Stat label={t("payables")} value={money(stats.payables)} icon={<CreditCard size={20} />} tone={tone.amber} />
        <Stat label={t("cash")} value={money(stats.cash)} icon={<Wallet size={20} />} tone={tone.green} />
        <Stat label={t("bank")} value={money(stats.bank)} icon={<Landmark size={20} />} tone={tone.blue} />
        <Stat label={t("products")} value={String(stats.products)} icon={<Package size={20} />} tone={tone.slate} />
        <Stat label={t("lowStock")} value={String(stats.lowStock.length)} icon={<AlertTriangle size={20} />} tone={stats.lowStock.length ? tone.red : tone.slate} />
        <Stat label={t("customers")} value={String(stats.customers)} icon={<Users size={20} />} tone={tone.violet} />
        <Stat label={t("suppliers")} value={String(stats.suppliers)} icon={<Truck size={20} />} tone={tone.amber} />
        <Stat label={l("inventoryValue")} value={money(stats.inventoryValue)} icon={<Boxes size={20} />} tone={tone.blue} />
      </div>

      <div className="grid gap-3 sm:gap-4 xl:grid-cols-2">
        <Card>
          <h3 className="mb-2 text-[15px] font-bold sm:mb-3 sm:text-base">{l("daily")}</h3>
          <div dir="ltr" className="h-[205px] sm:h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={daily}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={axisTick} />
                <YAxis tick={axisTick} width={44} tickFormatter={(v: number) => v.toLocaleString()} />
                <Tooltip formatter={tipFmt} />
                <Legend />
                <Bar dataKey={t("sales")} fill="#059669" radius={[6, 6, 0, 0]} />
                <Bar dataKey={t("purchases")} fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <h3 className="mb-2 text-[15px] font-bold sm:mb-3 sm:text-base">{l("monthly")}</h3>
          <div dir="ltr" className="h-[205px] sm:h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={axisTick} />
                <YAxis tick={axisTick} width={44} tickFormatter={(v: number) => v.toLocaleString()} />
                <Tooltip formatter={tipFmt} />
                <Legend />
                <Line type="monotone" dataKey={t("sales")} stroke="#059669" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey={t("purchases")} stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey={t("grossProfit")} stroke="#0ea5e9" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid gap-3 sm:gap-4 xl:grid-cols-3">
        <Card>
          <h3 className="mb-2 text-[15px] font-bold sm:mb-3 sm:text-base">{l("expCat")}</h3>
          {expensePie.length === 0 ? <Empty text={t("noData")} /> : (
            <div dir="ltr">
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={expensePie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={68} paddingAngle={2}>
                    {expensePie.map((entry, i) => <Cell key={entry.name} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={tipFmt} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold">{t("topProducts")}</h3>
            <Btn variant="ghost" className="!px-2 !py-1 text-xs" onClick={() => go("reports")}>{l("viewAll")}<ArrowRight size={14} className="rtl:rotate-180" /></Btn>
          </div>
          {topProducts.length === 0 ? <Empty text={t("noData")} /> : (
            <TableWrap>
              <thead><tr><th>{l("product")}</th><th>{l("soldQty")}</th><th>{l("revenue")}</th></tr></thead>
              <tbody>
                {topProducts.map((p) => (
                  <tr key={p.name}><td className="font-medium">{p.name}</td><td>{p.qty}</td><td>{money(p.revenue)}</td></tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold">{l("outstanding")}</h3>
            <Btn variant="ghost" className="!px-2 !py-1 text-xs" onClick={() => go("customers")}>{l("viewAll")}<ArrowRight size={14} className="rtl:rotate-180" /></Btn>
          </div>
          {outstanding.length === 0 ? <Empty text={t("noData")} /> : (
            <ul className="space-y-2">
              {outstanding.map(({ customer, balance }) => (
                <li key={customer.id}>
                  <button type="button" onClick={() => go("customers")} className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-2 text-start hover:bg-slate-50 dark:hover:bg-slate-800">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{customer.name}</span>
                      <span className="block text-xs text-slate-400" dir="ltr">{customer.phone}</span>
                    </span>
                    <Badge tone="amber">{money(balance)}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-3 sm:gap-4 xl:grid-cols-2">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold">{t("recentTransactions")}</h3>
            <Btn variant="ghost" className="!px-2 !py-1 text-xs" onClick={() => go("accounting")}>{l("viewAll")}<ArrowRight size={14} className="rtl:rotate-180" /></Btn>
          </div>
          {recent.length === 0 ? <Empty text={t("noData")} /> : (
            <TableWrap>
              <thead><tr><th>{t("date")}</th><th>{l("type")}</th><th>{t("name")}</th><th>{l("amount")}</th></tr></thead>
              <tbody>
                {recent.map((r) => (
                  <tr key={r.id} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800" onClick={() => go(r.view)}>
                    <td className="whitespace-nowrap">{fmtDate(r.date, lang)}</td>
                    <td><Badge tone={r.tone}>{r.type}</Badge></td>
                    <td>{r.label}</td>
                    <td className="whitespace-nowrap font-medium">{money(r.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold">{t("lowStock")} {stats.lowStock.length > 0 && <Badge tone="red">{stats.lowStock.length}</Badge>}</h3>
            <Btn variant="soft" className="!px-2.5 !py-1 text-xs" onClick={() => go("inventory")}>{l("manage")}<ArrowRight size={14} className="rtl:rotate-180" /></Btn>
          </div>
          {stats.lowStock.length === 0 ? <Empty text={l("noLow")} /> : (
            <ul className="space-y-2">
              {stats.lowStock.slice(0, 8).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{p.name}</span>
                    <span className="block text-xs text-slate-400">{p.category} · {l("min")}: {p.minStock} {p.unit}</span>
                  </span>
                  <Badge tone={p.stock <= 0 ? "red" : "amber"}>{p.stock} {p.unit}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
