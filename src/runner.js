// Run a task set against one or more models and collect scores and speed.

import os from "node:os";
import { readFileSync } from "node:fs";
import { chat } from "./clients.js";
import { score, expectedAnswer, stripReasoning } from "./scorers.js";

export const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

const WARMUP_PROMPT = "اكتب كلمة: مرحبا";

function median(values) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

const round = (x, digits = 1) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10 ** digits) / 10 ** digits);

/** Basic facts about this machine, so shared results can be compared. No names or addresses. */
export function machineInfo() {
  const cpus = os.cpus();
  return {
    os: `${os.type()} ${os.release()}`,
    arch: os.arch(),
    cpu: cpus[0]?.model?.trim() ?? "unknown",
    cores: cpus.length,
    ramGb: Math.round(os.totalmem() / 1024 ** 3),
    node: process.version,
  };
}

/** A message that is safe to share: no server address and no server reply. */
export function publicError(e) {
  return e.publicMessage ?? String(e.message).replace(/https?:\/\/\S+/g, "<server>");
}

/** A model name that is safe to share. Some servers name a model by its full file path. */
export function publicModelName(model) {
  return /^([a-z]:[\\/]|[\\/~]|\.\.?[\\/])/i.test(model) ? model.split(/[\\/]/).at(-1) : model;
}

/** True when the server address points at this machine. */
export function isLocalUrl(url) {
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host === "[::1]" || /^127\./.test(host);
  } catch {
    return false;
  }
}

/** Score one model on every task. */
export async function runModel({ provider, url, apiKey, model, taskSet, maxTokens = 512, timeoutMs = 120_000, warmup = true, onProgress = () => {}, signal }) {
  const base = { provider, url, apiKey, model, system: taskSet.system, maxTokens, timeoutMs, signal };
  let warmupMs = null;
  if (warmup) {
    // The first request loads the model into memory; it is timed apart so it does not distort the results.
    const w = await chat({ ...base, prompt: WARMUP_PROMPT, maxTokens: 8 });
    warmupMs = round(w.totalMs, 0);
  }
  const results = [];
  for (const [i, task] of taskSet.tasks.entries()) {
    let r;
    try {
      const reply = await chat({ ...base, prompt: task.prompt });
      r = {
        id: task.id,
        category: task.category,
        ok: score(task.scorer, reply.text),
        output: stripReasoning(reply.text),
        ttftMs: round(reply.ttftMs, 0),
        totalMs: round(reply.totalMs, 0),
        tokens: reply.tokens,
        tokensPerSecond: round(reply.tokensPerSecond),
        tokenSource: reply.tokenSource,
      };
    } catch (e) {
      if (signal?.aborted) throw e;
      r = { id: task.id, category: task.category, ok: false, error: publicError(e) };
    }
    results.push(r);
    onProgress({ model, done: i + 1, total: taskSet.tasks.length, task: r });
  }
  const row = summarizeModel({ provider, model: publicModelName(model), warmupMs, taskSet, results });
  // A model that never answered did not score 0: it failed.
  if (row.errors === row.total) return { ...row, score: null, error: results[0].error };
  return row;
}

/** Turn per-task results into the summary row for one model. */
export function summarizeModel({ provider, model, warmupMs = null, taskSet, results }) {
  const categories = {};
  for (const key of Object.keys(taskSet.categories)) {
    const rows = results.filter((r) => r.category === key);
    if (rows.length) categories[key] = { passed: rows.filter((r) => r.ok).length, total: rows.length, score: round((100 * rows.filter((r) => r.ok).length) / rows.length) };
  }
  const passed = results.filter((r) => r.ok).length;
  const timed = results.filter((r) => !r.error);
  const sources = new Set(timed.map((r) => r.tokenSource).filter(Boolean));
  return {
    model,
    provider,
    score: round((100 * passed) / results.length),
    passed,
    total: results.length,
    errors: results.filter((r) => r.error).length,
    categories,
    speed: {
      tokensPerSecond: round(median(timed.map((r) => r.tokensPerSecond))),
      ttftMs: round(median(timed.map((r) => r.ttftMs)), 0),
      warmupMs,
      tokenSource: sources.size === 1 ? [...sources][0] : sources.size ? "mixed" : null,
    },
    tasks: results,
  };
}

/** Run every model one after another and return the full result object (the JSON output). */
export async function runBench({ provider, url, apiKey, models, taskSet, maxTokens, timeoutMs, warmup, onProgress, onModelError = () => {}, onModelDone = () => {}, signal }) {
  if (!Array.isArray(models) || models.length === 0) throw new TypeError("No models to test");
  const started = new Date();
  const rows = [];
  const result = () => ({
    tool: "arabic-llm-bench",
    version: VERSION,
    date: started.toISOString(),
    taskSet: { name: taskSet.name, hash: taskSet.hash, tasks: taskSet.tasks.length },
    // The address itself is left out: results are meant to be shared.
    settings: { provider, localServer: isLocalUrl(url), maxTokens: maxTokens ?? 512, temperature: 0, seed: 42 },
    machine: machineInfo(),
    categories: taskSet.categories,
    models: rows,
    expected: Object.fromEntries(taskSet.tasks.map((t) => [t.id, expectedAnswer(t.scorer)])),
  });
  for (const model of models) {
    try {
      rows.push(await runModel({ provider, url, apiKey, model, taskSet, maxTokens, timeoutMs, warmup, onProgress, signal }));
    } catch (e) {
      if (signal?.aborted) throw e;
      onModelError({ model, error: e });
      rows.push({ model: publicModelName(model), provider, error: publicError(e), score: null, passed: 0, total: taskSet.tasks.length, errors: taskSet.tasks.length, categories: {}, speed: {}, tasks: [] });
    }
    onModelDone(result());
  }
  return result();
}
