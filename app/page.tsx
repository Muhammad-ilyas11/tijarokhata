"use client";
import React, { useMemo, useState } from "react";
import { LayoutDashboard, Boxes, ShoppingCart, Truck, Users, Building2, Calculator, GitBranch, UserCog, BarChart3, Settings as SettingsIcon, Bell, Search, Sun, Moon, Menu, X, WifiOff, ChevronDown } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Lang, View } from "@/types";
import Dashboard from "@/modules/Dashboard";
import Inventory from "@/modules/Inventory";
import Sales from "@/modules/Sales";
import Purchases from "@/modules/Purchases";
import Customers from "@/modules/Customers";
import Suppliers from "@/modules/Suppliers";
import Accounting from "@/modules/Accounting";
import Branches from "@/modules/Branches";
import Employees from "@/modules/Employees";
import Reports from "@/modules/Reports";
import Settings from "@/modules/Settings";
import Onboarding from "@/modules/Onboarding";
import { Input } from "@/components/ui";
import { hashPin } from "@/lib/calc";
import Assistant from "@/components/Assistant";

const NAV: { view: View; icon: React.ReactNode; key: string }[] = [
  { view: "dashboard", icon: <LayoutDashboard size={19} />, key: "dashboard" },
  { view: "inventory", icon: <Boxes size={19} />, key: "inventory" },
  { view: "sales", icon: <ShoppingCart size={19} />, key: "sales" },
  { view: "purchases", icon: <Truck size={19} />, key: "purchases" },
  { view: "customers", icon: <Users size={19} />, key: "customers" },
  { view: "suppliers", icon: <Building2 size={19} />, key: "suppliers" },
  { view: "accounting", icon: <Calculator size={19} />, key: "accounting" },
  { view: "branches", icon: <GitBranch size={19} />, key: "branches" },
  { view: "employees", icon: <UserCog size={19} />, key: "employees" },
  { view: "reports", icon: <BarChart3 size={19} />, key: "reports" },
  { view: "settings", icon: <SettingsIcon size={19} />, key: "settings" },
];

