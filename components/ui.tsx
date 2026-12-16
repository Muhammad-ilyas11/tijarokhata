"use client";
import React from "react";
import { X, Mic, Square } from "lucide-react";
import { parseSpokenNumber, voiceLangFor } from "@/lib/voice";

export const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:rounded-2xl sm:p-4 dark:border-slate-800 dark:bg-slate-900 ${className}`}>{children}</div>
);
export const Btn = ({ children, onClick, variant = "primary", className = "", type }: { children: React.ReactNode; onClick?: () => void; variant?: "primary" | "ghost" | "danger" | "soft"; className?: string; type?: "button" | "submit" }) => (
  <button type={type ?? "button"} onClick={onClick} className={`inline-flex items-center gap-1.5 rounded-xl min-h-10 justify-center px-3 py-2 text-[13px] sm:px-3.5 sm:text-sm font-medium transition active:scale-[.98] ${variant === "primary" ? "bg-emerald-600 text-white hover:bg-emerald-700" : variant === "danger" ? "bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-950" : variant === "soft" ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300" : "border border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"} ${className}`}>{children}</button>
);

type SR = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  start: () => void; stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
const speechCtor = (): (new () => SR) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
const VOICE_TYPES = new Set(["text", "search", "tel", "number"]);

/** Mic button: speak Urdu/Pashto/English (app language) and text fills in.
 *  Number fields understand dictated amounts ("پانچ ہزار" -> 5000). */
function useVoice(apply: (text: string, isFinal: boolean) => void, isNumber: boolean) {
  const [listening, setListening] = React.useState(false);
  const recRef = React.useRef<SR | null>(null);
  const baseRef = React.useRef("");
  React.useEffect(() => () => { try { recRef.current?.stop(); } catch { /* noop */ } }, []);
  const toggle = (currentValue: string) => {
    if (listening) { try { recRef.current?.stop(); } catch { /* noop */ } return; }
    const Ctor = speechCtor();
    if (!Ctor) {
      alert("آواز سے لکھنا اس براؤزر میں نہیں چلتا۔ Chrome استعمال کریں۔\nVoice typing is not supported in this browser. Please use Chrome.");
      return;
    }
    const rec = new Ctor();
    rec.lang = voiceLangFor(document.documentElement.lang || "ur");
    rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    baseRef.current = isNumber ? "" : currentValue.trim();
    rec.onresult = (e) => {
      let interim = "", final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) final += r[0].transcript; else interim += r[0].transcript;
      }
      const spoken = (final || interim).trim();
      if (!spoken) return;
      if (isNumber) {
        const n = parseSpokenNumber(spoken);
        if (n !== null) apply(String(n), !!final);
      } else {
        apply(baseRef.current ? `${baseRef.current} ${spoken}` : spoken, !!final);
      }
    };
    rec.onerror = (e) => {
      setListening(false);
      if (e.error === "not-allowed" || e.error === "service-not-allowed")
        alert("مائیک کی اجازت نہیں ملی۔ براؤزر میں مائیک Allow کریں۔\nMicrophone permission denied. Please allow the microphone.");
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    try { rec.start(); setListening(true); } catch { setListening(false); }
  };
  return { listening, toggle };
}

