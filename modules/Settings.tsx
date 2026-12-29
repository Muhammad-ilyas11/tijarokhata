"use client";
import React, { useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { Card, Btn, Input, Select, Field, Modal, Badge } from "@/components/ui";
import type { AppState, Business, Lang } from "@/types";
import { hashPin } from "@/lib/calc";
import { Download, Upload, RotateCcw, Save, Info, RefreshCw } from "lucide-react";

const CURRENCIES = ["PKR", "USD", "EUR", "GBP", "AED", "SAR", "AFN", "INR", "BDT"];
const TIMEZONES = ["Asia/Karachi", "Asia/Kabul", "Asia/Dubai", "Asia/Riyadh", "Asia/Kolkata", "Asia/Dhaka", "Europe/London", "America/New_York", "UTC"];
const ARRAY_KEYS = ["branches", "warehouses", "categories", "products", "customers", "suppliers", "sales", "purchases", "payments", "expenses", "stockMovements", "accounts", "journal", "employees", "audit", "syncQueue", "notifications"] as const;

function isValidState(v: unknown): v is AppState {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  if (!o.business || typeof o.business !== "object") return false;
  if (!o.settings || typeof o.settings !== "object") return false;
  if (typeof (o.business as Record<string, unknown>).name !== "string") return false;
  if (!ARRAY_KEYS.every((k) => Array.isArray(o[k]))) return false;
  // deep check: every record is an object; products/sales carry numeric amounts
  for (const k of ARRAY_KEYS) {
    if (!(o[k] as unknown[]).every((r) => r && typeof r === "object")) return false;
  }
  const numsOk = (rows: unknown[], fields: string[]) => rows.every((r) =>
    fields.every((fld) => { const val = (r as Record<string, unknown>)[fld]; return val === undefined || (typeof val === "number" && Number.isFinite(val)); }));
  return numsOk(o.products as unknown[], ["stock", "purchasePrice", "retailPrice"])
    && numsOk(o.sales as unknown[], ["total", "received", "balance"])
    && numsOk(o.purchases as unknown[], ["total", "paid", "balance"])
    && numsOk(o.payments as unknown[], ["amount"])
    && numsOk(o.expenses as unknown[], ["amount"]);
}

export default function Settings() {
  const { state, t, update, notify, resetDemo, importState } = useStore();
  const [form, setForm] = useState<Business>({ ...state.business });
  const [confirmReset, setConfirmReset] = useState(false);
  const [pin, setPin] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const pending = state.syncQueue.filter((x) => x.status === "pending").length;
  const synced = state.syncQueue.filter((x) => x.status === "synced").length;

  const set = <K extends keyof Business>(k: K, v: Business[K]) => setForm((f) => ({ ...f, [k]: v }));

  const saveProfile = () => {
    if (!form.name.trim()) { notify("Business name is required"); return; }
    update((s) => {
      s.business = { ...form };
      s.settings.currency = form.currency;
      s.settings.timezone = form.timezone;
      s.settings.lang = form.language;
      return s;
    }, "update business profile");
    notify("Business profile saved");
  };

  const setLang = (lang: Lang) => { set("language", lang); update((s) => { s.settings.lang = lang; s.business.language = lang; return s; }, "change language " + lang); };
  const setTheme = (theme: "light" | "dark") => update((s) => { s.settings.theme = theme; return s; }, "change theme " + theme);
  const setCurrency = (currency: string) => { set("currency", currency); update((s) => { s.settings.currency = currency; s.business.currency = currency; return s; }, "change currency " + currency); };
  const setTimezone = (timezone: string) => { set("timezone", timezone); update((s) => { s.settings.timezone = timezone; s.business.timezone = timezone; return s; }, "change timezone " + timezone); };

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `tijarokhata-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click(); URL.revokeObjectURL(a.href);
    notify("Backup downloaded");
  };

  const importBackup = async (file: File) => {
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!isValidState(parsed)) { notify("Invalid backup file: shape does not match TIJAROKHATA data"); return; }
      if (!window.confirm("Restore replaces ALL current data. A safety backup of current data will download first. Continue?")) return;
      exportBackup(); // safety copy before replace
      importState({ ...parsed, onboarded: true });
      setForm({ ...parsed.business });
    } catch { notify("Could not read that file — expected a JSON backup"); }
  };

  const text = (label: string, k: keyof Business, type = "text") => (
    <Field label={label}><Input type={type} value={String(form[k] ?? "")} onChange={(e) => set(k, e.target.value as Business[typeof k])} /></Field>
  );

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold sm:text-xl">{t("settings")}</h2>

      <Card>
        <h3 className="mb-3 font-bold">{t("businessName")} / Profile</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {text(t("businessName"), "name")}{text(t("ownerName"), "owner")}{text(t("industry"), "industry")}
          {text("Business Type", "businessType")}{text(t("country"), "country")}{text("Province / State", "province")}
          {text(t("city"), "city")}{text(t("address"), "address")}{text(t("phone"), "phone", "tel")}
          {text(t("email"), "email", "email")}{text("Financial Year", "financialYear")}
        </div>
        <Btn className="mt-4" onClick={saveProfile}><Save size={16} />{t("save")}</Btn>
      </Card>

      <Card>
        <h3 className="mb-3 font-bold">Preferences</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t("language")}>
            <Select value={state.settings.lang} onChange={(e) => setLang(e.target.value as Lang)}>
              <option value="ur">اردو (Urdu)</option><option value="ps">پښتو (Pashto)</option><option value="en">English</option>
            </Select>
          </Field>
          <Field label={t("theme")}>
            <Select value={state.settings.theme} onChange={(e) => setTheme(e.target.value as "light" | "dark")}>
              <option value="light">{t("light")}</option><option value="dark">{t("dark")}</option>
            </Select>
          </Field>
          <Field label={t("currency")}>
            <Select value={state.settings.currency} onChange={(e) => setCurrency(e.target.value)}>
              {[...new Set([state.settings.currency, ...CURRENCIES])].map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Timezone">
            <Select value={state.settings.timezone} onChange={(e) => setTimezone(e.target.value)}>
              {[...new Set([state.settings.timezone, ...TIMEZONES])].map((z) => <option key={z}>{z}</option>)}
            </Select>
          </Field>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h3 className="mb-2 font-bold">{t("backup")} / {t("restore")}</h3>
          <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
            Data lives on this device (IndexedDB). Download a JSON backup regularly; restoring replaces all current data after shape validation.
          </p>
          <div className="flex flex-wrap gap-2">
            <Btn variant="soft" onClick={exportBackup}><Download size={16} />{t("backup")}</Btn>
            <Btn variant="ghost" onClick={() => fileRef.current?.click()}><Upload size={16} />{t("restore")}</Btn>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void importBackup(f); e.target.value = ""; }} />
          </div>
          <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
            <Btn variant="danger" onClick={() => setConfirmReset(true)}><RotateCcw size={16} />{t("resetDemo")}</Btn>
          </div>
        </Card>

        <Card>
          <h3 className="mb-2 flex items-center gap-2 font-bold"><RefreshCw size={17} />Sync Status</h3>
          <div className="flex flex-wrap gap-2">
            <Badge tone={pending ? "amber" : "green"}>{pending} {t("syncPending")}</Badge>
            <Badge tone="green">{synced} synced (local)</Badge>
            <Badge>{t("offlineReady")}</Badge>
          </div>
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            Phase 1 is local-first: everything is stored in this browser&apos;s IndexedDB and works offline.
            Cloud sync is <b>not connected yet</b> — pending items are queued locally only.
          </p>
        </Card>
      </div>

      <Card>
        <h3 className="mb-2 font-bold">PIN Lock / پن لاک</h3>
        <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
          {state.settings.pinHash
            ? "PIN lock is ON — the app asks for the PIN when opened. Enter a new PIN to change it, or remove it below."
            : "Set a 4–8 digit PIN so anyone holding this phone cannot open your khata. Remember it — there is no cloud recovery yet."}
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="PIN (4–8 digits)"><Input dir="ltr" type="password" inputMode="numeric" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></Field>
          <Btn onClick={() => {
            if (pin.length < 4) { notify("PIN must be at least 4 digits"); return; }
            update((s) => { s.settings.pinHash = hashPin(pin); return s; }, "set PIN lock");
            setPin(""); notify("PIN lock saved");
          }}><Save size={16} />{t("save")} PIN</Btn>
          {state.settings.pinHash && (
            <Btn variant="danger" onClick={() => { update((s) => { delete s.settings.pinHash; return s; }, "remove PIN lock"); notify("PIN lock removed"); }}>Remove PIN</Btn>
          )}
        </div>
      </Card>

      <Card>
        <h3 className="mb-2 flex items-center gap-2 font-bold"><Info size={17} />About TIJAROKHATA</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          <b>TIJAROKHATA (تجار و کھاتہ)</b> — One Platform. Every Business. Worldwide. Inventory, sales/POS, purchases,
          customer &amp; supplier khata (ledgers), accounting, branches, employees and reports in Urdu, Pashto and English.
        </p>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          <b>Phase 1 (current):</b> local app with IndexedDB offline storage and sample data.{" "}
          <b>Phase 2 (pending):</b> Supabase (Postgres, Auth, Row Level Security, cloud sync) and Vercel deployment —
          neither is connected yet, and no cloud keys are bundled. See <code>docs/SUPABASE_PHASE2.md</code> and{" "}
          <code>docs/VERCEL_PHASE2.md</code> in the repository.
        </p>
      </Card>

      <Modal open={confirmReset} title={t("resetDemo")} onClose={() => setConfirmReset(false)}>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          This replaces <b>all</b> current data on this device with the original sample data. Download a backup first if you need to keep anything.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => setConfirmReset(false)}>{t("cancel")}</Btn>
          <Btn variant="danger" onClick={() => { resetDemo(); setConfirmReset(false); }}>{t("resetDemo")}</Btn>
        </div>
      </Modal>
    </div>
  );
}
