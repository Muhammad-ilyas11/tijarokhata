"use client";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ArrowLeft, ArrowRight, Check, Store, Factory, Globe, ClipboardCheck, Sparkles } from "lucide-react";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/calc";
import { Btn, Input, Select, Field, Badge } from "@/components/ui";
import type { Lang } from "@/types";

const schema = z.object({
  name: z.string().trim().min(2),
  owner: z.string().trim().min(2),
  logo: z.string().trim().optional(),
  country: z.string().trim().min(2),
  province: z.string().trim().optional().default(""),
  city: z.string().trim().min(1),
  address: z.string().trim().optional().default(""),
  phone: z.string().trim().min(7),
  email: z.string().trim().email().or(z.literal("")),
  industry: z.string().trim().min(1),
  businessType: z.string().trim().min(1),
  currency: z.string().trim().min(3),
  language: z.enum(["ur", "ps", "en"]),
  financialYear: z.string().trim().min(1),
  timezone: z.string().trim().min(1),
});
type FormValues = z.infer<typeof schema>;

const L: Record<string, Record<string, string>> = {
  en: { stepBusiness: "Business Info", stepIndustry: "Industry Template", stepPrefs: "Language & Currency", stepReview: "Review & Finish", next: "Next", back: "Back", province: "Province / State", businessType: "Business Type", financialYear: "Financial Year", timezone: "Timezone", logo: "Logo URL (optional)", required: "This field is required (min. length applies)", invalidEmail: "Enter a valid email address", chooseIndustry: "Choose your industry — starter categories will be added for you", starterCats: "Starter categories", prefsHint: "Language changes apply immediately so you can preview the app.", reviewHint: "Check your details, then finish setup. You can change everything later in Settings.", sole: "Sole Proprietor", partnership: "Partnership", company: "Company / Pvt Ltd", wholesale: "Wholesale", retail: "Retail", distributor: "Distributor", manufacturer: "Manufacturer", services: "Services" },
  ur: { stepBusiness: "کاروبار کی معلومات", stepIndustry: "صنعت کا نمونہ", stepPrefs: "زبان اور کرنسی", stepReview: "جائزہ اور تکمیل", next: "اگلا", back: "پیچھے", province: "صوبہ", businessType: "کاروبار کی قسم", financialYear: "مالی سال", timezone: "ٹائم زون", logo: "لوگو لنک (اختیاری)", required: "یہ خانہ ضروری ہے", invalidEmail: "درست ای میل لکھیں", chooseIndustry: "اپنی صنعت منتخب کریں — ابتدائی زمرے خود شامل ہو جائیں گے", starterCats: "ابتدائی زمرے", prefsHint: "زبان فوراً بدل جائے گی تاکہ آپ پیش نظارہ دیکھ سکیں۔", reviewHint: "تفصیلات چیک کریں اور ترتیب مکمل کریں۔ بعد میں ترتیبات میں سب بدل سکتے ہیں۔", sole: "واحد مالک", partnership: "شراکت داری", company: "کمپنی", wholesale: "تھوک", retail: "پرچون", distributor: "تقسیم کار", manufacturer: "تیار کنندہ", services: "خدمات" },
  ps: { stepBusiness: "د کاروبار معلومات", stepIndustry: "د صنعت نمونه", stepPrefs: "ژبه او اسعار", stepReview: "کتنه او بشپړول", next: "بل", back: "شاته", province: "ولایت", businessType: "د کاروبار ډول", financialYear: "مالي کال", timezone: "وخت زون", logo: "د لوګو لینک (اختیاري)", required: "دا ډګر اړین دی", invalidEmail: "سم بریښنالیک ولیکئ", chooseIndustry: "خپله صنعت وټاکئ — پیلني کټګورۍ به درته زیاتې شي", starterCats: "پیلني کټګورۍ", prefsHint: "ژبه سمدلاسه بدلېږي تر څو مخکتنه وګورئ.", reviewHint: "خپل معلومات وګورئ او تنظیم بشپړ کړئ. وروسته په ترتیباتو کې هر څه بدلولی شئ.", sole: "یوازینی مالک", partnership: "شراکت", company: "شرکت", wholesale: "عمده", retail: "پرچون", distributor: "وېشونکی", manufacturer: "جوړونکی", services: "خدمتونه" },
};