const MicButton = ({ listening, onClick }: { listening: boolean; onClick: () => void }) => (
  <button type="button" tabIndex={-1} onClick={onClick}
    aria-label={listening ? "Stop voice input / آواز بند کریں" : "Voice input / بول کر لکھیں"}
    title={listening ? "سن رہا ہے… بند کرنے کے لیے دبائیں" : "بول کر لکھیں (اردو / پښتو / English)"}
    className={`absolute end-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full transition ${listening ? "animate-pulse bg-red-500 text-white" : "text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950"}`}>
    {listening ? <Square size={14} /> : <Mic size={17} />}
  </button>
);

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { voice?: boolean };
export function Input(props: InputProps) {
  const { voice, ...rest } = props;
  const ref = React.useRef<HTMLInputElement | null>(null);
  const type = rest.type ?? "text";
  const showMic = voice !== false && VOICE_TYPES.has(type) && !rest.disabled && !rest.readOnly;
  const setValue = (value: string) => {
    const el = ref.current;
    if (rest.onChange) {
      rest.onChange({ target: { value }, currentTarget: { value } } as React.ChangeEvent<HTMLInputElement>);
    } else if (el) {
      // Uncontrolled (e.g. react-hook-form): set via native setter + events.
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
      setter?.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
  };
  const { listening, toggle } = useVoice(setValue, type === "number");
  const input = (
    <input {...rest}
      ref={(el) => {
        ref.current = el;
        const r = (props as { ref?: React.Ref<HTMLInputElement> }).ref;
        if (typeof r === "function") r(el); else if (r && typeof r === "object") (r as { current: HTMLInputElement | null }).current = el;
      }}
      className={`w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-emerald-900 ${showMic ? "pe-11" : ""} ${rest.className ?? ""}`} />
  );
  if (!showMic) return input;
  return (
    <span className="relative block">
      {input}
      <MicButton listening={listening} onClick={() => toggle(String(rest.value ?? ref.current?.value ?? ""))} />
    </span>
  );
}

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { voice?: boolean };
export function Textarea(props: TextareaProps) {
  const { voice, ...rest } = props;
  const setValue = (value: string) => {
    rest.onChange?.({ target: { value }, currentTarget: { value } } as React.ChangeEvent<HTMLTextAreaElement>);
  };
  const { listening, toggle } = useVoice(setValue, false);
  return (
    <span className="relative block">
      <textarea {...rest} className={`w-full rounded-xl border border-slate-200 bg-white px-3 py-2 pe-11 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-emerald-900 ${rest.className ?? ""}`} />
      {voice !== false && !rest.disabled && (
        <span className="absolute end-0 top-5"><MicButton listening={listening} onClick={() => toggle(String(rest.value ?? ""))} /></span>
      )}
    </span>
  );
}

export const Select = (props: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...props} className={`w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 ${props.className ?? ""}`} />
);
export const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400"><span className="mb-1 block">{label}</span>{children}</label>
);
export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-4 sm:p-5 dark:bg-slate-900 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold">{title}</h3>
          <button onClick={onClose} className="rounded-full p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
export const Badge = ({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "green" | "red" | "amber" }) => (
  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${tone === "green" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : tone === "red" ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300" : tone === "amber" ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>{children}</span>
);
export const Empty = ({ text }: { text: string }) => <div className="py-6 text-center sm:py-10 text-sm text-slate-400">{text}</div>;
export const TableWrap = ({ children }: { children: React.ReactNode }) => (
  <div className="-mx-1 overflow-x-auto rounded-xl px-1 sm:mx-0 sm:rounded-2xl sm:px-0 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
    <table className="w-full min-w-[540px] text-[13px] sm:min-w-[640px] sm:text-sm [&_td]:px-2.5 [&_td]:py-2 sm:[&_td]:px-3 sm:[&_td]:py-2.5 [&_th]:px-2.5 [&_th]:py-2 sm:[&_th]:px-3 sm:[&_th]:py-2.5 [&_th]:text-start [&_th]:text-xs [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-slate-400 [&_tbody_tr]:border-t [&_tbody_tr]:border-slate-100 dark:[&_tbody_tr]:border-slate-800">{children}</table>
  </div>
);
export const Stat = ({ label, value, icon, tone }: { label: string; value: string; icon: React.ReactNode; tone: string }) => (
  <Card className="flex min-w-0 items-center gap-2 !p-2.5 sm:gap-3 sm:!p-4">
    <div className={`shrink-0 rounded-xl p-1.5 [&_svg]:h-[18px] [&_svg]:w-[18px] sm:rounded-2xl sm:p-2.5 sm:[&_svg]:h-5 sm:[&_svg]:w-5 ${tone}`}>{icon}</div>
    <div className="min-w-0"><div className="truncate text-[11px] leading-tight text-slate-500 dark:text-slate-400 sm:text-xs">{label}</div><div className="truncate text-[15px] font-bold leading-tight sm:text-lg" title={value}>{value}</div></div>
  </Card>
);
