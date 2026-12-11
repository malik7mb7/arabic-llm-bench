// Deterministic scorers: each one turns a model's answer into true or false.
// The same answer always gets the same score. No model is used to judge.

import { normalize, toLatinDigits } from "./vendor/arabic-kit/text.js";
import { numberToWords, amountToWords } from "./vendor/arabic-kit/words.js";

export const SCORER_TYPES = Object.freeze(["exact", "choice", "number", "words", "amount", "contains"]);

const LABELS = ["الجواب", "الاجابه", "الاجابه الصحيحه", "الجواب الصحيح", "الخيار", "الناتج", "answer"];
// Labels that name the final answer. They win over a plain "الخيار 1", which may only mention an option.
const ANSWER_LABELS = ["الجواب", "الاجابه", "الاجابه الصحيحه", "الجواب الصحيح", "الخيار الصحيح", "الخيار المناسب", "answer"];
// Invisible direction marks that models often add around right-to-left text.
const BIDI = /[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g;
// A short answer that hedges or denies is not accepted. A slash between two forms is a hedge too.
const HEDGE = /(^| )(او|ام|ليس|ليست|لا|لم|لن|غير)( |$)|\//;
// A summary that denies the facts, or refuses the task, does not pass even when it names them.
const NEGATION = /(^| )[وف]?(لم|لن|لا|ليس|ليست)( |$)|(^| )(عذرا|اسف|اعتذر)( |$)/;
const PUNCTUATION = /[,،؛;:!؟?"'«»()[\]{}*_`“”‘’<>#|~]/g;

/** Remove hidden reasoning blocks that some models print before the answer. */
export function stripReasoning(text) {
  let s = String(text ?? "").replace(BIDI, "");
  s = s.replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi, "");
  // An unclosed block means the model ran out of tokens while thinking: there is no answer.
  s = s.replace(/<(think|thinking|reasoning)>[\s\S]*$/i, "");
  return s.trim();
}

/**
 * Normalize an answer for comparison: Arabic letter forms, diacritics, digits,
 * punctuation, case and the spacing of the conjunction waw.
 */
export function normalizeAnswer(text, { compact = false } = {}) {
  let s = normalize(String(text).replace(BIDI, ""), { taaMarbuta: true, hamza: true, digits: "latin" }).toLowerCase();
  s = s.replace(PUNCTUATION, " ");
  s = s.replace(/\.(?=\s|$)/g, " "); // full stops, but not the dots inside e-mails or decimals
  s = s.replace(/(^|\s)و\s+/g, "$1و"); // "و خمسون" -> "وخمسون"
  s = s.replace(/\s+/g, " ").trim();
  if (compact) s = s.replace(/[\s\-–—ـ]/g, "");
  return s;
}

// Remove a leading "الجواب:" style label from an already normalized line.
function stripLabel(line) {
  for (const label of LABELS) {
    if (line.startsWith(label + " ")) return line.slice(label.length + 1).replace(/^(هو|هي)\s+/, "");
  }
  return line;
}

/** The parts of an answer worth comparing: the whole text, its first line and its last line, each with and without a label. */
export function candidates(text, { compact = false } = {}) {
  const raw = stripReasoning(text);
  const lines = raw.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•>]+|\d+[.)])\s+/, "")).filter((l) => normalizeAnswer(l));
  const out = new Set();
  const add = (s) => {
    const n = normalizeAnswer(s);
    for (const v of [n, stripLabel(n)]) if (v) out.add(compact ? v.replace(/[\s\-–—ـ]/g, "") : v);
  };
  add(raw);
  if (lines.length) {
    add(lines[0]);
    add(lines.at(-1));
  }
  return [...out].filter(Boolean);
}