interface Template { key: string; label: Record<Lang, string>; categories: string[] }
const TEMPLATES: Template[] = [
  { key: "retail", label: { en: "Retail", ur: "پرچون", ps: "پرچون" }, categories: ["General", "Food & Drink", "Household", "Personal Care"] },
  { key: "wholesale", label: { en: "Wholesale / General Trading", ur: "تھوک / عمومی تجارت", ps: "عمده / عمومي سوداګري" }, categories: ["Grocery", "Beverages", "Household", "Stationery"] },
  { key: "distribution", label: { en: "Distribution", ur: "تقسیم", ps: "وېش" }, categories: ["FMCG", "Beverages", "Dairy", "Frozen"] },
  { key: "manufacturing", label: { en: "Manufacturing", ur: "تیاری / مینوفیکچرنگ", ps: "جوړونه" }, categories: ["Raw Materials", "Finished Goods", "Packaging", "Spare Parts"] },
  { key: "electrical", label: { en: "Electrical", ur: "بجلی کا سامان", ps: "برېښنايي سامان" }, categories: ["Electrical", "Cables & Wires", "Lighting", "Switches & Sockets"] },
  { key: "solar", label: { en: "Solar", ur: "سولر", ps: "لمریز" }, categories: ["Solar Panels", "Inverters", "Batteries", "Mounting & Accessories"] },
  { key: "spices", label: { en: "Spices", ur: "مصالحہ جات", ps: "مصالحې" }, categories: ["Spices", "Dry Fruits", "Herbs", "Blends"] },
  { key: "grocery", label: { en: "Grocery / Kiryana", ur: "کریانہ / گروسری", ps: "کريانه" }, categories: ["Grocery", "Atta & Rice", "Oil & Ghee", "Tea & Sugar"] },
  { key: "flour", label: { en: "Flour Mill", ur: "آٹا چکی / فلور مل", ps: "اوړو مل" }, categories: ["Flour", "Wheat", "Bran", "Maida & Suji"] },
  { key: "hardware", label: { en: "Hardware", ur: "ہارڈویئر", ps: "هارډویر" }, categories: ["Hardware", "Tools", "Paint", "Plumbing"] },
  { key: "clothing", label: { en: "Clothing", ur: "کپڑے", ps: "جامې" }, categories: ["Men", "Women", "Kids", "Fabric"] },
  { key: "electronics", label: { en: "Electronics", ur: "الیکٹرانکس", ps: "الیکټرانیک" }, categories: ["Mobiles", "Accessories", "Home Appliances", "Computers"] },
  { key: "construction", label: { en: "Construction Materials", ur: "تعمیراتی سامان", ps: "ساختماني توکي" }, categories: ["Cement", "Steel", "Bricks & Blocks", "Sand & Aggregate"] },
  { key: "other", label: { en: "Other", ur: "دیگر", ps: "نور" }, categories: ["General"] },
];

const CURRENCIES = ["PKR", "AFN", "USD", "EUR", "GBP", "AED", "SAR", "QAR", "KWD", "INR", "CNY", "TRY"];
const TIMEZONES = ["Asia/Karachi", "Asia/Kabul", "Asia/Dubai", "Asia/Riyadh", "Asia/Qatar", "Asia/Kolkata", "Asia/Shanghai", "Europe/Istanbul", "Europe/London", "America/New_York", "America/Chicago", "America/Los_Angeles", "Australia/Sydney", "UTC"];
const FINANCIAL_YEARS = ["Jul–Jun", "Jan–Dec", "Apr–Mar", "Oct–Sep"];
const STEP_FIELDS: (keyof FormValues)[][] = [
  ["name", "owner", "logo", "country", "province", "city", "address", "phone", "email", "businessType", "financialYear"],
  ["industry"],
  ["language", "currency", "timezone"],
  [],
];

