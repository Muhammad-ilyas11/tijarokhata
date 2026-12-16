"use client";
import React, { useState } from "react";
import { useStore } from "@/lib/store";
import { fmtMoney, uid } from "@/lib/calc";
import { Card, Btn, Input, Select, Field, Modal, Badge, Empty, TableWrap, Stat } from "@/components/ui";
import type { Branch, Warehouse } from "@/types";
import { Building2, Warehouse as WarehouseIcon, Plus, Pencil, Trash2, TrendingUp, Package } from "lucide-react";

export default function Branches() {
  const { state, t, update, notify } = useStore();
  const m = (n: number) => fmtMoney(n, state.settings.currency, state.settings.lang);

  const [branchOpen, setBranchOpen] = useState(false);
  const [branchEdit, setBranchEdit] = useState<Branch | null>(null);
  const [bForm, setBForm] = useState({ name: "", city: "", address: "", phone: "" });
  const [whOpen, setWhOpen] = useState(false);
  const [whEdit, setWhEdit] = useState<Warehouse | null>(null);
  const [wForm, setWForm] = useState({ name: "", branchId: "", address: "" });

  const openBranch = (b?: Branch) => { setBranchEdit(b ?? null); setBForm(b ? { name: b.name, city: b.city, address: b.address, phone: b.phone } : { name: "", city: "", address: "", phone: "" }); setBranchOpen(true); };
  const saveBranch = () => {
    if (!bForm.name.trim()) { notify("Enter branch name"); return; }
    update((s) => {
      if (branchEdit) { const x = s.branches.find((b) => b.id === branchEdit.id); if (x) Object.assign(x, bForm); }
      else s.branches.push({ id: uid(), ...bForm });
      return s;
    }, branchEdit ? "edit branch" : "add branch " + bForm.name);
    setBranchOpen(false); notify("Branch saved");
  };
  const deleteBranch = (b: Branch) => {
    if (state.branches.length <= 1) { notify("At least one branch is required"); return; }
    if (!window.confirm(t("confirmDelete") + " " + b.name)) return;
    update((s) => { s.branches = s.branches.filter((x) => x.id !== b.id); return s; }, "delete branch " + b.name);
    notify("Branch deleted (its sales/warehouses keep their records)");
  };

  const openWh = (w?: Warehouse) => { setWhEdit(w ?? null); setWForm(w ? { name: w.name, branchId: w.branchId, address: w.address } : { name: "", branchId: state.branches[0]?.id ?? "", address: "" }); setWhOpen(true); };
  const saveWh = () => {
    if (!wForm.name.trim() || !wForm.branchId) { notify("Enter warehouse name and branch"); return; }
    update((s) => {
      if (whEdit) { const x = s.warehouses.find((w) => w.id === whEdit.id); if (x) Object.assign(x, wForm); }
      else s.warehouses.push({ id: uid(), ...wForm });
      return s;
    }, whEdit ? "edit warehouse" : "add warehouse " + wForm.name);
    setWhOpen(false); notify("Warehouse saved");
  };
  const deleteWh = (w: Warehouse) => {
    if (!window.confirm(t("confirmDelete") + " " + w.name)) return;
    update((s) => { s.warehouses = s.warehouses.filter((x) => x.id !== w.id); return s; }, "delete warehouse " + w.name);
    notify("Warehouse deleted");
  };

  const summary = state.branches.map((b) => {
    const sales = state.sales.filter((s) => s.branchId === b.id && s.status !== "returned");
    const purchases = state.purchases.filter((p) => p.branchId === b.id && p.status !== "returned");
    const whIds = state.warehouses.filter((w) => w.branchId === b.id).map((w) => w.id);
    const products = state.products.filter((p) => whIds.includes(p.warehouseId));
    return {
      branch: b, warehouses: whIds.length,
      salesTotal: sales.reduce((a, s) => a + s.total, 0), salesCount: sales.length,
      purchasesTotal: purchases.reduce((a, p) => a + p.total, 0),
      profit: sales.reduce((a, s) => a + s.profit, 0),
      stockValue: products.reduce((a, p) => a + p.stock * p.purchasePrice, 0),
      stockUnits: products.reduce((a, p) => a + p.stock, 0), productCount: products.length,
      employees: state.employees.filter((e) => e.branchId === b.id).length,
    };
  });
  const totals = summary.reduce((a, x) => ({
    sales: a.sales + x.salesTotal, purchases: a.purchases + x.purchasesTotal,
    profit: a.profit + x.profit, stock: a.stock + x.stockValue,
  }), { sales: 0, purchases: 0, profit: 0, stock: 0 });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold sm:text-xl">{t("branches")}</h2>
        <div className="flex gap-2">
          <Btn variant="soft" onClick={() => openWh()}><Plus size={16} />{t("addWarehouse")}</Btn>
          <Btn onClick={() => openBranch()}><Plus size={16} />{t("addBranch")}</Btn>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Stat label={`Consolidated ${t("totalSales")}`} value={m(totals.sales)} icon={<TrendingUp size={20} />} tone="bg-emerald-100 text-emerald-700 dark:bg-emerald-950" />
        <Stat label={`Consolidated ${t("totalPurchases")}`} value={m(totals.purchases)} icon={<Building2 size={20} />} tone="bg-sky-100 text-sky-700 dark:bg-sky-950" />
        <Stat label={`Consolidated ${t("grossProfit")}`} value={m(totals.profit)} icon={<TrendingUp size={20} />} tone="bg-amber-100 text-amber-700 dark:bg-amber-950" />
        <Stat label="Consolidated Stock Value" value={m(totals.stock)} icon={<Package size={20} />} tone="bg-violet-100 text-violet-700 dark:bg-violet-950" />
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {summary.map((x) => (
          <Card key={x.branch.id}>
            <div className="flex items-start justify-between gap-2">
              <div><div className="flex items-center gap-2 font-bold"><Building2 size={18} className="text-emerald-600" />{x.branch.name}</div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{x.branch.address}{x.branch.city ? ", " + x.branch.city : ""} · {x.branch.phone}</p></div>
              <div className="flex gap-1">
                <Btn variant="ghost" onClick={() => openBranch(x.branch)}><Pencil size={14} /></Btn>
                <Btn variant="danger" onClick={() => deleteBranch(x.branch)}><Trash2 size={14} /></Btn>
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              <div><dt className="text-xs text-slate-400">{t("totalSales")} ({x.salesCount})</dt><dd className="font-semibold">{m(x.salesTotal)}</dd></div>
              <div><dt className="text-xs text-slate-400">{t("totalPurchases")}</dt><dd className="font-semibold">{m(x.purchasesTotal)}</dd></div>
              <div><dt className="text-xs text-slate-400">{t("grossProfit")}</dt><dd className="font-semibold text-emerald-600">{m(x.profit)}</dd></div>
              <div><dt className="text-xs text-slate-400">Stock Value</dt><dd className="font-semibold">{m(x.stockValue)}</dd></div>
              <div><dt className="text-xs text-slate-400">{t("products")} / Units</dt><dd className="font-semibold">{x.productCount} / {x.stockUnits}</dd></div>
              <div><dt className="text-xs text-slate-400">{t("warehouse")}s / Staff</dt><dd className="font-semibold">{x.warehouses} / {x.employees}</dd></div>
            </dl>
          </Card>
        ))}
      </div>

      <h3 className="flex items-center gap-2 font-bold"><WarehouseIcon size={18} />{t("warehouse")}s</h3>
      {state.warehouses.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
        <TableWrap><thead><tr><th>{t("name")}</th><th>{t("branch")}</th><th>{t("address")}</th><th>{t("products")}</th><th>Stock Value</th><th>{t("actions")}</th></tr></thead>
          <tbody>{state.warehouses.map((w) => {
            const products = state.products.filter((p) => p.warehouseId === w.id);
            return (
              <tr key={w.id}><td className="font-medium">{w.name}</td>
                <td><Badge>{state.branches.find((b) => b.id === w.branchId)?.name ?? "—"}</Badge></td>
                <td>{w.address}</td><td>{products.length} ({products.reduce((a, p) => a + p.stock, 0)} units)</td>
                <td className="font-semibold">{m(products.reduce((a, p) => a + p.stock * p.purchasePrice, 0))}</td>
                <td><div className="flex gap-1"><Btn variant="ghost" onClick={() => openWh(w)}><Pencil size={14} /></Btn>
                  <Btn variant="danger" onClick={() => deleteWh(w)}><Trash2 size={14} /></Btn></div></td></tr>);
          })}</tbody></TableWrap>)}

      <Modal open={branchOpen} title={branchEdit ? t("edit") + " — " + t("branch") : t("addBranch")} onClose={() => setBranchOpen(false)}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("name")}><Input value={bForm.name} onChange={(e) => setBForm({ ...bForm, name: e.target.value })} /></Field>
          <Field label={t("city")}><Input value={bForm.city} onChange={(e) => setBForm({ ...bForm, city: e.target.value })} /></Field>
          <Field label={t("address")}><Input value={bForm.address} onChange={(e) => setBForm({ ...bForm, address: e.target.value })} /></Field>
          <Field label={t("phone")}><Input value={bForm.phone} onChange={(e) => setBForm({ ...bForm, phone: e.target.value })} /></Field>
        </div>
        <div className="mt-4 flex justify-end gap-2"><Btn variant="ghost" onClick={() => setBranchOpen(false)}>{t("cancel")}</Btn><Btn onClick={saveBranch}>{t("save")}</Btn></div>
      </Modal>

      <Modal open={whOpen} title={whEdit ? t("edit") + " — " + t("warehouse") : t("addWarehouse")} onClose={() => setWhOpen(false)}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("name")}><Input value={wForm.name} onChange={(e) => setWForm({ ...wForm, name: e.target.value })} /></Field>
          <Field label={t("branch")}><Select value={wForm.branchId} onChange={(e) => setWForm({ ...wForm, branchId: e.target.value })}>{state.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
          <Field label={t("address")}><Input value={wForm.address} onChange={(e) => setWForm({ ...wForm, address: e.target.value })} /></Field>
        </div>
        <div className="mt-4 flex justify-end gap-2"><Btn variant="ghost" onClick={() => setWhOpen(false)}>{t("cancel")}</Btn><Btn onClick={saveWh}>{t("save")}</Btn></div>
      </Modal>
    </div>
  );
}