export default function Home() {
  const { state, ready, toast, t, update } = useStore();
  const [view, setView] = useState<View>("dashboard");
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState(false);
  const unread = state.notifications.filter((n) => !n.read).length;
  const pendingSync = state.syncQueue.filter((s) => s.status === "pending").length;

  const searchResults = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();
    const out: { label: string; view: View }[] = [];
    state.products.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)).slice(0, 4).forEach((p) => out.push({ label: "📦 " + p.name, view: "inventory" }));
    state.customers.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 3).forEach((c) => out.push({ label: "👤 " + c.name, view: "customers" }));
    state.suppliers.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 3).forEach((c) => out.push({ label: "🏭 " + c.name, view: "suppliers" }));
    state.sales.filter((s) => s.invoiceNo.toLowerCase().includes(q)).slice(0, 3).forEach((s) => out.push({ label: "🧾 " + s.invoiceNo, view: "sales" }));
    return out;
  }, [query, state]);

  if (!ready) return <div className="flex min-h-screen items-center justify-center"><div className="animate-pulse text-emerald-600 font-bold text-xl">TIJAROKHATA…</div></div>;
  if (state.settings.pinHash && !unlocked) return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form className="w-full max-w-xs rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onSubmit={(e) => { e.preventDefault(); if (hashPin(pinInput) === state.settings.pinHash) { setUnlocked(true); setPinError(false); } else setPinError(true); }}>
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-xl font-black text-white">T</div>
        <h1 className="font-black">{t("appName")}</h1>
        <p className="mb-4 text-sm text-slate-500">PIN لکھیں / Enter PIN</p>
        <Input dir="ltr" type="password" inputMode="numeric" maxLength={8} autoFocus value={pinInput}
          onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))} className="text-center text-2xl tracking-[0.5em]" />
        {pinError && <p className="mt-2 text-sm text-red-600">Wrong PIN / غلط پن</p>}
        <button type="submit" className="mt-4 w-full rounded-xl bg-emerald-600 px-4 py-2.5 font-bold text-white">Unlock / کھولیں</button>
      </form>
    </div>
  );
  if (!state.onboarded) return <><Onboarding />{toast && <Toast msg={toast} />}</>;

  const go = (v: View) => { setView(v); setMenuOpen(false); setQuery(""); };
  const setLang = (lang: Lang) => update((s) => { s.settings.lang = lang; s.business.language = lang; return s; });

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-4 py-3 sm:py-5">
        <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-2xl bg-emerald-600 text-lg font-black text-white">T</div>
        <div className="min-w-0">
          <div className="truncate font-black leading-tight">{t("appName")}</div>
          <div className="truncate text-[11px] text-slate-400">{state.business.name}</div>
        </div>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {NAV.map((n) => (
          <button key={n.view} onClick={() => go(n.view)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${view === n.view ? "bg-emerald-600 text-white shadow" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
            {n.icon}<span className="truncate">{t(n.key)}</span>
            {n.view === "inventory" && state.products.some((p) => p.stock <= p.minStock) && <span className="ms-auto rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">{state.products.filter((p) => p.stock <= p.minStock).length}</span>}
          </button>
        ))}
      </nav>
      <div className="border-t border-slate-100 p-3 text-[11px] text-slate-400 dark:border-slate-800">
        <div className="flex items-center gap-1.5"><WifiOff size={13} />{t("offlineReady")}</div>
        <div className="mt-1">{t("syncPending")}: {pendingSync}</div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 border-e border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:block">{sidebar}</aside>
      {menuOpen && (
        <div className="no-print fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setMenuOpen(false)}>
          <div className="h-full w-[min(18rem,86vw)] overflow-y-auto bg-white shadow-xl dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>{sidebar}</div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-30 flex flex-wrap items-center gap-x-1.5 gap-y-2 border-b border-slate-200 bg-white/90 px-2.5 py-2 backdrop-blur sm:px-5 sm:py-2.5 dark:border-slate-800 dark:bg-slate-900/90 sm:px-5">
          <button className="rounded-xl p-2 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Menu"><Menu size={20} /></button>
          <h1 className="min-w-0 flex-1 truncate text-[15px] font-bold sm:flex-none sm:text-base">{t(NAV.find((n) => n.view === view)?.key ?? "dashboard")}</h1>
          <div className="relative order-last mx-auto w-full max-w-md basis-full sm:order-none sm:basis-auto sm:flex-1">
            <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("search")} className="bg-slate-50 ps-9 dark:bg-slate-800" />
            {searchResults.length > 0 && (
              <div className="absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {searchResults.map((r, i) => <button key={i} onClick={() => go(r.view)} className="block w-full px-3 py-2 text-start text-sm hover:bg-slate-50 dark:hover:bg-slate-800">{r.label}</button>)}
              </div>
            )}
          </div>
          <select value={state.settings.lang} onChange={(e) => setLang(e.target.value as Lang)} className="w-[4.7rem] rounded-xl border border-slate-200 bg-white px-1 py-2 text-xs sm:w-auto sm:px-2 sm:text-sm dark:border-slate-700 dark:bg-slate-900" aria-label={t("language")}>
            <option value="ur">اردو</option><option value="ps">پښتو</option><option value="en">English</option>
          </select>
          <button className="rounded-xl p-2 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={t("theme")} onClick={() => update((s) => { s.settings.theme = s.settings.theme === "dark" ? "light" : "dark"; return s; })}>
            {state.settings.theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          <div className="relative">
            <button className="relative rounded-xl p-2 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={t("notifications")} onClick={() => setNotifOpen(!notifOpen)}>
              <Bell size={19} />{unread > 0 && <span className="absolute -end-0.5 -top-0.5 rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{unread}</span>}
            </button>
            {notifOpen && (
              <div className="absolute end-0 top-full z-40 mt-1 w-[min(20rem,calc(100vw-1.25rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-2 flex items-center justify-between"><b className="text-sm">{t("notifications")}</b>
                  <button className="text-xs text-emerald-600" onClick={() => update((s) => { s.notifications.forEach((n) => (n.read = true)); return s; })}>✓</button></div>
                {state.notifications.length === 0 && <p className="text-sm text-slate-400">{t("noData")}</p>}
                {state.notifications.slice(0, 8).map((n) => (
                  <div key={n.id} className={`rounded-xl p-2 text-sm ${n.read ? "opacity-60" : "bg-emerald-50 dark:bg-emerald-950"}`}>
                    <b>{n.title}</b><div className="text-slate-500 dark:text-slate-400">{n.body}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="relative">
            <button className="flex items-center gap-1 rounded-xl p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setProfileOpen(!profileOpen)}>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-700 dark:bg-emerald-950">{state.business.owner.charAt(0) || "O"}</span>
              <ChevronDown size={14} className="hidden sm:block" />
            </button>
            {profileOpen && (
              <div className="absolute end-0 top-full z-40 mt-1 w-[min(14rem,calc(100vw-1.25rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <b className="text-sm">{state.business.owner}</b>
                <div className="text-xs text-slate-400">{state.business.name} · {state.business.city}</div>
                <button className="mt-2 block w-full rounded-lg px-2 py-1.5 text-start text-sm hover:bg-slate-50 dark:hover:bg-slate-800" onClick={() => { go("settings"); setProfileOpen(false); }}>{t("settings")}</button>
                <button className="block w-full rounded-lg px-2 py-1.5 text-start text-sm hover:bg-slate-50 dark:hover:bg-slate-800" onClick={() => { update((s) => { s.onboarded = false; return s; }); setProfileOpen(false); }}>{t("setupBusiness")}</button>
              </div>
            )}
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] p-2.5 pb-24 sm:p-5 lg:pb-8">
          {view === "dashboard" && <Dashboard go={go} />}
          {view === "inventory" && <Inventory />}
          {view === "sales" && <Sales />}
          {view === "purchases" && <Purchases />}
          {view === "customers" && <Customers />}
          {view === "suppliers" && <Suppliers />}
          {view === "accounting" && <Accounting />}
          {view === "branches" && <Branches />}
          {view === "employees" && <Employees />}
          {view === "reports" && <Reports />}
          {view === "settings" && <Settings />}
        </main>
        <nav className="no-print fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-slate-200 bg-white/95 px-1 pb-[max(0.375rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 lg:hidden">
          {NAV.slice(0, 5).map((n) => (
            <button key={n.view} onClick={() => go(n.view)} className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1 text-[10px] ${view === n.view ? "bg-emerald-50 font-bold text-emerald-700 dark:bg-emerald-950" : "text-slate-400"}`}>{n.icon}{t(n.key).split(" ")[0]}</button>
          ))}
          <button onClick={() => setMenuOpen(true)} className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1 text-[10px] text-slate-400"><Menu size={19} />•••</button>
        </nav>
      </div>
      {toast && <Toast msg={toast} />}
      <Assistant go={go} />
    </div>
  );
}
const Toast = ({ msg }: { msg: string }) => (
  <div className="no-print fixed bottom-24 left-1/2 w-[calc(100vw-2rem)] max-w-sm text-center z-[60] -translate-x-1/2 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl dark:bg-white dark:text-slate-900 lg:bottom-6">{msg}</div>
);