// Light cleaning for strict tasks: only a leading label, quotes, markdown and a final full stop are removed.
function strictClean(s) {
  return String(s)
    .trim()
    .replace(/^(?:الجواب|الإجابة|الاجابة|answer)\s*[:：]\s*/i, "")
    .replace(/^[\s"'«»“”`*_]+|[\s"'«»“”`*_.،]+$/g, "")
    .trim();
}

function words(s) {
  return s ? s.split(" ").length : 0;
}

// True when `needle` appears in `hay` as whole words.
function hasPhrase(hay, needle) {
  return ` ${hay} `.includes(` ${needle} `);
}

function scoreExact(scorer, output) {
  // An answer that also offers a known wrong form ("طالبتان، طالبتين") is a hedge, wherever the wrong form is.
  if (scorer.reject?.length) {
    const text = normalizeAnswer(stripReasoning(output));
    if (scorer.reject.some((w) => hasPhrase(text, normalizeAnswer(w)))) return false;
  }
  if (scorer.strict) {
    const raw = stripReasoning(output);
    const options = [raw, ...raw.split(/\r?\n/)].map(strictClean);
    return scorer.answers.some((a) => options.includes(strictClean(a)));
  }
  const opts = { compact: scorer.compact === true };
  const answers = scorer.answers.map((a) => normalizeAnswer(a, opts));
  for (const c of candidates(output, opts)) {
    for (const a of answers) {
      if (c === a) return true;
      // A short answer around the expected words is accepted: "الجمع هو كتب".
      if (!opts.compact && words(c) <= words(a) + 3 && hasPhrase(c, a) && !HEDGE.test(c)) return true;
    }
  }
  return false;
}

/** Find the option number a model chose. Returns a number, or null when the answer is missing or unclear. */
export function pickChoice(output) {
  const raw = stripReasoning(output).replace(/(\d)\s*[).]/g, "$1 ");
  const text = normalizeAnswer(raw);
  if (!text) return null;
  // A labelled answer wins, so a model that repeats the options first is still read correctly.
  // The last answer label counts; a plain "الخيار 1" counts only when no answer label is there.
  const lastLabelled = (labels) => {
    let found = null;
    for (const label of labels) {
      for (const m of text.matchAll(new RegExp(`${label} (?:(?:هو|هي|رقم) )?(\\d{1,2})(?!\\d)`, "g"))) {
        if (found === null || m.index >= found.index) found = { index: m.index, value: Number(m[1]) };
      }
    }
    return found;
  };
  const labelled = lastLabelled(ANSWER_LABELS) ?? lastLabelled(LABELS);
  if (labelled) return labelled.value;
  if (/^\d{1,2} (او|ام|و) \d{1,2}(?!\d)/.test(text)) return null;
  const lines = raw.split(/\r?\n/).map((l) => normalizeAnswer(l)).filter(Boolean);
  const leading = lines.map((l) => /^(\d{1,2})(?!\d)/.exec(l)?.[1]).filter(Boolean);
  if (new Set(leading).size > 1) {
    // A list of options: only a bare number on the last line is an answer.
    const last = /^(\d{1,2})$/.exec(lines.at(-1));
    return last ? Number(last[1]) : null;
  }
  const first = /^(\d{1,2})(?!\d)/.exec(text);
  if (first) return Number(first[1]);
  const all = new Set([...text.matchAll(/(?<![\d.])(\d{1,2})(?![\d.])/g)].map((m) => Number(m[1])));
  return all.size === 1 ? [...all][0] : null;
}

const SCALE_WORDS = [
  [/^(?:الف|الاف|آلاف|ألف|ألاف)(?!\S)/, 1e3],
  [/^(?:مليون|ملايين)(?!\S)/, 1e6],
  [/^(?:مليار|مليارات)(?!\S)/, 1e9],
];

/** All numbers in a text, in order. Handles Arabic-Indic digits, thousands separators and "45 ألف". */
export function extractNumbers(output) {
  const text = toLatinDigits(stripReasoning(output)).replace(/٫/g, ".").replace(/٬/g, ",");
  const out = [];
  const re = /(?<![\w.])(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?/g;
  let m;
  while ((m = re.exec(text))) {
    let value = Number(m[1].replace(/,/g, "") + (m[2] ? "." + m[2] : ""));
    if (/(^|[^\w])[-−]$/.test(text.slice(Math.max(0, m.index - 2), m.index))) value = -value;
    const after = text.slice(re.lastIndex).replace(/^\s+/, "");
    for (const [scaleRe, factor] of SCALE_WORDS) {
      if (scaleRe.test(normalize(after.slice(0, 12)))) {
        value *= factor;
        break;
      }
    }
    out.push({ value, index: m.index });
  }
  return out;
}

/** The number a model gave as its answer, or null when it is missing or unclear. */
export function pickNumber(output) {
  const nums = extractNumbers(output);
  if (nums.length === 0) return null;
  const text = toLatinDigits(stripReasoning(output));
  // Only a number (with an optional unit after it): "135", "45 ألف", "5 كيلو".
  if (/^\s*\d/.test(text) && new Set(nums.map((n) => n.value)).size === 1) return nums[0].value;
  // Join thousands first: normalizeAnswer would turn "45,000" into two numbers.
  const labelled = normalizeAnswer(text.replace(/(\d)[,٬](?=\d{3}(?!\d))/g, "$1"));
  for (const label of LABELS) {
    const i = labelled.indexOf(label + " ");
    if (i !== -1) {
      const after = extractNumbers(labelled.slice(i));
      if (after.length) return after[0].value;
    }
  }
  // Worked arithmetic: "3 + 2 = 5" -> the number after the last "=".
  const eq = text.lastIndexOf("=");
  if (eq !== -1) {
    const after = extractNumbers(text.slice(eq + 1));
    if (after.length) return after[0].value;
  }
  const distinct = new Set(nums.map((n) => n.value));
  return distinct.size === 1 ? nums[0].value : null;
}

// Spellings that are all correct for the same number: مائة / مئة, ثلاثمائة / ثلاث مائة, ثمانمائة / ثماني مائة.
function canonicalWords(text) {
  let s = normalizeAnswer(text);
  s = s.replace(/(^| )فقط /g, "$1").replace(/ لا غير$/, "");
  s = s.replace(/ميه|مايه/g, "مايه");
  s = s.replace(/(ثلاث|اربع|خمس|ست|سبع|ثمان|ثماني|تسع) مايه/g, "$1مايه");
  s = s.replace(/ثمانيمايه/g, "ثمانمايه");
  return s.replace(/\s+/g, " ").trim();
}

function expectedWords(scorer) {
  if (scorer.type === "words") {
    const o = { gender: scorer.gender ?? "m" };
    return [numberToWords(scorer.number, { ...o, hundred: "مائة" }), numberToWords(scorer.number, { ...o, hundred: "مئة" })];
  }
  return [amountToWords(scorer.amount, scorer.currency, { hundred: "مائة" }), amountToWords(scorer.amount, scorer.currency, { hundred: "مئة" })];
}

function scoreWords(scorer, output) {
  const expected = new Set(expectedWords(scorer).map(canonicalWords));
  return candidates(output).some((c) => expected.has(canonicalWords(c)));
}

function scoreContains(scorer, output) {
  const text = normalizeAnswer(stripReasoning(output));
  if (!text || NEGATION.test(text)) return false;
  if (scorer.maxWords && words(text) > scorer.maxWords) return false;
  return scorer.require.every((group) => group.some((w) => text.includes(normalizeAnswer(w))));
}

/** Check one scorer definition. Throws a TypeError that names the problem. */
export function validateScorer(scorer) {
  if (!scorer || !SCORER_TYPES.includes(scorer.type)) throw new TypeError(`Unknown scorer type: ${scorer?.type}`);
  const t = scorer.type;
  if (t === "exact" && (!Array.isArray(scorer.answers) || scorer.answers.length === 0)) throw new TypeError("exact needs answers");
  if (scorer.reject !== undefined) {
    if (t !== "exact") throw new TypeError("reject works only with exact");
    if (!Array.isArray(scorer.reject) || !scorer.reject.every((w) => typeof w === "string" && normalizeAnswer(w))) throw new TypeError("reject needs a list of words");
    const answers = scorer.answers.map((a) => normalizeAnswer(a));
    for (const w of scorer.reject) if (answers.some((a) => hasPhrase(a, normalizeAnswer(w)))) throw new TypeError(`reject word is part of an answer: ${w}`);
  }
  if (t === "choice" && !Number.isInteger(scorer.answer)) throw new TypeError("choice needs a whole-number answer");
  if (t === "number" && typeof scorer.answer !== "number") throw new TypeError("number needs a numeric answer");
  if (t === "words" && !Number.isInteger(scorer.number)) throw new TypeError("words needs a whole number");
  if (t === "amount" && (scorer.amount === undefined || !scorer.currency)) throw new TypeError("amount needs amount and currency");
  if (t === "contains" && (!Array.isArray(scorer.require) || !scorer.require.every((g) => Array.isArray(g) && g.length))) {
    throw new TypeError("contains needs require: a list of word lists");
  }
  if (t === "words" || t === "amount") expectedWords(scorer); // throws if arabic-kit rejects the input
  return true;
}

/** The expected answer, in words, for display. */
export function expectedAnswer(scorer) {
  switch (scorer.type) {
    case "exact":
      return scorer.answers.join(" | ") + (scorer.reject?.length ? ` (fails with: ${scorer.reject.join(", ")})` : "");
    case "choice":
    case "number":
      return String(scorer.answer);
    case "words":
    case "amount":
      return expectedWords(scorer)[0];
    case "contains":
      return scorer.require.map((g) => g.join("/")).join(" + ") + (scorer.maxWords ? ` (max ${scorer.maxWords} words)` : "");
    default:
      return "";
  }
}

/** Score one model answer against a scorer. Returns true or false. */
export function score(scorer, output) {
  switch (scorer.type) {
    case "exact":
      return scoreExact(scorer, output);
    case "choice":
      return pickChoice(output) === scorer.answer;
    case "number": {
      const n = pickNumber(output);
      return n !== null && Math.abs(n - scorer.answer) < 1e-9;
    }
    case "words":
    case "amount":
      return scoreWords(scorer, output);
    case "contains":
      return scoreContains(scorer, output);
    default:
      throw new TypeError(`Unknown scorer type: ${scorer.type}`);
  }
}
