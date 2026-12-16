"use client";
import React, { useState } from "react";
import { useStore } from "@/lib/store";
import { fmtDate, uid } from "@/lib/calc";
import { Card, Btn, Input, Select, Field, Modal, Badge, Empty, TableWrap } from "@/components/ui";
import type { Employee, Role } from "@/types";
import { Plus, Pencil, Trash2, RefreshCw, ShieldCheck } from "lucide-react";

const ROLES: Role[] = ["Owner", "Administrator", "Manager", "Accountant", "Salesperson", "Inventory Manager", "Cashier", "Viewer"];
const PERMISSIONS = ["View dashboard", "Manage inventory", "Create sales", "Create purchases", "Manage customers/suppliers", "View accounting", "Edit accounting", "Manage branches", "Manage employees", "View reports", "Change settings"] as const;
type Perm = (typeof PERMISSIONS)[number];

// Static default permission matrix per role. Phase 1: display/local preview only —
// real enforcement arrives with Supabase Auth + RLS in Phase 2 (see docs/SUPABASE_PHASE2.md).
const DEFAULT_MATRIX: Record<Role, Perm[]> = {
  Owner: [...PERMISSIONS],
  Administrator: PERMISSIONS.filter((p) => p !== "Change settings"),
  Manager: ["View dashboard", "Manage inventory", "Create sales", "Create purchases", "Manage customers/suppliers", "View accounting", "View reports"],
  Accountant: ["View dashboard", "Manage customers/suppliers", "View accounting", "Edit accounting", "View reports"],
  Salesperson: ["View dashboard", "Create sales", "Manage customers/suppliers"],
  "Inventory Manager": ["View dashboard", "Manage inventory", "Create purchases", "View reports"],
  Cashier: ["View dashboard", "Create sales"],
  Viewer: ["View dashboard", "View reports"],
};

