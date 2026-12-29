"use client";
import React, { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { fmtMoney, fmtDate, dashboardStats, downloadCSV, uid, today } from "@/lib/calc";
import { Card, Btn, Input, Select, Field, Modal, Badge, Empty, TableWrap, Stat } from "@/components/ui";
import type { Account, Expense } from "@/types";
import { Wallet, Landmark, TrendingUp, TrendingDown, Printer, Download, Plus, Pencil, Trash2, ArrowLeftRight } from "lucide-react";

type Tab = "cashbook" | "expenses" | "income" | "bank" | "journal" | "trial" | "pl" | "bs" | "cashflow";
const TABS: { id: Tab; label: string }[] = [
  { id: "cashbook", label: "Cash Book" }, { id: "expenses", label: "Expenses" }, { id: "income", label: "Income" },
  { id: "bank", label: "Bank Accounts" }, { id: "journal", label: "Journal" }, { id: "trial", label: "Trial Balance" },
  { id: "pl", label: "Profit & Loss" }, { id: "bs", label: "Balance Sheet" }, { id: "cashflow", label: "Cash Flow" },
];
const EXP_CATS = ["Rent", "Salaries", "Transport", "Utilities", "Marketing", "Maintenance", "Tax / Fees", "Other"];

export default function Accounting() {
  const { state, t, update, notify, recordPayment } = useStore();
  const [tab, setTab] = useState<Tab>("cashbook");
  const cur = state.settings.currency, lang = state.settings.lang;
  const m = (n: number) => fmtMoney(n, cur, lang);
  const stats = dashboardStats(state);

  // ---- Cash book ----
  const cashRows = useMemo(() => {
    type R = { date: string; desc: string; source: string; inn: number; out: number };
    const rows: R[] = [];
    state.sales.filter((s) => s.status !== "returned" && s.received > 0).forEach((s) =>
      rows.push({ date: s.date, desc: `Sale ${s.invoiceNo} — ${s.customerName}`, source: "Sales", inn: s.received, out: 0 }));
    state.purchases.filter((p) => p.status !== "returned" && p.paid > 0).forEach((p) =>
      rows.push({ date: p.date, desc: `Purchase ${p.invoiceNo} — ${p.supplierName}`, source: "Purchases", inn: 0, out: p.paid }));
    state.payments.forEach((p) => {
      if (p.kind === "customer_in" || p.kind === "income") rows.push({ date: p.date, desc: `${p.partyName} ${p.note ? "— " + p.note : ""} (${p.method})`, source: p.kind === "income" ? "Income" : "Customer payment", inn: p.amount, out: 0 });
      else if (p.kind === "supplier_out" || p.kind === "expense") rows.push({ date: p.date, desc: `${p.partyName} ${p.note ? "— " + p.note : ""} (${p.method})`, source: p.kind === "expense" ? "Expense payment" : "Supplier payment", inn: 0, out: p.amount });
      else rows.push({ date: p.date, desc: `Transfer — ${p.partyName} ${p.note}`, source: "Transfer (internal)", inn: 0, out: 0 });
    });
    state.expenses.forEach((e) => rows.push({ date: e.date, desc: `${e.category}${e.note ? " — " + e.note : ""}`, source: "Expenses", inn: 0, out: e.amount }));
    rows.sort((a, b) => a.date.localeCompare(b.date));
    let bal = 0;
    return rows.map((r) => ({ ...r, balance: (bal += r.inn - r.out) }));
  }, [state]);

  // ---- Expenses CRUD ----
  const [expOpen, setExpOpen] = useState(false);
  const [expEdit, setExpEdit] = useState<Expense | null>(null);
  const [expForm, setExpForm] = useState({ date: today(), category: "Rent", amount: "", note: "" });
  const openExpense = (e?: Expense) => {
    setExpEdit(e ?? null);
    setExpForm(e ? { date: e.date, category: e.category, amount: String(e.amount), note: e.note } : { date: today(), category: "Rent", amount: "", note: "" });
    setExpOpen(true);
  };
  const saveExpense = () => {
    const amount = Number(expForm.amount);
    if (!amount || amount <= 0) { notify("Enter a valid amount"); return; }
    update((s) => {
      if (expEdit) { const x = s.expenses.find((e) => e.id === expEdit.id); if (x) Object.assign(x, { ...expForm, amount }); }
      else {
        const exp = { id: uid(), ...expForm, amount };
        s.expenses.unshift(exp);
        s.journal.unshift({ id: uid(), date: exp.date, memo: "Expense " + exp.category, refId: exp.id, lines: [
          { account: "Expense: " + exp.category, debit: amount, credit: 0 },
          { account: "Cash in Hand", debit: 0, credit: amount },
        ] });
      }
      return s;
    }, expEdit ? "edit expense" : "add expense " + expForm.category);
    setExpOpen(false); notify("Expense saved");
  };
  const deleteExpense = (e: Expense) => {
    if (!window.confirm(t("confirmDelete"))) return;
    update((s) => { s.expenses = s.expenses.filter((x) => x.id !== e.id); return s; }, "delete expense");
    notify("Expense deleted");
  };

  // ---- Income ----
  const [incForm, setIncForm] = useState({ partyName: "", amount: "", method: "Cash", note: "", date: today() });
  const incomes = state.payments.filter((p) => p.kind === "income");
  const saveIncome = () => {
    const amount = Number(incForm.amount);
    if (!incForm.partyName.trim() || !amount || amount <= 0) { notify("Enter source and a valid amount"); return; }
    recordPayment({ kind: "income", partyName: incForm.partyName.trim(), amount, method: incForm.method, note: incForm.note, date: incForm.date });
    setIncForm({ partyName: "", amount: "", method: "Cash", note: "", date: today() });
  };

  // ---- Bank / accounts / transfer ----
  const moneyAccounts = state.accounts.filter((a) => a.type === "cash" || a.type === "bank");
  // Cash balance is derived from trading activity; transfers to/from cash are
  // reflected via their journal entries so cash<->bank moves stay consistent.
  const cashTransferAdj = (accountName: string) => state.journal
    .filter((j) => j.memo.startsWith("Transfer "))
    .flatMap((j) => j.lines)
    .filter((l) => l.account === accountName)
    .reduce((a, l) => a + l.debit - l.credit, 0);
  const [accOpen, setAccOpen] = useState(false);
  const [accForm, setAccForm] = useState({ name: "", type: "bank" as Account["type"], balance: "0" });
  const saveAccount = () => {
    if (!accForm.name.trim()) { notify("Enter account name"); return; }
    update((s) => { s.accounts.push({ id: uid(), name: accForm.name.trim(), type: accForm.type, balance: Number(accForm.balance) || 0 }); return s; }, "add account " + accForm.name);
    setAccOpen(false); setAccForm({ name: "", type: "bank", balance: "0" }); notify("Account added");
  };
  const [trForm, setTrForm] = useState({ fromId: "", toId: "", amount: "", note: "" });
  const doTransfer = () => {
    const amount = Number(trForm.amount);
    const from = moneyAccounts.find((a) => a.id === trForm.fromId) ?? moneyAccounts[0];
    const to = moneyAccounts.find((a) => a.id === trForm.toId) ?? moneyAccounts[1];
    if (!from || !to || from.id === to.id) { notify("Choose two different accounts"); return; }
    if (!amount || amount <= 0) { notify("Enter a valid amount"); return; }
    update((s) => {
      const f = s.accounts.find((a) => a.id === from.id); const tt = s.accounts.find((a) => a.id === to.id);
      if (f) f.balance -= amount; if (tt) tt.balance += amount;
      s.payments.unshift({ id: uid(), date: today(), kind: "transfer", partyName: `${from.name} → ${to.name}`, amount, method: "Transfer", note: trForm.note });
      s.journal.unshift({ id: uid(), date: today(), memo: `Transfer ${from.name} → ${to.name}`, lines: [{ account: to.name, debit: amount, credit: 0 }, { account: from.name, debit: 0, credit: amount }] });
      return s;
    }, "transfer " + amount);
    setTrForm({ fromId: "", toId: "", amount: "", note: "" }); notify("Transfer recorded");
  };

  // ---- Trial balance / P&L / BS / cash flow ----
  const trial = useMemo(() => {
    const map = new Map<string, { debit: number; credit: number }>();
    state.journal.forEach((j) => j.lines.forEach((l) => {
      const cur2 = map.get(l.account) ?? { debit: 0, credit: 0 };
      cur2.debit += l.debit; cur2.credit += l.credit; map.set(l.account, cur2);
    }));
    return [...map.entries()].map(([account, v]) => ({ account, ...v, balance: v.debit - v.credit })).sort((a, b) => a.account.localeCompare(b.account));
  }, [state.journal]);

  const salesTotal = state.sales.filter((s) => s.status !== "returned").reduce((a, s) => a + (s.total - s.tax), 0); // revenue ex-tax, matches sale profit
  const cogs = state.sales.filter((s) => s.status !== "returned").reduce((a, s) => a + s.cogs, 0);
  const otherIncome = incomes.reduce((a, p) => a + p.amount, 0);
  const expByCat = useMemo(() => {
    const map = new Map<string, number>();
    state.expenses.forEach((e) => map.set(e.category, (map.get(e.category) ?? 0) + e.amount));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [state.expenses]);
  const netProfit = salesTotal - cogs + otherIncome - stats.totalExpenses;

  const assets = [
    { label: "Inventory", value: stats.inventoryValue }, { label: "Cash in Hand", value: stats.cash },
    { label: "Bank Accounts", value: stats.bank }, { label: "Accounts Receivable", value: stats.receivables },
  ];
  const totalAssets = assets.reduce((a, x) => a + x.value, 0);
  const equity = totalAssets - stats.payables;

  const cfIn = [
    { label: "Cash received from sales", value: state.sales.filter((s) => s.status !== "returned").reduce((a, s) => a + s.received, 0) },
    { label: "Customer payments received", value: state.payments.filter((p) => p.kind === "customer_in").reduce((a, p) => a + p.amount, 0) },
    { label: "Other income", value: otherIncome },
  ];
  const cfOut = [
    { label: "Paid for purchases", value: state.purchases.filter((p) => p.status !== "returned").reduce((a, p) => a + p.paid, 0) },
    { label: "Supplier payments", value: state.payments.filter((p) => p.kind === "supplier_out").reduce((a, p) => a + p.amount, 0) },
    { label: "Expenses paid", value: stats.totalExpenses },
  ];
  const cfNet = cfIn.reduce((a, x) => a + x.value, 0) - cfOut.reduce((a, x) => a + x.value, 0);

  const csvForTab = (): (string | number)[][] => {
    switch (tab) {
      case "cashbook": return [["Date", "Description", "Source", "In", "Out", "Balance"], ...cashRows.map((r) => [r.date, r.desc, r.source, r.inn, r.out, r.balance])];
      case "expenses": return [["Date", "Category", "Note", "Amount"], ...state.expenses.map((e) => [e.date, e.category, e.note, e.amount])];
      case "income": return [["Date", "Source", "Method", "Note", "Amount"], ...incomes.map((p) => [p.date, p.partyName, p.method, p.note, p.amount])];
      case "bank": return [["Account", "Type", "Balance"], ...moneyAccounts.map((a) => [a.name, a.type, a.balance])];
      case "journal": return [["Date", "Memo", "Account", "Debit", "Credit"], ...state.journal.flatMap((j) => j.lines.map((l) => [j.date, j.memo, l.account, l.debit, l.credit] as (string | number)[]))];
      case "trial": return [["Account", "Debit", "Credit", "Balance"], ...trial.map((r) => [r.account, r.debit, r.credit, r.balance])];
      case "pl": return [["Item", "Amount"], ["Sales Revenue", salesTotal], ["Cost of Goods Sold", -cogs], ["Gross Profit", salesTotal - cogs], ["Other Income", otherIncome], ...expByCat.map(([c, v]) => ["Expense: " + c, -v] as (string | number)[]), ["Net Profit", netProfit]];
      case "bs": return [["Item", "Amount"], ...assets.map((a) => [a.label, a.value] as (string | number)[]), ["Total Assets", totalAssets], ["Accounts Payable", stats.payables], ["Owner Equity (plug)", equity]];
      case "cashflow": return [["Item", "Amount"], ...cfIn.map((x) => [x.label, x.value] as (string | number)[]), ...cfOut.map((x) => [x.label, -x.value] as (string | number)[]), ["Net Cash Flow", cfNet]];
    }
  };

  const Row = ({ label, value, bold, tone }: { label: string; value: number; bold?: boolean; tone?: string }) => (
    <div className={`flex items-center justify-between border-b border-slate-100 py-2 dark:border-slate-800 ${bold ? "font-bold" : ""}`}>
      <span>{label}</span><span className={tone ?? ""}>{m(value)}</span>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold sm:text-xl">{t("accounting")}</h2>
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={() => downloadCSV(`accounting-${tab}.csv`, csvForTab())}><Download size={16} />{t("exportCSV")}</Btn>
          <Btn variant="ghost" onClick={() => window.print()}><Printer size={16} />{t("print")}</Btn>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Stat label={t("cash")} value={m(stats.cash)} icon={<Wallet size={20} />} tone="bg-emerald-100 text-emerald-700 dark:bg-emerald-950" />
        <Stat label={t("bank")} value={m(stats.bank)} icon={<Landmark size={20} />} tone="bg-sky-100 text-sky-700 dark:bg-sky-950" />
        <Stat label={t("receivables")} value={m(stats.receivables)} icon={<TrendingUp size={20} />} tone="bg-amber-100 text-amber-700 dark:bg-amber-950" />
        <Stat label={t("payables")} value={m(stats.payables)} icon={<TrendingDown size={20} />} tone="bg-red-100 text-red-700 dark:bg-red-950" />
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((x) => (
          <button key={x.id} onClick={() => setTab(x.id)}
            className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium ${tab === x.id ? "bg-emerald-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"}`}>
            {x.id === "cashbook" ? t("cashBook") : x.id === "trial" ? t("trialBalance") : x.id === "pl" ? t("profitLoss") : x.id === "bs" ? t("balanceSheet") : x.id === "cashflow" ? t("cashFlow") : x.id === "expenses" ? t("expenses") : x.label}
          </button>
        ))}
      </div>

      {tab === "cashbook" && (
        cashRows.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
          <TableWrap><thead><tr><th>{t("date")}</th><th>Description</th><th>Source</th><th>In</th><th>Out</th><th>{t("balance")}</th></tr></thead>
            <tbody>{[...cashRows].reverse().map((r, i) => (
              <tr key={i}><td>{fmtDate(r.date, lang)}</td><td>{r.desc}</td><td><Badge>{r.source}</Badge></td>
                <td className="text-emerald-600">{r.inn ? m(r.inn) : "—"}</td><td className="text-red-600">{r.out ? m(r.out) : "—"}</td>
                <td className="font-semibold">{m(r.balance)}</td></tr>))}
            </tbody></TableWrap>
        ))}

      {tab === "expenses" && (
        <div className="space-y-3">
          <div className="flex justify-between"><span className="text-sm text-slate-500">{t("total")}: <b>{m(stats.totalExpenses)}</b></span>
            <Btn onClick={() => openExpense()}><Plus size={16} />{t("addExpense")}</Btn></div>
          {state.expenses.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
            <TableWrap><thead><tr><th>{t("date")}</th><th>{t("category")}</th><th>{t("notes")}</th><th>{t("total")}</th><th>{t("actions")}</th></tr></thead>
              <tbody>{state.expenses.map((e) => (
                <tr key={e.id}><td>{fmtDate(e.date, lang)}</td><td><Badge tone="amber">{e.category}</Badge></td><td>{e.note}</td><td className="font-semibold">{m(e.amount)}</td>
                  <td><div className="flex gap-1"><Btn variant="ghost" onClick={() => openExpense(e)}><Pencil size={14} /></Btn>
                    <Btn variant="danger" onClick={() => deleteExpense(e)}><Trash2 size={14} /></Btn></div></td></tr>))}
              </tbody></TableWrap>)}
        </div>)}

      {tab === "income" && (
        <div className="space-y-3">
          <Card><h3 className="mb-3 font-bold">Record Income</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Field label="Source"><Input value={incForm.partyName} onChange={(e) => setIncForm({ ...incForm, partyName: e.target.value })} placeholder="e.g. Delivery charges" /></Field>
              <Field label={t("total")}><Input type="number" min="0" value={incForm.amount} onChange={(e) => setIncForm({ ...incForm, amount: e.target.value })} /></Field>
              <Field label="Method"><Select value={incForm.method} onChange={(e) => setIncForm({ ...incForm, method: e.target.value })}><option>Cash</option><option>Bank</option><option>JazzCash</option><option>EasyPaisa</option></Select></Field>
              <Field label={t("date")}><Input type="date" value={incForm.date} onChange={(e) => setIncForm({ ...incForm, date: e.target.value })} /></Field>
              <Field label={t("notes")}><Input value={incForm.note} onChange={(e) => setIncForm({ ...incForm, note: e.target.value })} /></Field>
            </div>
            <Btn className="mt-3" onClick={saveIncome}><Plus size={16} />{t("add")}</Btn>
          </Card>
          {incomes.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
            <TableWrap><thead><tr><th>{t("date")}</th><th>Source</th><th>Method</th><th>{t("notes")}</th><th>{t("total")}</th></tr></thead>
              <tbody>{incomes.map((p) => <tr key={p.id}><td>{fmtDate(p.date, lang)}</td><td>{p.partyName}</td><td>{p.method}</td><td>{p.note}</td><td className="font-semibold text-emerald-600">{m(p.amount)}</td></tr>)}</tbody></TableWrap>)}
        </div>)}

      {tab === "bank" && (
        <div className="space-y-3">
          <div className="flex justify-end"><Btn onClick={() => setAccOpen(true)}><Plus size={16} />Add Account</Btn></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {moneyAccounts.map((a) => (
              <Card key={a.id}><div className="flex items-center justify-between"><span className="font-bold">{a.name}</span><Badge tone={a.type === "bank" ? "green" : "amber"}>{a.type}</Badge></div>
                <div className="mt-2 text-2xl font-bold">{m(a.type === "cash" ? stats.cash + cashTransferAdj(a.name) : a.balance)}</div>
                {a.type === "cash" && <p className="mt-1 text-xs text-slate-400">Computed from cash book activity</p>}</Card>))}
          </div>
          <Card><h3 className="mb-3 flex items-center gap-2 font-bold"><ArrowLeftRight size={18} />Transfer between Cash / Bank</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="From"><Select value={trForm.fromId} onChange={(e) => setTrForm({ ...trForm, fromId: e.target.value })}><option value="">Select…</option>{moneyAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
              <Field label="To"><Select value={trForm.toId} onChange={(e) => setTrForm({ ...trForm, toId: e.target.value })}><option value="">Select…</option>{moneyAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
              <Field label={t("total")}><Input type="number" min="0" value={trForm.amount} onChange={(e) => setTrForm({ ...trForm, amount: e.target.value })} /></Field>
              <Field label={t("notes")}><Input value={trForm.note} onChange={(e) => setTrForm({ ...trForm, note: e.target.value })} /></Field>
            </div>
            <Btn className="mt-3" onClick={doTransfer}><ArrowLeftRight size={16} />{t("transfer")}</Btn>
            <p className="mt-2 text-xs text-slate-400">Recorded as a transfer payment plus a balanced journal entry.</p>
          </Card>
          {state.payments.filter((p) => p.kind === "transfer").length > 0 && (
            <TableWrap><thead><tr><th>{t("date")}</th><th>Transfer</th><th>{t("notes")}</th><th>{t("total")}</th></tr></thead>
              <tbody>{state.payments.filter((p) => p.kind === "transfer").map((p) => <tr key={p.id}><td>{fmtDate(p.date, lang)}</td><td>{p.partyName}</td><td>{p.note}</td><td className="font-semibold">{m(p.amount)}</td></tr>)}</tbody></TableWrap>)}
        </div>)}

      {tab === "journal" && (
        state.journal.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
          <TableWrap><thead><tr><th>{t("date")}</th><th>Memo / Account</th><th>Debit</th><th>Credit</th><th>Balanced</th></tr></thead>
            <tbody>{state.journal.flatMap((j) => {
              const d = j.lines.reduce((a, l) => a + l.debit, 0), c = j.lines.reduce((a, l) => a + l.credit, 0);
              return j.lines.map((l, i) => (
                <tr key={j.id + i}><td>{i === 0 ? fmtDate(j.date, lang) : ""}</td>
                  <td>{i === 0 && <div className="font-semibold">{j.memo}</div>}<span className={l.credit ? "ps-6 text-slate-500" : ""}>{l.account}</span></td>
                  <td>{l.debit ? m(l.debit) : "—"}</td><td>{l.credit ? m(l.credit) : "—"}</td>
                  <td>{i === 0 ? (Math.abs(d - c) < 0.01 ? <Badge tone="green">✓ Balanced</Badge> : <Badge tone="red">✗ {m(d - c)}</Badge>) : ""}</td></tr>));
            })}</tbody></TableWrap>))}

      {tab === "trial" && (
        trial.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
          <TableWrap><thead><tr><th>Account</th><th>Debit</th><th>Credit</th><th>{t("balance")}</th></tr></thead>
            <tbody>{trial.map((r) => <tr key={r.account}><td className="font-medium">{r.account}</td><td>{m(r.debit)}</td><td>{m(r.credit)}</td><td className="font-semibold">{m(r.balance)}</td></tr>)}
              <tr className="font-bold"><td>{t("total")}</td><td>{m(trial.reduce((a, r) => a + r.debit, 0))}</td><td>{m(trial.reduce((a, r) => a + r.credit, 0))}</td>
                <td>{Math.abs(trial.reduce((a, r) => a + r.balance, 0)) < 0.01 ? <Badge tone="green">✓ Balanced</Badge> : <Badge tone="red">Difference {m(trial.reduce((a, r) => a + r.balance, 0))}</Badge>}</td></tr>
            </tbody></TableWrap>))}

      {tab === "pl" && (
        <Card className="mx-auto max-w-2xl"><h3 className="mb-2 font-bold">{t("profitLoss")}</h3>
          <Row label="Sales Revenue" value={salesTotal} />
          <Row label="Cost of Goods Sold" value={-cogs} tone="text-red-600" />
          <Row label={t("grossProfit")} value={salesTotal - cogs} bold />
          <Row label="Other Income" value={otherIncome} tone="text-emerald-600" />
          {expByCat.map(([c, v]) => <Row key={c} label={`Expense — ${c}`} value={-v} tone="text-red-600" />)}
          <Row label={t("netProfit")} value={netProfit} bold tone={netProfit >= 0 ? "text-emerald-600" : "text-red-600"} />
        </Card>)}

      {tab === "bs" && (
        <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-2">
          <Card><h3 className="mb-2 font-bold">Assets</h3>
            {assets.map((a) => <Row key={a.label} label={a.label} value={a.value} />)}
            <Row label="Total Assets" value={totalAssets} bold /></Card>
          <Card><h3 className="mb-2 font-bold">Liabilities &amp; Equity</h3>
            <Row label="Accounts Payable" value={stats.payables} />
            <Row label="Owner Equity (balancing figure)" value={equity} />
            <Row label="Total Liabilities & Equity" value={stats.payables + equity} bold />
            <p className="mt-2 text-xs text-slate-400">Equity is the balancing plug (assets − payables) in this local Phase 1 ledger; opening capital accounts arrive with full double-entry in Phase 2.</p></Card>
        </div>)}

      {tab === "cashflow" && (
        <Card className="mx-auto max-w-2xl"><h3 className="mb-2 font-bold">{t("cashFlow")} — Operating</h3>
          <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Cash In</p>
          {cfIn.map((x) => <Row key={x.label} label={x.label} value={x.value} tone="text-emerald-600" />)}
          <Row label="Total Cash In" value={cfIn.reduce((a, x) => a + x.value, 0)} bold />
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Cash Out</p>
          {cfOut.map((x) => <Row key={x.label} label={x.label} value={-x.value} tone="text-red-600" />)}
          <Row label="Total Cash Out" value={-cfOut.reduce((a, x) => a + x.value, 0)} bold />
          <Row label="Net Cash Flow" value={cfNet} bold tone={cfNet >= 0 ? "text-emerald-600" : "text-red-600"} />
        </Card>)}

      <Modal open={expOpen} title={expEdit ? t("edit") + " — " + t("expenses") : t("addExpense")} onClose={() => setExpOpen(false)}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("category")}><Select value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}>{EXP_CATS.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label={t("total")}><Input type="number" min="0" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} /></Field>
          <Field label={t("date")}><Input type="date" value={expForm.date} onChange={(e) => setExpForm({ ...expForm, date: e.target.value })} /></Field>
          <Field label={t("notes")}><Input value={expForm.note} onChange={(e) => setExpForm({ ...expForm, note: e.target.value })} /></Field>
        </div>
        <div className="mt-4 flex justify-end gap-2"><Btn variant="ghost" onClick={() => setExpOpen(false)}>{t("cancel")}</Btn><Btn onClick={saveExpense}>{t("save")}</Btn></div>
      </Modal>

      <Modal open={accOpen} title="Add Cash / Bank Account" onClose={() => setAccOpen(false)}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("name")}><Input value={accForm.name} onChange={(e) => setAccForm({ ...accForm, name: e.target.value })} placeholder="e.g. HBL Current" /></Field>
          <Field label="Type"><Select value={accForm.type} onChange={(e) => setAccForm({ ...accForm, type: e.target.value as Account["type"] })}><option value="bank">Bank</option><option value="cash">Cash</option></Select></Field>
          <Field label={t("openingBalance")}><Input type="number" value={accForm.balance} onChange={(e) => setAccForm({ ...accForm, balance: e.target.value })} /></Field>
        </div>
        <div className="mt-4 flex justify-end gap-2"><Btn variant="ghost" onClick={() => setAccOpen(false)}>{t("cancel")}</Btn><Btn onClick={saveAccount}>{t("save")}</Btn></div>
      </Modal>
    </div>
  );
}
