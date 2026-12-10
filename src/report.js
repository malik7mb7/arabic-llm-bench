// Turn a result object into a Markdown table.

const safe = (s) => String(s).replace(/\r?\n/g, " ").replace(/\|/g, "/");
const cell = (x, suffix = "") => (x === null || x === undefined ? "—" : `${x}${suffix}`);

/** One Markdown table: score per category and speed for each model, best score first. */
export function toMarkdown(result) {
  const keys = Object.keys(result.categories);
  const head = ["Model", "Score", ...keys.map((k) => result.categories[k]), "tok/s", "TTFT"];
  const lines = [`| ${head.join(" | ")} |`, `|${head.map((_, i) => (i === 0 ? "---" : "---:")).join("|")}|`];
  const rows = [...result.models].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  for (const m of rows) {
    if (m.error) {
      lines.push(`| ${safe(m.model)} | error: ${safe(m.error)} |${" — |".repeat(keys.length + 2)}`);
      continue;
    }
    const cats = keys.map((k) => (m.categories[k] ? `${m.categories[k].passed}/${m.categories[k].total}` : "—"));
    lines.push(`| ${safe(m.model)} | ${cell(m.score, "%")}${m.errors ? ` (${m.errors} errors)` : ""} | ${cats.join(" | ")} | ${cell(m.speed.tokensPerSecond)} | ${cell(m.speed.ttftMs, " ms")} |`);
  }
  const t = result.taskSet;
  lines.push("", `Task set ${t.name} (${t.tasks} tasks, ${t.hash}) · ${result.machine.cpu}, ${result.machine.ramGb} GB RAM · ${result.date.slice(0, 10)}`);
  return lines.join("\n") + "\n";
}