export default function Employees() {
  const { state, t, update, notify } = useStore();
  const lang = state.settings.lang;
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Employee | null>(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "", role: "Cashier" as Role, branchId: "", active: true });
  const [matrix, setMatrix] = useState<Record<Role, Set<Perm>>>(() =>
    Object.fromEntries(ROLES.map((r) => [r, new Set(DEFAULT_MATRIX[r])])) as Record<Role, Set<Perm>>);

  const openForm = (e?: Employee) => {
    setEdit(e ?? null);
    setForm(e ? { name: e.name, email: e.email, phone: e.phone, role: e.role, branchId: e.branchId, active: e.active }
      : { name: "", email: "", phone: "", role: "Cashier", branchId: state.branches[0]?.id ?? "", active: true });
    setOpen(true);
  };
  const save = () => {
    if (!form.name.trim()) { notify("Enter employee name"); return; }
    update((s) => {
      if (edit) { const x = s.employees.find((e) => e.id === edit.id); if (x) Object.assign(x, form); }
      else s.employees.push({ id: uid(), ...form });
      return s;
    }, edit ? "edit employee " + form.name : "add employee " + form.name);
    setOpen(false); notify("Employee saved");
  };
  const remove = (e: Employee) => {
    if (!window.confirm(t("confirmDelete") + " " + e.name)) return;
    update((s) => { s.employees = s.employees.filter((x) => x.id !== e.id); return s; }, "delete employee " + e.name);
    notify("Employee deleted");
  };
  const toggleActive = (e: Employee) =>
    update((s) => { const x = s.employees.find((y) => y.id === e.id); if (x) x.active = !x.active; return s; }, (e.active ? "deactivate " : "activate ") + e.name);

  const togglePerm = (role: Role, perm: Perm) =>
    setMatrix((prev) => {
      const next = { ...prev, [role]: new Set(prev[role]) };
      if (next[role].has(perm)) next[role].delete(perm); else next[role].add(perm);
      return next;
    });

  const pending = state.syncQueue.filter((x) => x.status === "pending").length;
  const retrySync = () => {
    // LOCAL SIMULATION ONLY: no server is contacted. Supabase is not connected in Phase 1.
    update((s) => { s.syncQueue.forEach((x) => { if (x.status === "pending") x.status = "synced"; }); return s; });
    notify("Local simulation: pending items marked synced (no server contacted)");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold sm:text-xl">{t("employees")}</h2>
        <Btn onClick={() => openForm()}><Plus size={16} />{t("addEmployee")}</Btn>
      </div>

      {state.employees.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
        <TableWrap><thead><tr><th>{t("name")}</th><th>{t("email")}</th><th>{t("phone")}</th><th>{t("role")}</th><th>{t("branch")}</th><th>{t("status")}</th><th>{t("actions")}</th></tr></thead>
          <tbody>{state.employees.map((e) => (
            <tr key={e.id}><td className="font-medium">{e.name}</td><td>{e.email}</td><td>{e.phone}</td>
              <td><Badge tone={e.role === "Owner" ? "green" : "slate"}>{e.role}</Badge></td>
              <td>{state.branches.find((b) => b.id === e.branchId)?.name ?? "—"}</td>
              <td><button onClick={() => toggleActive(e)} title="Toggle active"><Badge tone={e.active ? "green" : "red"}>{e.active ? t("active") : t("inactive")}</Badge></button></td>
              <td><div className="flex gap-1"><Btn variant="ghost" onClick={() => openForm(e)}><Pencil size={14} /></Btn>
                <Btn variant="danger" onClick={() => remove(e)}><Trash2 size={14} /></Btn></div></td></tr>))}
          </tbody></TableWrap>)}

      <section>
        <h3 className="flex items-center gap-2 font-bold"><ShieldCheck size={18} className="text-emerald-600" />Permissions by Role</h3>
        <p className="mb-2 mt-1 text-xs text-slate-500 dark:text-slate-400">
          Preview matrix — toggling checkboxes only changes this screen (local state). Roles are stored on each employee;
          server-side enforcement comes with Supabase Auth + Row Level Security in Phase 2.
        </p>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full min-w-[560px] sm:min-w-[760px] text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2.5 [&_th]:text-start [&_th]:text-xs [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-slate-400 [&_tbody_tr]:border-t [&_tbody_tr]:border-slate-100 dark:[&_tbody_tr]:border-slate-800">
            <thead><tr><th>{t("role")}</th>{PERMISSIONS.map((p) => <th key={p} className="!normal-case !tracking-normal">{p}</th>)}</tr></thead>
            <tbody>{ROLES.map((role) => (
              <tr key={role}><td className="font-medium">{role}</td>
                {PERMISSIONS.map((p) => (
                  <td key={p}><input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={matrix[role].has(p)}
                    disabled={role === "Owner"} onChange={() => togglePerm(role, p)} aria-label={`${role}: ${p}`} /></td>))}
              </tr>))}
            </tbody></table>
        </div>
      </section>

      <section>
        <h3 className="mb-2 font-bold">{t("auditLog")}</h3>
        {state.audit.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
          <TableWrap><thead><tr><th>{t("date")}</th><th>User</th><th>Action</th><th>Entity</th><th>Detail</th></tr></thead>
            <tbody>{state.audit.slice(0, 100).map((a) => (
              <tr key={a.id}><td>{fmtDate(a.date, lang)}</td><td>{a.user}</td><td>{a.action}</td><td><Badge>{a.entity}</Badge></td><td>{a.detail}</td></tr>))}
            </tbody></TableWrap>)}
      </section>

      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold">Sync Queue <Badge tone={pending ? "amber" : "green"}>{pending} {t("syncPending")}</Badge></h3>
          <Btn variant="soft" onClick={retrySync}><RefreshCw size={15} />Retry Sync</Btn>
        </div>
        <p className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          Local only — Supabase not connected. “Retry Sync” is a local simulation that marks pending items as synced on this device; nothing is sent to any server in Phase 1.
        </p>
        {state.syncQueue.length === 0 ? <Card><Empty text={t("noData")} /></Card> : (
          <TableWrap><thead><tr><th>{t("date")}</th><th>Entity</th><th>Action</th><th>{t("status")}</th></tr></thead>
            <tbody>{state.syncQueue.slice(0, 100).map((x) => (
              <tr key={x.id}><td>{fmtDate(x.date, lang)}</td><td><Badge>{x.entity}</Badge></td><td>{x.action}</td>
                <td><Badge tone={x.status === "synced" ? "green" : x.status === "conflict" ? "red" : "amber"}>{x.status}</Badge></td></tr>))}
            </tbody></TableWrap>)}
      </section>

      <Modal open={open} title={edit ? t("edit") + " — " + t("employees") : t("addEmployee")} onClose={() => setOpen(false)}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("name")}><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label={t("email")}><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label={t("phone")}><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label={t("role")}><Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</Select></Field>
          <Field label={t("branch")}><Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>{state.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
          <Field label={t("status")}><Select value={form.active ? "active" : "inactive"} onChange={(e) => setForm({ ...form, active: e.target.value === "active" })}><option value="active">{t("active")}</option><option value="inactive">{t("inactive")}</option></Select></Field>
        </div>
        <div className="mt-4 flex justify-end gap-2"><Btn variant="ghost" onClick={() => setOpen(false)}>{t("cancel")}</Btn><Btn onClick={save}>{t("save")}</Btn></div>
      </Modal>
    </div>
  );
}