export default function Onboarding() {
  const { state, t, update, notify } = useStore();
  const [step, setStep] = useState(0);
  const [startMode, setStartMode] = useState<"empty" | "sample" | "keep">(state.onboarded ? "keep" : "empty");
  const [errors, setErrors] = useState<Partial<Record<keyof FormValues, string>>>({});
  const lang = state.settings.lang;
  const l = (k: string) => L[lang]?.[k] ?? L.en[k] ?? k;

  const { register, watch, setValue, getValues } = useForm<FormValues>({
    defaultValues: {
      name: state.business.name, owner: state.business.owner, logo: state.business.logo ?? "",
      country: state.business.country, province: state.business.province, city: state.business.city,
      address: state.business.address, phone: state.business.phone, email: state.business.email,
      industry: TEMPLATES.some((x) => x.key === state.business.industry) ? state.business.industry : "wholesale",
      businessType: state.business.businessType || "Wholesale",
      currency: state.settings.currency, language: state.settings.lang,
      financialYear: state.business.financialYear || "Jul–Jun", timezone: state.settings.timezone,
    },
  });
  const values = watch();

  // Live language preview while choosing.
  useEffect(() => {
    if (values.language && values.language !== state.settings.lang) {
      update((s) => { s.settings.lang = values.language; s.business.language = values.language; return s; });
    }
  }, [values.language, state.settings.lang, update]);

  const validateStep = (s: number): boolean => {
    const result = schema.safeParse(getValues());
    const next: Partial<Record<keyof FormValues, string>> = {};
    if (!result.success) {
      for (const issue of result.error.issues) {
        const field = issue.path[0] as keyof FormValues;
        if (STEP_FIELDS[s].includes(field) && !next[field]) {
          next[field] = field === "email" ? l("invalidEmail") : l("required");
        }
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const finish = () => {
    const result = schema.safeParse(getValues());
    if (!result.success) {
      const next: Partial<Record<keyof FormValues, string>> = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0] as keyof FormValues;
        if (!next[field]) next[field] = field === "email" ? l("invalidEmail") : l("required");
      }
      setErrors(next);
      setStep(STEP_FIELDS.findIndex((fields) => fields.some((f) => next[f])));
      return;
    }
    const v = result.data;
    const template = TEMPLATES.find((x) => x.key === v.industry);
    update((s) => {
      s.business = {
        name: v.name, owner: v.owner, logo: v.logo || undefined, country: v.country,
        province: v.province ?? "", city: v.city, address: v.address ?? "", phone: v.phone,
        email: v.email, industry: v.industry, businessType: v.businessType,
        currency: v.currency, language: v.language, financialYear: v.financialYear, timezone: v.timezone,
      };
      s.settings = { ...s.settings, lang: v.language, currency: v.currency, timezone: v.timezone };
      if (startMode === "empty") {
        // fresh business: remove all sample trading data, keep structure
        s.products = []; s.customers = []; s.suppliers = []; s.sales = []; s.purchases = [];
        s.payments = []; s.expenses = []; s.stockMovements = []; s.journal = [];
        s.employees = s.employees.filter((e) => e.role === "Owner");
        s.notifications = []; s.counters = { sale: 1000, purchase: 500 };
        s.categories = [];
      }
      for (const name of template?.categories ?? []) {
        if (!s.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
          s.categories.push({ id: uid(), name });
        }
      }
      s.onboarded = true;
      return s;
    }, "complete onboarding");
    notify(t("welcome"));
  };

  const exploreSample = () => {
    update((s) => { s.onboarded = true; return s; }, "explore sample data");
  };

  const steps = [
    { label: l("stepBusiness"), icon: <Store size={18} /> },
    { label: l("stepIndustry"), icon: <Factory size={18} /> },
    { label: l("stepPrefs"), icon: <Globe size={18} /> },
    { label: l("stepReview"), icon: <ClipboardCheck size={18} /> },
  ];
  const err = (f: keyof FormValues) => errors[f] ? <span className="mt-1 block text-xs text-red-600">{errors[f]}</span> : null;
  const selectedTemplate = TEMPLATES.find((x) => x.key === values.industry);
  const reviewRows: [string, string][] = [
    [t("businessName"), values.name], [t("ownerName"), values.owner],
    [t("industry"), selectedTemplate?.label[lang] ?? values.industry],
    [l("businessType"), values.businessType], [t("country"), values.country],
    [l("province"), values.province ?? ""], [t("city"), values.city],
    [t("address"), values.address ?? ""], [t("phone"), values.phone], [t("email"), values.email],
    [t("language"), values.language === "ur" ? "اردو" : values.language === "ps" ? "پښتو" : "English"],
    [t("currency"), values.currency], [l("timezone"), values.timezone], [l("financialYear"), values.financialYear],
  ];

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-sky-50 p-2.5 sm:p-4 dark:from-slate-950 dark:via-slate-900 dark:to-emerald-950">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-4 sm:rounded-3xl shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:p-8">
        <div className="mb-4 text-center sm:mb-6">
          <h1 className="text-2xl font-extrabold sm:text-3xl text-emerald-700 dark:text-emerald-400">{t("appName")}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("tagline")}</p>
          <h2 className="mt-4 text-lg font-bold sm:text-xl">{t("welcome")}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t("setupBusiness")}</p>
        </div>

        <ol className="mb-4 grid grid-cols-4 gap-1.5 sm:mb-6 sm:gap-2">
          {steps.map((s, i) => (
            <li key={s.label}>
              <button type="button" disabled={i > step} onClick={() => i < step && setStep(i)}
                className={`flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2 sm:rounded-2xl sm:px-2 sm:py-3 text-center text-xs font-medium transition ${i === step ? "bg-emerald-600 text-white" : i < step ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-50 text-slate-400 dark:bg-slate-800"}`}>
                {i < step ? <Check size={18} /> : s.icon}
                <span className="hidden sm:block">{s.label}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="mb-6 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>

        {step === 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("businessName") + " *"}><Input {...register("name")} />{err("name")}</Field>
            <Field label={t("ownerName") + " *"}><Input {...register("owner")} />{err("owner")}</Field>
            <Field label={l("logo")}><Input dir="ltr" {...register("logo")} /></Field>
            <Field label={t("country") + " *"}><Input {...register("country")} />{err("country")}</Field>
            <Field label={l("province")}><Input {...register("province")} /></Field>
            <Field label={t("city") + " *"}><Input {...register("city")} />{err("city")}</Field>
            <Field label={t("address")}><Input {...register("address")} /></Field>
            <Field label={t("phone") + " *"}><Input dir="ltr" type="tel" {...register("phone")} />{err("phone")}</Field>
            <Field label={t("email")}><Input dir="ltr" type="email" {...register("email")} />{err("email")}</Field>
            <Field label={l("businessType")}>
              <Select {...register("businessType")}>
                <option value="Sole Proprietor">{l("sole")}</option>
                <option value="Partnership">{l("partnership")}</option>
                <option value="Company">{l("company")}</option>
                <option value="Wholesale">{l("wholesale")}</option>
                <option value="Retail">{l("retail")}</option>
                <option value="Distributor">{l("distributor")}</option>
                <option value="Manufacturer">{l("manufacturer")}</option>
                <option value="Services">{l("services")}</option>
              </Select>
            </Field>
            <Field label={l("financialYear")}>
              <Select {...register("financialYear")}>
                {FINANCIAL_YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
              </Select>
            </Field>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500 dark:text-slate-400">{l("chooseIndustry")}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TEMPLATES.map((tpl) => (
                <button key={tpl.key} type="button" onClick={() => setValue("industry", tpl.key, { shouldDirty: true })}
                  className={`rounded-2xl border px-3 py-3 text-start text-sm font-medium transition ${values.industry === tpl.key ? "border-emerald-600 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-900" : "border-slate-200 hover:border-emerald-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"}`}>
                  {tpl.label[lang]}
                </button>
              ))}
            </div>
            {err("industry")}
            {selectedTemplate && (
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">{l("starterCats")}</p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedTemplate.categories.map((c) => <Badge key={c} tone="green">{c}</Badge>)}
                </div>
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500 dark:text-slate-400">{l("prefsHint")}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t("language")}>
                <Select {...register("language")}>
                  <option value="ur">اردو (Urdu)</option>
                  <option value="ps">پښتو (Pashto)</option>
                  <option value="en">English</option>
                </Select>
              </Field>
              <Field label={t("currency")}>
                <Select {...register("currency")}>
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </Field>
              <Field label={l("timezone")}>
                <Select {...register("timezone")}>
                  {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                </Select>
              </Field>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500 dark:text-slate-400">{l("reviewHint")}</p>
            <dl className="grid gap-x-6 gap-y-2 rounded-2xl border border-slate-100 p-4 text-sm dark:border-slate-800 sm:grid-cols-2">
              {reviewRows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-slate-50 py-1 dark:border-slate-800">
                  <dt className="text-slate-400">{k}</dt>
                  <dd className="text-end font-medium">{v || "—"}</dd>
                </div>
              ))}
            </dl>
            <div className="grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => setStartMode("empty")} className={`rounded-2xl border px-3 py-3 text-start text-sm ${startMode === "empty" ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200 dark:bg-emerald-950" : "border-slate-200 dark:border-slate-700"}`}>
                <b>{lang === "ur" ? "خالی کاروبار سے شروع" : lang === "ps" ? "له تش کاروبار پیل" : "Start with empty business"}</b>
                <span className="block text-xs text-slate-500">{lang === "ur" ? "نمونہ ڈیٹا ختم ہو جائے گا، اپنا اصل ڈیٹا ڈالیں" : lang === "ps" ? "نمونه معلومات به ړنګ شي" : "Sample data is removed; enter your real data"}</span>
              </button>
              <button type="button" onClick={() => setStartMode(state.onboarded ? "keep" : "sample")} className={`rounded-2xl border px-3 py-3 text-start text-sm ${startMode !== "empty" ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200 dark:bg-emerald-950" : "border-slate-200 dark:border-slate-700"}`}>
                <b>{state.onboarded ? (lang === "ur" ? "موجودہ ڈیٹا رکھیں" : "Keep current data") : (lang === "ur" ? "نمونہ ڈیٹا رکھیں" : lang === "ps" ? "نمونه وساتئ" : "Keep sample data")}</b>
                <span className="block text-xs text-slate-500">{lang === "ur" ? "سیکھنے کے لیے نمونہ ریکارڈ رہیں گے" : "Example records stay for learning"}</span>
              </button>
            </div>
            {selectedTemplate && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="me-1 text-xs font-medium uppercase tracking-wide text-slate-400">{l("starterCats")}:</span>
                {selectedTemplate.categories.map((c) => <Badge key={c} tone="green">{c}</Badge>)}
              </div>
            )}
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <Btn variant="soft" onClick={exploreSample}><Sparkles size={16} />{t("skipDemo")}</Btn>
          <div className="flex gap-2">
            {step > 0 && (
              <Btn variant="ghost" onClick={() => setStep(step - 1)}>
                <ArrowLeft size={16} className="rtl:rotate-180" />{l("back")}
              </Btn>
            )}
            {step < steps.length - 1 ? (
              <Btn onClick={() => { if (validateStep(step)) setStep(step + 1); }}>
                {l("next")}<ArrowRight size={16} className="rtl:rotate-180" />
              </Btn>
            ) : (
              <Btn onClick={finish}><Check size={16} />{t("finish")}</Btn>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
