#!/usr/bin/env node
// Write docs/TASKS.md from the built-in task set: every task, how it is scored, and why.
// Run: node scripts/tasks-doc.mjs   (add --check to fail when the file is out of date)

import { readFileSync, writeFileSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadTaskSet } from "../src/tasks.js";
import { expectedAnswer } from "../src/scorers.js";

const FILE = fileURLToPath(new URL("../docs/TASKS.md", import.meta.url));
const esc = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, "<br>");

/** The full text of docs/TASKS.md. */
export function tasksDoc(set = loadTaskSet()) {
  const out = [
    `# Tasks in ${set.name}`,
    "",
    `${set.tasks.length} short tasks. Every answer is scored by a fixed rule, never by another model. All task text was written for this project.`,
    "This file is generated from \`tasks/arabic-v1.json\` by \`npm run tasks:doc\`. Do not edit it by hand.",
    "",
    "## Scorer types",
    "",
    "| Type | Passes when |",
    "|---|---|",
    "| exact | The answer equals one of the allowed answers after normalization (letter forms, diacritics, digits, punctuation). With \`strict\`, only a leading answer label, quotes, markdown marks and a final full stop are ignored. An answer that also contains a word from \`reject\` fails. |",
    "| choice | The model picked the right option number. |",
    "| number | The model gave the right number (Arabic-Indic digits, thousands separators and \"45 ألف\" are understood). |",
    "| words | The number in words matches arabic-kit's \`numberToWords\`. Both مائة and مئة are accepted. |",
    "| amount | The money amount in words matches arabic-kit's \`amountToWords\`. |",
    "| contains | The answer has at least one word from each required group and stays within the word limit. A negated answer or a refusal fails. |",
    "",
  ];
  for (const [key, title] of Object.entries(set.categories)) {
    const tasks = set.tasks.filter((t) => t.category === key);
    out.push(`## ${title} (${tasks.length})`, "", "| Id | Prompt | Scorer | Expected | Why |", "|---|---|---|---|---|");
    for (const t of tasks) out.push(`| ${t.id} | <span dir="rtl">${esc(t.prompt)}</span> | ${t.scorer.type} | <span dir="auto">${esc(expectedAnswer(t.scorer))}</span> | ${esc(t.why)} |`);
    out.push("");
  }
  return out.join("\n");
}

const isMain = (() => {
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
})();
if (isMain) {
  const text = tasksDoc();
  if (process.argv.includes("--check")) {
    let current = "";
    try {
      current = readFileSync(FILE, "utf8");
    } catch {}
    if (current.replace(/\r\n/g, "\n") !== text) {
      console.error("docs/TASKS.md is out of date. Run: npm run tasks:doc");
      process.exit(1);
    }
  } else {
    writeFileSync(FILE, text);
    console.log("Wrote docs/TASKS.md");
  }
}
