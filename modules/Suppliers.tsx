"use client";
import { useMemo, useState } from "react";
import { BookOpen, Download, Pencil, Plus, Search, Trash2, Truck, Wallet } from "lucide-react";
import { useStore } from "@/lib/store";
import { downloadCSV, fmtDate, fmtMoney, supplierBalance, today, uid } from "@/lib/calc";
import { Badge, Btn, Card, Empty, Field, Input, Modal, Select, TableWrap } from "@/components/ui";
import type { Supplier } from "@/types";

type Form = Omit<Supplier, "id">;
const blank: Form = { name: "", phone: "", address: "", city: "", email: "", openingBalance: 0, notes: "" };

interface LedgerEntry { date: string; label: string; debit: number; credit: number; }

export default function Suppliers() {
  const { state, t, update, notify, recordPayment } = useStore();
  const money = (n: number) => fmtMoney(n, state.settings.currency, state.settings.lang);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [ledgerFor, setLedgerFor] = useState<Supplier | null>(null);
  const [payFor, setPayFor] = useState<Supplier | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState("cash");
  const [payNote, setPayNote] = useState("");
  const [payDate, setPayDate] = useState(today());

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.suppliers
      .filter((s) => !q || [s.name, s.phone, s.city, s.email].some((v) => v.toLowerCase().includes(q)))
      .map((s) => ({ s, bal: supplierBalance(state, s.id) }));
  }, [state, search]);

  const totals = useMemo(() => ({
    payable: state.suppliers.reduce((a, s) => a + Math.max(0, supplierBalance(state, s.id).balance), 0),
    bought: state.suppliers.reduce((a, s) => a + supplierBalance(state, s.id).bought, 0),
    paid: state.suppliers.reduce((a, s) => a + supplierBalance(state, s.id).paid, 0),
  }), [state]);

  const openAdd = () => { setEditing(null); setForm(blank); setFormOpen(true); };
  const openEdit = (s: Supplier) => { setEditing(s); setForm({ name: s.name, phone: s.phone, address: s.address, city: s.city, email: s.email, openingBalance: s.openingBalance, notes: s.notes }); setFormOpen(true); };

  const save = () => {
    if (!form.name.trim()) { notify("Supplier name is required"); return; }
    if (editing) {
      update((st) => { st.suppliers = st.suppliers.map((s) => (s.id === editing.id ? { ...s, ...form, name: form.name.trim() } : s)); return st; }, "edit supplier " + form.name);
      notify("Supplier updated");
    } else {
      update((st) => { st.suppliers.unshift({ ...form, name: form.name.trim(), id: uid() }); return st; }, "add supplier " + form.name);
      notify("Supplier added");
    }
    setFormOpen(false);
  };

  const remove = (s: Supplier) => {
    if (!window.confirm(`${t("confirmDelete")} ${s.name}`)) return;
    update((st) => { st.suppliers = st.suppliers.filter((x) => x.id !== s.id); return st; }, "delete supplier " + s.name);
    notify("Supplier deleted");
  };

  const openPay = (s: Supplier) => {
    setPayFor(s);
    setPayAmount(Math.max(0, supplierBalance(state, s.id).balance));
    setPayMethod("cash"); setPayNote(""); setPayDate(today());
  };

  const submitPay = () => {
    if (!payFor) return;
    if (payAmount <= 0) { notify("Enter an amount greater than zero"); return; }
    recordPayment({ kind: "supplier_out", partyId: payFor.id, partyName: payFor.name, amount: payAmount, method: payMethod, note: payNote, date: payDate });
    setPayFor(null);
  };

  const ledgerEntries = (s: Supplier): LedgerEntry[] => {
    const entries: LedgerEntry[] = [];
    if (s.openingBalance !== 0) entries.push({ date: "", label: t("openingBalance"), debit: Math.max(0, s.openingBalance), credit: Math.max(0, -s.openingBalance) });
    const rest: LedgerEntry[] = [];
    for (const p of state.purchases.filter((x) => x.supplierId === s.id && x.status !== "returned")) {
      rest.push({ date: p.date, label: `Purchase ${p.invoiceNo}`, debit: p.total, credit: 0 });
      if (p.paid > 0) rest.push({ date: p.date, label: `Paid on ${p.invoiceNo}`, debit: 0, credit: p.paid });
    }
    for (const p of state.payments.filter((x) => x.kind === "supplier_out" && x.partyId === s.id)) {
      rest.push({ date: p.date, label: `Payment (${p.method})${p.note ? " — " + p.note : ""}`, debit: 0, credit: p.amount });
    }
    rest.sort((a, b) => a.date.localeCompare(b.date));
    return [...entries, ...rest];
  };

  const exportCSV = () => downloadCSV("suppliers.csv", [
    ["Name", "Phone", "City", "Email", "Address", "Opening Balance", "Total Purchased", "Total Paid", "Balance"],
    ...state.suppliers.map((s) => { const b = supplierBalance(state, s.id); return [s.name, s.phone, s.city, s.email, s.address, b.opening, b.bought, b.paid, b.balance]; }),
  ]);

  const num = (v: string) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  let running = 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl"><Truck size={22} />{t("suppliers")}</h2>
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={exportCSV}><Download size={16} />{t("exportCSV")}</Btn>
          <Btn onClick={openAdd}><Plus size={16} />{t("addSupplier")}</Btn>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        {([[t("suppliers"), String(state.suppliers.length)], [t("totalPurchases"), money(totals.bought)], [t("paid"), money(totals.paid)], [t("payables"), money(totals.payable)]] as [string, string][]).map(([label, v]) => (
          <Card key={label}><div className="text-xs text-slate-500 dark:text-slate-400">{label}</div><div className="truncate text-lg font-bold">{v}</div></Card>
        ))}
      </div>

      <div className="relative max-w-md">
        <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("search")} className="ps-9" />
      </div>

      {rows.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
        <TableWrap>
          <thead><tr><th>{t("name")}</th><th>{t("city")}</th><th>{t("openingBalance")}</th><th>Purchased</th><th>{t("paid")}</th><th>{t("balance")}</th><th>{t("actions")}</th></tr></thead>
          <tbody>
            {rows.map(({ s, bal }) => (
              <tr key={s.id}>
                <td><div className="font-semibold">{s.name}</div><div className="text-xs text-slate-400">{s.phone}{s.email ? ` · ${s.email}` : ""}</div></td>
                <td>{s.city}</td>
                <td>{money(bal.opening)}</td><td>{money(bal.bought)}</td><td>{money(bal.paid)}</td>
                <td>{bal.balance > 0 ? <Badge tone="red">{money(bal.balance)}</Badge> : bal.balance < 0 ? <Badge tone="green">{money(bal.balance)}</Badge> : <Badge>{money(0)}</Badge>}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    <Btn variant="ghost" onClick={() => setLedgerFor(s)}><BookOpen size={15} />{t("ledger")}</Btn>
                    <Btn variant="soft" onClick={() => openPay(s)}><Wallet size={15} />{t("recordPayment")}</Btn>
                    <Btn variant="ghost" onClick={() => openEdit(s)}><Pencil size={15} />{t("edit")}</Btn>
                    <Btn variant="danger" onClick={() => remove(s)}><Trash2 size={15} />{t("delete")}</Btn>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      <Modal open={formOpen} title={editing ? `${t("edit")} — ${editing.name}` : t("addSupplier")} onClose={() => setFormOpen(false)}>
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
              <span>{t("balance")}: {money(supplierBalance(state, ledgerFor.id).balance)}</span>
              <Btn variant="soft" onClick={() => { const s = ledgerFor; setLedgerFor(null); openPay(s); }}><Wallet size={15} />{t("recordPayment")}</Btn>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={payFor !== null} title={payFor ? `${t("recordPayment")} — ${payFor.name}` : t("recordPayment")} onClose={() => setPayFor(null)}>
        {payFor && (
          <div className="space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">{t("balance")}: <span className="font-bold text-red-500">{money(supplierBalance(state, payFor.id).balance)}</span></p>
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
