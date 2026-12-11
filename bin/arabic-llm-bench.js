#!/usr/bin/env node
// arabic-llm-bench: how well do the models on this machine handle Arabic, and how fast are they?

import { mkdirSync, writeFileSync, renameSync, rmSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { PROVIDERS, DEFAULT_URLS, listModels, chatModels } from "../src/clients.js";
import { loadTaskSet, filterTasks, DEFAULT_TASKS_FILE } from "../src/tasks.js";
import { runBench, VERSION } from "../src/runner.js";
import { toMarkdown } from "../src/report.js";
import { expectedAnswer } from "../src/scorers.js";

export const HELP = `arabic-llm-bench ${VERSION}
Test how well local language models handle Arabic, and how fast they run.

Usage:
  arabic-llm-bench [options]

Options:
  --provider <name>    ollama (default) or openai (any OpenAI-compatible server)
  --url <url>          Server address. Default: ${DEFAULT_URLS.ollama} for ollama,
                       ${DEFAULT_URLS.openai} for openai
  --model <name>       Model to test. Repeat it or use commas for more than one.
                       Default: every model the server lists that can chat
  --api-key <key>      Bearer key, if the server needs one. Better: set ARABIC_LLM_BENCH_API_KEY,
                       because other users of the machine can see flags in the process list
  --category <names>   Only these categories, comma separated
  --task <ids>         Only these task ids, comma separated
  --tasks-file <path>  Use your own task set (JSON, same format as tasks/arabic-v1.json)
  --out <dir>          Folder for results.json and results.md. Default: results
  --max-tokens <n>     Longest answer per task. Default: 512
  --timeout <ms>       Give up when the server sends nothing for this long.
                       Default: 120000
  --no-warmup          Skip the first, untimed request that loads the model
  --list-models        Print the models the server offers, then stop
  --list-tasks         Print the tasks and their expected answers, then stop
  --json               Print the result JSON instead of the table
  --quiet              No progress lines
  -h, --help           Show this help
  -v, --version        Show the version
`;

const VALUE = { "--provider": "provider", "--url": "url", "--model": "model", "--api-key": "apiKey", "--category": "category", "--task": "task", "--tasks-file": "tasksFile", "--out": "out", "--max-tokens": "maxTokens", "--timeout": "timeout" };
const FLAG = { "--no-warmup": "noWarmup", "--list-models": "listModels", "--list-tasks": "listTasks", "--json": "json", "--quiet": "quiet", "--help": "help", "-h": "help", "--version": "version", "-v": "version" };
const list = (s) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

/**
 * Write a file through a temporary file and a rename, so a run that is killed while saving
 * leaves the previous complete file, never a half-written one.
 */
export function writeFileAtomic(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, text);
  try {
    renameSync(tmp, file);
  } catch {
    // Windows refuses the rename while another program holds the file open: write it directly.
    writeFileSync(file, text);
    rmSync(tmp, { force: true });
  }
}

/** Parse command-line arguments into options. Throws on unknown or incomplete options. */
export function parseArgs(argv) {
  const o = { provider: "ollama", models: [], out: "results", maxTokens: 512, timeout: 120_000 };
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    let value;
    const eq = a.indexOf("=");
    if (a.startsWith("--") && eq !== -1) [a, value] = [a.slice(0, eq), a.slice(eq + 1)];
    if (FLAG[a]) {
      if (value !== undefined) throw new Error(`${a} does not take a value`);
      o[FLAG[a]] = true;
    } else if (VALUE[a]) {
      if (value === undefined) {
        value = argv[++i];
        if (value === undefined || VALUE[value] || FLAG[value]) throw new Error(`Missing value for ${a}`);
      }
      if (a === "--model") {
        if (list(value).length === 0) throw new Error("--model needs a name");
        o.models.push(...list(value));
      }
      else o[VALUE[a]] = value;
    } else throw new Error(`Unknown option: ${a}. See --help`);
  }
  if (!PROVIDERS.includes(o.provider)) throw new Error(`--provider must be ${PROVIDERS.join(" or ")}`);
  for (const key of ["maxTokens", "timeout"]) {
    const n = Number(o[key]);
    if (!Number.isInteger(n) || n <= 0) throw new Error(`--${key === "maxTokens" ? "max-tokens" : "timeout"} must be a positive whole number`);
    o[key] = n;
  }
  o.url ??= DEFAULT_URLS[o.provider];
  if (!/^https?:\/\//i.test(o.url)) throw new Error("--url must start with http:// or https://");
  o.apiKey ??= process.env.ARABIC_LLM_BENCH_API_KEY || undefined;
  o.categories = list(o.category);
  o.ids = list(o.task);
  return o;
}

