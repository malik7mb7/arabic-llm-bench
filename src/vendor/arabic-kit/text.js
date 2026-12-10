// Copied without changes from arabic-kit (https://github.com/malik7mb7/arabic-kit), js/text.js, MIT.
// Arabic text helpers: clean, normalize, compare and convert digits.

const DIACRITICS = /[\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g;
const TATWEEL = /\u0640/g;
const PRESENTATION_FORMS = /[\uFB50-\uFDFF\uFE70-\uFEFF]+/g;
const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";

const DEFAULTS = {
  diacritics: true,
  tatweel: true,
  alef: true,
  yaa: true,
  taaMarbuta: false,
  hamza: false,
  persianLetters: true,
  presentationForms: true,
  digits: false,
  whitespace: true,
};

/** Remove harakat, tanween, shadda, sukun, the dagger alef and Quranic marks. */
export function removeDiacritics(text) {
  return String(text).replace(DIACRITICS, "");
}

/** Remove the tatweel (kashida) stretching character. */
export function removeTatweel(text) {
  return String(text).replace(TATWEEL, "");
}

/** Arabic-Indic (٠-٩) and Persian (۰-۹) digits to 0-9. Other characters stay as they are. */
export function toLatinDigits(text) {
  return String(text).replace(/[٠-٩۰-۹]/g, (d) => {
    const i = ARABIC_INDIC.indexOf(d);
    return String(i >= 0 ? i : PERSIAN.indexOf(d));
  });
}

/** 0-9 to Arabic-Indic digits (٠-٩). */
export function toArabicDigits(text) {
  return String(text).replace(/[0-9]/g, (d) => ARABIC_INDIC[d]);
}

/**
 * Make Arabic text uniform for searching and comparing (not for display).
 * Each option can be turned on or off; see DEFAULTS.
 */
export function normalize(text, options = {}) {
  const o = { ...DEFAULTS, ...options };
  let s = String(text);
  if (o.presentationForms) s = s.replace(PRESENTATION_FORMS, (m) => m.normalize("NFKC"));
  if (o.diacritics) s = removeDiacritics(s);
  if (o.tatweel) s = removeTatweel(s);
  if (o.alef) s = s.replace(/[أإآٱ]/g, "ا");
  if (o.persianLetters) s = s.replace(/ک/g, "ك").replace(/[یې]/g, "ي");
  if (o.yaa) s = s.replace(/ى/g, "ي");
  if (o.taaMarbuta) s = s.replace(/ة/g, "ه");
  if (o.hamza) s = s.replace(/ؤ/g, "و").replace(/ئ/g, "ي");
  if (o.digits === "latin") s = toLatinDigits(s);
  else if (o.digits === "arabic") s = toArabicDigits(toLatinDigits(s));
  if (o.whitespace) s = s.replace(/\s+/g, " ").trim();
  return s;
}

/** A key for search and matching: everything normalized, Latin digits, lower case. */
export function searchKey(text) {
  return normalize(text, { taaMarbuta: true, hamza: true, digits: "latin" }).toLowerCase();
}

let collator;
/** Compare two strings in Arabic alphabetical order, ignoring diacritics and letter forms. For Array.sort. */
export function compare(a, b) {
  collator ??= new Intl.Collator("ar", { sensitivity: "base", numeric: true });
  const primary = collator.compare(searchKey(a), searchKey(b));
  if (primary !== 0) return primary;
  const x = String(a);
  const y = String(b);
  return x < y ? -1 : x > y ? 1 : 0;
}
