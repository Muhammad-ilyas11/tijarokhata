"use client";
import React, { useEffect, useRef, useState } from "react";
import { Bot, X, Send, Volume2, VolumeX } from "lucide-react";
import { useStore } from "@/lib/store";
import { assistantReply, type AssistantAction } from "@/lib/assistant";
import { voiceLangFor } from "@/lib/voice";
import { today, uid } from "@/lib/calc";
import { Input } from "@/components/ui";
import type { View } from "@/types";

interface Msg { role: "user" | "bot"; text: string }

const CHIPS: Record<string, string[]> = {
  ur: ["بل بناؤ 2 چاول اور 1 تیل", "خلاصہ بتاؤ", "کم اسٹاک بتاؤ", "مدد"],
  ps: ["لنډیز وښیه", "کم سټاک وښیه", "د نن پلور", "مرسته"],
  en: ["Summary", "Low stock", "Today sales", "Help"],
};
const GREET: Record<string, string> = {
  ur: "السلام علیکم! میں تجار و کھاتہ اسسٹنٹ ہوں۔ بول کر یا لکھ کر حکم دیں، مثال: «احمد کا بقایا» یا «خرچ 500 چائے»۔",
  ps: "السلام علیکم! زه د تجار و کھاتہ مرستیال یم۔ په غږ یا لیکلو امر راکړئ۔",
  en: "Assalam-o-Alaikum! I am your TIJAROKHATA assistant. Speak or type a command, e.g. \"balance of Ahmed\".",
};

/** Floating in-app AI assistant: chat + voice, searches khata and adds entries. */
export default function Assistant({ go }: { go: (v: View) => void }) {
  const { state, update, recordPayment, recordSale, addProduct } = useStore();
  const lang = state.settings.lang;
  const [open, setOpen] = useState(false);
  const [speak, setSpeak] = useState(false);
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (open && msgs.length === 0) setMsgs([{ role: "bot", text: GREET[lang] ?? GREET.ur }]); }, [open, lang, msgs.length]);
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }); }, [msgs, open]);

  const say = (text: string) => {
    if (!speak || typeof window === "undefined" || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text.replace(/[✅⚠️📦👤🏭📅🧾📈🤲💵·]/g, " "));
    u.lang = voiceLangFor(lang);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };

  const apply = (a: AssistantAction) => {
    switch (a.kind) {
      case "navigate": go(a.view); break;
      case "bill":
        try { localStorage.setItem("tijarokhata-bill-command", a.command); } catch { /* noop */ }
        go("sales");
        window.dispatchEvent(new Event("tijarokhata-bill"));
        setOpen(false);
        break;
      case "addCustomer":
        update((s) => { s.customers.unshift({ id: uid(), name: a.name, phone: a.phone, address: "", city: "", email: "", openingBalance: 0, notes: "" }); return s; }, "assistant add customer");
        break;
      case "addSupplier":
        update((s) => { s.suppliers.unshift({ id: uid(), name: a.name, phone: a.phone, address: "", city: "", email: "", openingBalance: 0, notes: "" }); return s; }, "assistant add supplier");
        break;
      case "addProduct":
        addProduct({
          name: a.name, sku: "SKU-" + uid().slice(0, 6).toUpperCase(), barcode: "", category: "General", brand: "",
          description: "", purchasePrice: a.price, wholesalePrice: a.price, retailPrice: a.price, minPrice: a.price,
          stock: a.stock, minStock: 5, maxStock: 1000, unit: "Piece",
          warehouseId: state.warehouses[0]?.id ?? "", supplierId: undefined, taxRate: 0,
          status: "active", variants: "", customFields: "",
        });
        break;
      case "expense":
        update((s) => { s.expenses.unshift({ id: uid(), date: today(), category: a.note, amount: a.amount, note: a.note }); return s; }, "assistant expense");
        break;
      case "customerPayment":
        recordPayment({ kind: "customer_in", partyId: a.customerId, partyName: a.partyName, amount: a.amount, method: "Cash", note: "Assistant" });
        break;
      case "supplierPayment":
        recordPayment({ kind: "supplier_out", partyId: a.supplierId, partyName: a.partyName, amount: a.amount, method: "Cash", note: "Assistant" });
        break;
      case "sale": {
        const p = state.products.find((x) => x.id === a.productId);
        if (p) recordSale({
          customerId: a.customerId,
          items: [{ productId: p.id, name: p.name, qty: a.qty, price: p.retailPrice, cost: p.purchasePrice, discount: 0, taxRate: p.taxRate }],
          discount: 0, received: a.received, branchId: state.branches[0]?.id ?? "",
        });
        break;
      }
    }
  };

  const send = (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text) return;
    setInput("");
    const result = assistantReply(state, text, lang);
    if (result.action) apply(result.action);
    setMsgs((m) => [...m, { role: "user", text }, { role: "bot", text: result.text }]);
    say(result.text);
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(!open)} aria-label="AI Assistant / اسسٹنٹ"
        className="no-print fixed bottom-24 end-3 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xl transition hover:bg-emerald-700 active:scale-95 lg:bottom-6 lg:end-6">
        {open ? <X size={24} /> : <Bot size={26} />}
      </button>
      {open && (
        <div className="no-print fixed bottom-40 end-3 z-40 flex h-[min(34rem,calc(100dvh-11rem))] w-[min(24rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900 lg:bottom-24 lg:end-6">
          <div className="flex items-center gap-2 bg-emerald-600 px-4 py-3 text-white">
            <Bot size={20} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold">TIJAROKHATA Assistant</div>
              <div className="text-[11px] opacity-90">اردو · پښتو · English — بول کر حکم دیں</div>
            </div>
            <button type="button" onClick={() => setSpeak(!speak)} aria-label="Speak replies"
              className="rounded-full p-2 hover:bg-white/20">{speak ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
          </div>
          <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto bg-slate-50 p-3 dark:bg-slate-950">
            {msgs.map((m, i) => (
              <div key={i} className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-relaxed ${m.role === "user" ? "ms-auto bg-emerald-600 text-white" : "me-auto border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"}`}>{m.text}</div>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 border-t border-slate-100 px-3 py-2 dark:border-slate-800">
            {(CHIPS[lang] ?? CHIPS.ur).map((c) => (
              <button key={c} type="button" onClick={() => send(c)}
                className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300">{c}</button>
            ))}
          </div>
          <form className="flex items-center gap-2 border-t border-slate-100 p-2.5 dark:border-slate-800"
            onSubmit={(e) => { e.preventDefault(); send(); }}>
            <div className="min-w-0 flex-1">
              <Input value={input} onChange={(e) => setInput(e.target.value)}
                placeholder={lang === "en" ? "Ask or tap mic…" : "لکھیں یا مائیک دبا کر بولیں…"} />
            </div>
            <button type="submit" aria-label="Send" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white hover:bg-emerald-700">
              <Send size={17} className="rtl:-scale-x-100" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