/** Run the command. Returns the exit code. `out` and `err` receive text. */
export async function main(argv, { out = (s) => process.stdout.write(s), err = (s) => process.stderr.write(s), signal } = {}) {
  let o;
  try {
    o = parseArgs(argv);
  } catch (e) {
    err(`Error: ${e.message}\n`);
    return 2;
  }
  if (o.help) return out(HELP), 0;
  if (o.version) return out(`${VERSION}\n`), 0;
  try {
    const taskSet = filterTasks(loadTaskSet(o.tasksFile ? resolve(o.tasksFile) : DEFAULT_TASKS_FILE), { categories: o.categories, ids: o.ids });
    if (o.listTasks) {
      for (const t of taskSet.tasks) out(`${t.id}\t${t.category}\t${t.scorer.type}\t${expectedAnswer(t.scorer)}\n`);
      out(`${taskSet.tasks.length} tasks\n`);
      return 0;
    }
    const server = { provider: o.provider, url: o.url, apiKey: o.apiKey, timeoutMs: o.timeout };
    if (o.listModels) {
      for (const m of await listModels(server)) out(`${m}\n`);
      return 0;
    }
    let models = o.models;
    if (models.length === 0) {
      const found = await chatModels(server);
      for (const s of found.skipped) err(`Skipped ${s.model}: it cannot chat (${s.reason}). Use --model to choose models.\n`);
      models = found.models;
      if (models.length === 0) throw new Error(found.skipped.length ? `The server at ${o.url} lists no model that can chat. Pull one first, or pass --model` : `The server at ${o.url} lists no models. Pull one first, or pass --model`);
    }
    const progress = o.quiet || o.json ? () => {} : ({ model, done, total, task }) => err(`${model}  ${String(done).padStart(2)}/${total}  ${task.id}  ${task.error ? "error" : task.ok ? "pass" : "fail"}\n`);
    const dir = resolve(o.out);
    const save = (r) => {
      mkdirSync(dir, { recursive: true });
      writeFileAtomic(join(dir, "results.json"), JSON.stringify(r, null, 2) + "\n");
      writeFileAtomic(join(dir, "results.md"), toMarkdown(r));
    };
    const result = await runBench({
      ...server,
      models,
      taskSet,
      maxTokens: o.maxTokens,
      warmup: !o.noWarmup,
      onProgress: progress,
      onModelDone: save, // keeps finished models if the run is stopped
      onModelError: ({ model, error }) => err(`${model}: ${error.message}\n`),
      signal,
    });
    const md = toMarkdown(result);
    if (o.json) out(JSON.stringify(result, null, 2) + "\n");
    else out(`\n${md}\nSaved ${join(o.out, "results.json")} and ${join(o.out, "results.md")}\n`);
    return result.models.some((m) => m.error || m.errors) ? 1 : 0;
  } catch (e) {
    if (signal?.aborted) {
      err(`Stopped. Results of the finished models, if any, are in ${o.out}\n`);
      return 130;
    }
    err(`Error: ${e.message}\n`);
    return 1;
  }
}

function isMain() {
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
}
if (isMain()) {
  const stop = new AbortController();
  process.once("SIGINT", () => stop.abort());
  process.exitCode = await main(process.argv.slice(2), { signal: stop.signal });
}
