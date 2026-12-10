// Load and check a task set.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { numberToWords, amountToWords } from "./vendor/arabic-kit/words.js";
import { validateScorer } from "./scorers.js";

export const DEFAULT_TASKS_FILE = fileURLToPath(new URL("../tasks/arabic-v1.json", import.meta.url));

// {{words:7318}} and {{amount:4500.750:JOD}} in a prompt are filled in by arabic-kit.
export function fillPrompt(prompt) {
  return prompt.replace(/\{\{\s*(words|amount):([^}]+?)\s*\}\}/g, (m, kind, args) => {
    const parts = args.split(":");
    if (kind === "words") return numberToWords(Number(parts[0]), parts[1] ? { gender: parts[1] } : {});
    if (parts.length !== 2) throw new TypeError(`Bad template: ${m}`);
    return amountToWords(parts[0], parts[1]);
  });
}

/** Check a parsed task set and return it with filled prompts. Throws on the first problem found. */
export function prepareTaskSet(data) {
  if (!data || !Array.isArray(data.tasks) || data.tasks.length === 0) throw new TypeError("A task set needs a non-empty tasks list");
  const categories = data.categories ?? {};
  const ids = new Set();
  const tasks = data.tasks.map((t, i) => {
    const where = `task ${t?.id ?? `#${i + 1}`}`;
    if (!t || typeof t.id !== "string" || !/^[a-z0-9-]+$/.test(t.id)) throw new TypeError(`${where}: id must use a-z, 0-9 and dashes`);
    if (ids.has(t.id)) throw new TypeError(`${where}: duplicate id`);
    ids.add(t.id);
    if (typeof t.prompt !== "string" || !t.prompt.trim()) throw new TypeError(`${where}: prompt is empty`);
    if (typeof t.category !== "string" || !(t.category in categories)) throw new TypeError(`${where}: unknown category ${t.category}`);
    if (typeof t.why !== "string" || !t.why.trim()) throw new TypeError(`${where}: why is empty`);
    try {
      validateScorer(t.scorer);
    } catch (e) {
      throw new TypeError(`${where}: ${e.message}`);
    }
    return { ...t, prompt: fillPrompt(t.prompt) };
  });
  const hash = createHash("sha256").update(JSON.stringify({ system: data.system, tasks })).digest("hex").slice(0, 12);
  return { name: data.name ?? "custom", description: data.description ?? "", system: data.system ?? "", categories, tasks, hash };
}

/** Read a task set from a JSON file (the built-in set by default). */
export function loadTaskSet(file = DEFAULT_TASKS_FILE) {
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    throw new Error(`Cannot read task file ${file}: ${e.message}`);
  }
  return prepareTaskSet(data);
}

/** Keep only some categories and task ids. Empty filters keep everything. */
export function filterTasks(set, { categories = [], ids = [] } = {}) {
  for (const c of categories) if (!(c in set.categories)) throw new RangeError(`Unknown category: ${c}. Known: ${Object.keys(set.categories).join(", ")}`);
  const known = new Set(set.tasks.map((t) => t.id));
  for (const id of ids) if (!known.has(id)) throw new RangeError(`Unknown task id: ${id}`);
  const tasks = set.tasks.filter((t) => (categories.length === 0 || categories.includes(t.category)) && (ids.length === 0 || ids.includes(t.id)));
  if (tasks.length === 0) throw new RangeError("No tasks left after filtering");
  return { ...set, tasks };
}
