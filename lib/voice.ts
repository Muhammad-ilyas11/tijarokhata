// Voice input helpers (Web Speech API). Recognition language follows the
// app language: Urdu -> ur-PK, Pashto -> ps-AF, English -> en-US.
export const VOICE_LANGS: Record<string, string> = { ur: "ur-PK", ps: "ps-AF", en: "en-US" };
export const voiceLangFor = (appLang: string) => VOICE_LANGS[appLang] ?? "ur-PK";

const DIGITS: Record<string, string> = {
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9", // Urdu/Persian
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9", // Arabic
};
export const normalizeDigits = (s: string) => s.replace(/[۰-۹٠-٩]/g, (c) => DIGITS[c] ?? c);

// Spoken number words (Urdu / Pashto / English) so amounts can be dictated.
const WORDS: Record<string, number> = {
  // Urdu
  "صفر": 0, "ایک": 1, "دو": 2, "تین": 3, "چار": 4, "پانچ": 5, "چھ": 6, "سات": 7, "آٹھ": 8, "نو": 9, "دس": 10,
  "گیارہ": 11, "بارہ": 12, "تیرہ": 13, "چودہ": 14, "پندرہ": 15, "سولہ": 16, "سترہ": 17, "اٹھارہ": 18, "انیس": 19,
  "بیس": 20, "تیس": 30, "چالیس": 40, "پچاس": 50, "ساٹھ": 60, "ستر": 70, "اسی": 80, "نوے": 90,
  "سو": 100, "ہزار": 1000, "لاکھ": 100000, "کروڑ": 10000000,
  // Pashto
  "یو": 1, "دوه": 2, "درې": 3, "څلور": 4, "پنځه": 5, "شپږ": 6, "اووه": 7, "اته": 8, "نهه": 9, "لس": 10,
  "شل": 20, "دېرش": 30, "څلوېښت": 40, "پنځوس": 50, "شپېته": 60, "اویا": 70, "اتیا": 80, "نوي": 90,
  "سل": 100, "زر": 1000, "زره": 1000, "لک": 100000,
  // English
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100, thousand: 1000, lakh: 100000, million: 1000000,
};
export const NUMBER_WORDS = WORDS;
const MULTIPLIERS = new Set([100, 1000, 100000, 1000000, 10000000]);

/** Parse a dictated amount like "پانچ ہزار", "5,000", "۵۰۰" or "two hundred fifty". */
export function parseSpokenNumber(text: string): number | null {
  const cleaned = normalizeDigits(text).replace(/[,،]/g, "").trim().toLowerCase();
  const direct = cleaned.match(/-?\d+(?:\.\d+)?/);
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const hasWords = tokens.some((t) => t in WORDS);
  if (!hasWords) return direct ? Number(direct[0]) : null;
  let total = 0, current = 0, seen = false;
  for (const tok of tokens) {
    if (/^\d+$/.test(tok)) { current += Number(tok); seen = true; continue; }
    const v = WORDS[tok];
    if (v === undefined) continue;
    seen = true;
    if (MULTIPLIERS.has(v)) {
      if (v === 100) current = (current || 1) * 100;
      else { total += (current || 1) * v; current = 0; }
    } else current += v;
  }
  return seen ? total + current : null;
}
