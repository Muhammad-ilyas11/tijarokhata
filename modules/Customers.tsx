"use client";
import { useMemo, useState } from "react";
import { BookOpen, Download, Pencil, Plus, Search, Trash2, Users, Wallet } from "lucide-react";
import { useStore } from "@/lib/store";
import { customerBalance, downloadCSV, fmtDate, fmtMoney, today, uid } from "@/lib/calc";
import { Badge, Btn, Card, Empty, Field, Input, Modal, Select, TableWrap } from "@/components/ui";
import type { Customer } from "@/types";

type Form = Omit<Customer, "id">;
const blank: Form = { name: "", phone: "", address: "", city: "", email: "", openingBalance: 0, notes: "" };

interface LedgerEntry { date: string; label: string; debit: number; credit: number; }

export default function Customers() {
  const { state, t, update, notify, recordPayment } = useStore();
  const money = (n: number) => fmtMoney(n, state.settings.currency, state.settings.lang);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [ledgerFor, setLedgerFor] = useState<Customer | null>(null);
  const [payFor, setPayFor] = useState<Customer | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState("cash");
  const [payNote, setPayNote] = useState("");
  const [payDate, setPayDate] = useState(today());

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.customers
      .filter((c) => !q || [c.name, c.phone, c.city, c.email].some((v) => v.toLowerCase().includes(q)))
      .map((c) => ({ c, bal: customerBalance(state, c.id) }));
  }, [state, search]);

  const totals = useMemo(() => ({
    receivable: state.customers.reduce((a, c) => a + Math.max(0, customerBalance(state, c.id).balance), 0),
    bought: state.customers.reduce((a, c) => a + customerBalance(state, c.id).bought, 0),
    paid: state.customers.reduce((a, c) => a + customerBalance(state, c.id).paid, 0),
  }), [state]);

  const openAdd = () => { setEditing(null); setForm(blank); setFormOpen(true); };
  const openEdit = (c: Customer) => { setEditing(c); setForm({ name: c.name, phone: c.phone, address: c.address, city: c.city, email: c.email, openingBalance: c.openingBalance, notes: c.notes }); setFormOpen(true); };

  const save = () => {
    if (!form.name.trim()) { notify("Customer name is required"); return; }
    if (editing) {
      update((s) => { s.customers = s.customers.map((c) => (c.id === editing.id ? { ...c, ...form, name: form.name.trim() } : c)); return s; }, "edit customer " + form.name);
      notify("Customer updated");
    } else {
      update((s) => { s.customers.unshift({ ...form, name: form.name.trim(), id: uid() }); return s; }, "add customer " + form.name);
      notify("Customer added");
    }
    setFormOpen(false);
  };

  const remove = (c: Customer) => {
    if (!window.confirm(`${t("confirmDelete")} ${c.name}`)) return;
    update((s) => { s.customers = s.customers.filter((x) => x.id !== c.id); return s; }, "delete customer " + c.name);
    notify("Customer deleted");
  };

  const openPay = (c: Customer) => {
    setPayFor(c);
    setPayAmount(Math.max(0, customerBalance(state, c.id).balance));
    setPayMethod("cash"); setPayNote(""); setPayDate(today());
  };

  const submitPay = () => {
    if (!payFor) return;
    if (payAmount <= 0) { notify("Enter an amount greater than zero"); return; }
    recordPayment({ kind: "customer_in", partyId: payFor.id, partyName: payFor.name, amount: payAmount, method: payMethod, note: payNote, date: payDate });
    setPayFor(null);
  };

  const ledgerEntries = (c: Customer): LedgerEntry[] => {
    const entries: LedgerEntry[] = [];
    if (c.openingBalance !== 0) entries.push({ date: "", label: t("openingBalance"), debit: Math.max(0, c.openingBalance), credit: Math.max(0, -c.openingBalance) });
    const rest: LedgerEntry[] = [];
    for (const s of state.sales.filter((x) => x.customerId === c.id && x.status !== "returned")) {
      rest.push({ date: s.date, label: `Sale ${s.invoiceNo}`, debit: s.total, credit: 0 });
      if (s.received > 0) rest.push({ date: s.date, label: `Received on ${s.invoiceNo}`, debit: 0, credit: s.received });
    }
    for (const p of state.payments.filter((x) => x.kind === "customer_in" && x.partyId === c.id)) {
      rest.push({ date: p.date, label: `Payment (${p.method})${p.note ? " — " + p.note : ""}`, debit: 0, credit: p.amount });
    }
    rest.sort((a, b) => a.date.localeCompare(b.date));
    return [...entries, ...rest];
  };

  const exportCSV = () => downloadCSV("customers.csv", [
    ["Name", "Phone", "City", "Email", "Address", "Opening Balance", "Total Bought", "Total Paid", "Balance"],
    ...state.customers.map((c) => { const b = customerBalance(state, c.id); return [c.name, c.phone, c.city, c.email, c.address, b.opening, b.bought, b.paid, b.balance]; }),
  ]);

  const num = (v: string) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  let running = 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl"><Users size={22} />{t("customers")}</h2>
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={exportCSV}><Download size={16} />{t("exportCSV")}</Btn>
          <Btn onClick={openAdd}><Plus size={16} />{t("addCustomer")}</Btn>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        {([[t("customers"), String(state.customers.length)], ["Total Bought", money(totals.bought)], [t("paid"), money(totals.paid)], [t("receivables"), money(totals.receivable)]] as [string, string][]).map(([label, v]) => (
          <Card key={label}><div className="text-xs text-slate-500 dark:text-slate-400">{label}</div><div className="truncate text-lg font-bold">{v}</div></Card>
        ))}
      </div>

      <div className="relative max-w-md">
        <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("search")} className="ps-9" />
      </div>

      {rows.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
        <TableWrap>
          <thead><tr><th>{t("name")}</th><th>{t("city")}</th><th>{t("openingBalance")}</th><th>Bought</th><th>{t("paid")}</th><th>{t("balance")}</th><th>{t("actions")}</th></tr></thead>
          <tbody>
            {rows.map(({ c, bal }) => (
              <tr key={c.id}>
                <td><div className="font-semibold">{c.name}</div><div className="text-xs text-slate-400">{c.phone}{c.email ? ` · ${c.email}` : ""}</div></td>
                <td>{c.city}</td>
                <td>{money(bal.opening)}</td><td>{money(bal.bought)}</td><td>{money(bal.paid)}</td>
                <td>{bal.balance > 0 ? <Badge tone="red">{money(bal.balance)}</Badge> : bal.balance < 0 ? <Badge tone="green">{money(bal.balance)}</Badge> : <Badge>{money(0)}</Badge>}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    <Btn variant="ghost" onClick={() => setLedgerFor(c)}><BookOpen size={15} />{t("ledger")}</Btn>
                    <Btn variant="soft" onClick={() => openPay(c)}><Wallet size={15} />{t("recordPayment")}</Btn>
                    <Btn variant="ghost" onClick={() => openEdit(c)}><Pencil size={15} />{t("edit")}</Btn>
                    <Btn variant="danger" onClick={() => remove(c)}><Trash2 size={15} />{t("delete")}</Btn>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      <Modal open={formOpen} title={editing ? `${t("edit")} — ${editing.name}` : t("addCustomer")} onClose={() => setFormOpen(false)}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={`${t("name")} *`}><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label={t("phone")}><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label={t("city")}><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
          <Field label={t("email")}><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Field label={t("address")}><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field></div>
          <Field label={t("openingBalance")}><Input type="number" value={form.openingBalance} onChange={(e) => setForm({ ...form, openingBalance: num(e.target.value) })} /></Field>
          <Field label={t("notes")}><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => setFormOpen(false)}>{t("cancel")}</Btn>
          <Btn onClick={save}>{t("save")}</Btn>
        </div>
      </Modal>

      <Modal open={ledgerFor !== null} title={ledgerFor ? `${t("ledger")} — ${ledgerFor.name}` : t("ledger")} onClose={() => setLedgerFor(null)}>
        {ledgerFor && (
          <div className="space-y-3">
            <div className="text-sm text-slate-500 dark:text-slate-400">{ledgerFor.phone}{ledgerFor.city ? ` · ${ledgerFor.city}` : ""}{ledgerFor.address ? ` · ${ledgerFor.address}` : ""}</div>
            {ledgerEntries(ledgerFor).length === 0 ? <Empty text={t("noData")} /> : (
              <TableWrap>
                <thead><tr><th>{t("date")}</th><th>Detail</th><th>Debit</th><th>Credit</th><th>{t("balance")}</th></tr></thead>
                <tbody>
                  {ledgerEntries(ledgerFor).map((e, idx) => {
                    running += e.debit - e.credit;
                    return (
                      <tr key={idx}>
                        <td>{e.date ? fmtDate(e.date, state.settings.lang) : "—"}</td>
                        <td>{e.label}</td>
                        <td>{e.debit ? money(e.debit) : "—"}</td>
                        <td>{e.credit ? money(e.credit) : "—"}</td>
                        <td className={running > 0 ? "font-semibold text-red-500" : "font-semibold"}>{money(running)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </TableWrap>
            )}
            <div className="flex flex-wrap justify-between gap-2 text-sm font-bold">
              <span>{t("balance")}: {money(customerBalance(state, ledgerFor.id).balance)}</span>
              <Btn variant="soft" onClick={() => { const c = ledgerFor; setLedgerFor(null); openPay(c); }}><Wallet size={15} />{t("recordPayment")}</Btn>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={payFor !== null} title={payFor ? `${t("recordPayment")} — ${payFor.name}` : t("recordPayment")} onClose={() => setPayFor(null)}>
        {payFor && (
          <div className="space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">{t("balance")}: <span className="font-bold text-red-500">{money(customerBalance(state, payFor.id).balance)}</span></p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={`${t("total")} *`}><Input type="number" min={0} value={payAmount} onChange={(e) => setPayAmount(Math.max(0, num(e.target.value)))} /></Field>
              <Field label={t("date")}><Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} /></Field>
              <Field label="Method">
                <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                  <option value="cash">{t("cash")}</option><option value="bank">{t("bank")}</option>
                  <option value="card">Card</option><option value="mobile">Mobile Wallet</option>
                </Select>
              </Field>
              <Field label={t("notes")}><Input value={payNote} onChange={(e) => setPayNote(e.target.value)} /></Field>
            </div>
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setPayFor(null)}>{t("cancel")}</Btn>
              <Btn onClick={submitPay}>{t("save")}</Btn>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
