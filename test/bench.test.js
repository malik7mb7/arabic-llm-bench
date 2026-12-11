import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startFakeServer } from "./fake-server.js";
import { loadTaskSet, filterTasks, prepareTaskSet, fillPrompt } from "../src/tasks.js";
import { expectedAnswer, score } from "../src/scorers.js";
import { chat, listModels } from "../src/clients.js";
import { createServer } from "node:http";
import { runBench, runModel, publicError, publicModelName, isLocalUrl } from "../src/runner.js";
import { toMarkdown } from "../src/report.js";
import { main, parseArgs, writeFileAtomic } from "../bin/arabic-llm-bench.js";
import { tasksDoc } from "../scripts/tasks-doc.mjs";

const set = loadTaskSet();

// A model that knows every answer: it answers each prompt with a text that should pass.
function perfectAnswer(task) {
  const s = task.scorer;
  if (s.type === "contains") return s.require.map((g) => g[0]).join(" ");
  if (s.type === "exact") return s.answers[0];
  return expectedAnswer(s);
}
const byPrompt = new Map(set.tasks.map((t) => [t.prompt, perfectAnswer(t)]));
const perfect = (prompt) => byPrompt.get(prompt) ?? "مرحبا";
const clueless = () => "لا أعرف";
// Right on half the tasks, wrapped in chatty text and a reasoning block.
const half = (prompt) => {
  const i = set.tasks.findIndex((t) => t.prompt === prompt);
  if (i === -1) return "مرحبا";
  return i % 2 === 0 ? `<think>let me think</think>\nالجواب: ${perfect(prompt)}` : "لا أعرف";
};

let server;
let noUsage;
before(async () => {
  server = await startFakeServer({ "perfect:1b": perfect, "clueless:1b": clueless, "half:1b": half });
  noUsage = await startFakeServer({ "perfect:1b": perfect }, { usage: false });
});
after(async () => {
  await server.close();
  await noUsage.close();
});

test("the built-in task set has 40-60 tasks in six categories", () => {
  assert.ok(set.tasks.length >= 40 && set.tasks.length <= 60, `${set.tasks.length} tasks`);
  assert.deepEqual(Object.keys(set.categories), ["msa", "levantine", "gulf", "summary", "amounts", "mixed"]);
  for (const key of Object.keys(set.categories)) assert.ok(set.tasks.some((t) => t.category === key), key);
  for (const t of set.tasks) assert.ok(t.why.length > 20, `${t.id} needs a reason`);
  assert.match(set.hash, /^[0-9a-f]{12}$/);
});

test("templates are filled by arabic-kit", () => {
  assert.equal(fillPrompt("«{{words:7318}}»"), "«سبعة آلاف وثلاثمائة وثمانية عشر»");
  assert.equal(fillPrompt("{{amount:2:JOD}}"), "ديناران");
  assert.ok(!set.tasks.some((t) => t.prompt.includes("{{")));
});

test("bad task sets are rejected with a clear message", () => {
  const base = { categories: { a: "A" }, tasks: [{ id: "a-1", category: "a", prompt: "س", why: "because it is a test", scorer: { type: "choice", answer: 1 } }] };
  assert.ok(prepareTaskSet(base));
  const bad = (patch, re) => assert.throws(() => prepareTaskSet({ ...base, tasks: [{ ...base.tasks[0], ...patch }] }), re);
  bad({ id: "A 1" }, /id must/);
  bad({ category: "zz" }, /unknown category/);
  bad({ why: "" }, /why is empty/);
  bad({ scorer: { type: "magic" } }, /Unknown scorer type/);
  bad({ scorer: { type: "amount", amount: "1", currency: "XYZ" } }, /Unknown currency/);
  assert.throws(() => prepareTaskSet({ ...base, tasks: [base.tasks[0], base.tasks[0]] }), /duplicate id/);
  assert.throws(() => filterTasks(set, { categories: ["nope"] }), /Unknown category/);
  assert.throws(() => filterTasks(set, { ids: ["nope"] }), /Unknown task id/);
  assert.equal(filterTasks(set, { categories: ["gulf"] }).tasks.length, set.tasks.filter((t) => t.category === "gulf").length);
});

test("listModels works for both providers", async () => {
  assert.deepEqual(await listModels({ provider: "ollama", url: server.url }), ["perfect:1b", "clueless:1b", "half:1b"]);
  assert.deepEqual(await listModels({ provider: "openai", url: server.url + "/v1" }), ["perfect:1b", "clueless:1b", "half:1b"]);
});

for (const provider of ["ollama", "openai"]) {
  const url = () => (provider === "ollama" ? server.url : server.url + "/v1");

  test(`${provider}: chat streams the answer and measures speed`, async () => {
    const r = await chat({ provider, url: url(), model: "perfect:1b", system: set.system, prompt: set.tasks[0].prompt });
    assert.equal(r.text, perfect(set.tasks[0].prompt));
    assert.ok(r.ttftMs >= 0 && r.totalMs >= r.ttftMs);
    assert.equal(r.tokenSource, "server");
    assert.ok(r.tokens >= 1);
    const sent = server.requests.at(-1).body;
    assert.equal(sent.stream, true);
    assert.equal(sent.messages[0].role, "system");
    if (provider === "ollama") assert.deepEqual(sent.options, { temperature: 0, seed: 42, num_predict: 512 });
    else assert.equal(sent.max_tokens, 512);
  });

  test(`${provider}: a perfect model scores 100% and a clueless one 0%`, async () => {
    const result = await runBench({ provider, url: url(), models: ["perfect:1b", "clueless:1b", "half:1b"], taskSet: set });
    const [p, c, h] = result.models;
    assert.equal(p.score, 100, JSON.stringify(p.tasks.filter((t) => !t.ok).map((t) => [t.id, t.output])));
    assert.equal(p.passed, set.tasks.length);
    assert.equal(c.score, 0);
    assert.equal(h.passed, Math.ceil(set.tasks.length / 2));
    assert.ok(p.speed.tokensPerSecond > 0);
    assert.ok(p.speed.ttftMs >= 0);
    assert.equal(p.speed.tokenSource, "server");
    assert.ok(p.speed.warmupMs >= 0);
    for (const key of Object.keys(set.categories)) assert.equal(p.categories[key].score, 100);
    assert.equal(result.taskSet.tasks, set.tasks.length);
    assert.equal(result.settings.provider, provider);
    assert.ok(!JSON.stringify(result).includes("hostname"));
    assert.ok(!JSON.stringify(result).includes("127.0.0.1"), "the server address must not be in shared results");
    assert.equal(result.settings.localServer, true);
  });
}

test("Ollama speed comes from the server's own timing", async () => {
  const r = await chat({ provider: "ollama", url: server.url, model: "perfect:1b", prompt: "اكتب كلمة: مرحبا" });
  assert.equal(r.tokensPerSecond, 50); // the fake server reports 20 ms per token
});

test("without token counts, speed is estimated from streamed pieces", async () => {
  for (const [provider, url] of [["ollama", noUsage.url], ["openai", noUsage.url + "/v1"]]) {
    const r = await chat({ provider, url, model: "perfect:1b", prompt: set.tasks.find((t) => t.id === "amt-04").prompt });
    assert.equal(r.tokenSource, "chunks");
    assert.ok(r.tokens > 1 && r.tokensPerSecond > 0);
  }
});

test("server errors are reported per model and do not stop the run", async () => {
  const errors = [];
  const result = await runBench({ provider: "ollama", url: server.url, models: ["missing:1b", "perfect:1b"], taskSet: filterTasks(set, { ids: ["msa-01"] }), onModelError: (e) => errors.push(e.model) });
  assert.equal(result.models[0].error, "the server answered 404 Not Found");
  assert.equal(result.models[1].score, 100);
  assert.deepEqual(errors, ["missing:1b"]);
  assert.match(toMarkdown(result), /\| missing:1b \| error:/);
});

test("an unreachable server gives a helpful error", async () => {
  await assert.rejects(listModels({ provider: "ollama", url: "http://127.0.0.1:9", timeoutMs: 2000 }), /Cannot reach .*Is the server running/);
});

test("the Markdown table has one row per model, best first", async () => {
  const result = await runBench({ provider: "ollama", url: server.url, models: ["clueless:1b", "perfect:1b"], taskSet: set, warmup: false });
  const md = toMarkdown(result);
  const rows = md.split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Model"));
  assert.equal(rows.length, 2);
  assert.ok(rows[0].startsWith("| perfect:1b | 100% |"));
  assert.match(md, /\| Model \| Score \| MSA grammar \| Levantine dialect \| Gulf dialect \| Summaries \|/);
  assert.equal(result.models[0].speed.warmupMs, null);
});

test("parseArgs reads options and rejects bad ones", () => {
  const o = parseArgs(["--provider", "openai", "--model", "a,b", "--model=c", "--category", "gulf", "--max-tokens", "64"]);
  assert.deepEqual(o.models, ["a", "b", "c"]);
  assert.equal(o.url, "http://127.0.0.1:8080/v1");
  assert.deepEqual(o.categories, ["gulf"]);
  assert.equal(o.maxTokens, 64);
  assert.throws(() => parseArgs(["--provider", "lmstudio"]), /--provider must be/);
  assert.throws(() => parseArgs(["--max-tokens", "0"]), /positive whole number/);
  assert.throws(() => parseArgs(["--model"]), /Missing value/);
  assert.throws(() => parseArgs(["--wat"]), /Unknown option/);
  assert.throws(() => parseArgs(["--url", "localhost:1"]), /must start with http/);
});

test("the CLI runs every listed model and writes JSON and Markdown", async () => {
  const dir = mkdtempSync(join(tmpdir(), "alb-"));
  try {
    let out = "";
    let err = "";
    const code = await main(["--url", server.url, "--out", dir, "--category", "amounts"], { out: (s) => (out += s), err: (s) => (err += s) });
    assert.equal(code, 0, err);
    assert.match(out, /\| perfect:1b \| 100% \|/);
    assert.match(err, /perfect:1b +1\/10 {2}amt-01 {2}pass/);
    const json = JSON.parse(readFileSync(join(dir, "results.json"), "utf8"));
    assert.equal(json.models.length, 3);
    assert.equal(readFileSync(join(dir, "results.md"), "utf8"), toMarkdown(json));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("without --model, embedding-only Ollama models are skipped with a note", async () => {
  const embed = await startFakeServer({ "perfect:1b": perfect, "nomic-embed-text:latest": () => "" }, { delayMs: 0, capabilities: { "nomic-embed-text:latest": ["embedding"] } });
  const dir = mkdtempSync(join(tmpdir(), "alb-"));
  try {
    let err = "";
    const code = await main(["--url", embed.url, "--out", dir, "--task", "amt-06", "--quiet"], { out: () => {}, err: (s) => (err += s) });
    assert.equal(code, 0, err);
    assert.match(err, /Skipped nomic-embed-text:latest: it cannot chat \(embedding model\)\. Use --model to choose models\./);
    const json = JSON.parse(readFileSync(join(dir, "results.json"), "utf8"));
    assert.deepEqual(json.models.map((m) => m.model), ["perfect:1b"]);
    let only = "";
    const onlyEmbed = await startFakeServer({ "bge-m3:latest": () => "" }, { capabilities: { "bge-m3:latest": ["embedding"] } });
    assert.equal(await main(["--url", onlyEmbed.url, "--out", dir], { out: () => {}, err: (s) => (only += s) }), 1);
    assert.match(only, /lists no model that can chat/);
    await onlyEmbed.close();
  } finally {
    await embed.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the CLI lists tasks and models, and fails cleanly", async () => {
  let out = "";
  const sink = { out: (s) => (out += s), err: () => {} };
  assert.equal(await main(["--list-tasks", "--task", "amt-06"], sink), 0);
  assert.equal(out, "amt-06\tamounts\tamount\tديناران\n1 tasks\n");
  out = "";
  assert.equal(await main(["--list-models", "--provider", "openai", "--url", server.url + "/v1"], sink), 0);
  assert.equal(out, "perfect:1b\nclueless:1b\nhalf:1b\n");
  assert.equal(await main(["--nope"], sink), 2);
  assert.equal(await main(["--url", "http://127.0.0.1:9", "--timeout", "2000"], sink), 1);
});

test("the API key is sent as a bearer token", async () => {
  await listModels({ provider: "openai", url: server.url + "/v1", apiKey: "test-key" });
  assert.equal(server.requests.at(-1).auth, "Bearer test-key");
});

test("docs/TASKS.md is up to date", () => {
  const file = readFileSync(new URL("../docs/TASKS.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.equal(file, tasksDoc(set), "Run: npm run tasks:doc");
});

test("shared results carry no address, server reply or file path", async () => {
  assert.equal(publicModelName("C:\\Users\\someone\\models\\qwen.gguf"), "qwen.gguf");
  assert.equal(publicModelName("/home/someone/models/qwen.gguf"), "qwen.gguf");
  assert.equal(publicModelName("hf.co/org/model:q4"), "hf.co/org/model:q4");
  assert.equal(publicError(new Error("bad at http://192.168.1.9:8080/v1 now")), "bad at <server> now");
  assert.equal(isLocalUrl("http://192.168.1.9:8080"), false);
  const result = await runBench({ provider: "ollama", url: server.url, models: ["missing:1b"], taskSet: filterTasks(set, { ids: ["msa-01"] }), warmup: false });
  const json = JSON.stringify(result);
  assert.ok(!json.includes("127.0.0.1") && !json.includes("missing:1b\" not found"), json);
});

test("a model whose every task fails is an error, not a 0% score", async () => {
  const dir = mkdtempSync(join(tmpdir(), "alb-"));
  try {
    const code = await main(["--url", server.url, "--model", "missing:1b", "--task", "msa-01", "--no-warmup", "--out", dir, "--quiet"], { out: () => {}, err: () => {} });
    assert.equal(code, 1);
    const row = JSON.parse(readFileSync(join(dir, "results.json"), "utf8")).models[0];
    assert.equal(row.score, null);
    assert.ok(row.error);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a stopped run keeps the models that finished", async () => {
  const dir = mkdtempSync(join(tmpdir(), "alb-"));
  const stop = new AbortController();
  try {
    let err = "";
    const code = await main(["--url", server.url, "--model", "perfect:1b,clueless:1b", "--task", "msa-01,msa-02", "--out", dir], {
      out: () => {},
      err: (s) => {
        err += s;
        if (s.startsWith("clueless:1b")) stop.abort();
      },
      signal: stop.signal,
    });
    assert.equal(code, 130);
    assert.match(err, /Stopped/);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, "results.json"), "utf8")).models.map((m) => m.model), ["perfect:1b"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A raw HTTP server for stream shapes the fake server does not produce.
async function rawServer(handler) {
  const s = createServer(handler);
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${s.address().port}`, close: () => (s.closeAllConnections(), new Promise((r) => s.close(r))) };
}

test("SSE with CR line ends and JSON split over data lines is read", async () => {
  const s = await rawServer((req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.write('data: {"choices":[{"delta":\rdata: {"content":"مرحبا"}}]}\r\r');
    res.end("data: [DONE]\r\r");
  });
  try {
    assert.equal((await chat({ provider: "openai", url: s.url, model: "m", prompt: "x" })).text, "مرحبا");
  } finally {
    await s.close();
  }
});

test("the timeout counts silence, not the whole answer", async () => {
  const slow = await rawServer((req, res) => {
    res.writeHead(200);
    let n = 0;
    const timer = setInterval(() => {
      res.write(JSON.stringify({ message: { content: "a" }, done: false }) + "\n");
      if (++n === 6) {
        clearInterval(timer);
        res.end(JSON.stringify({ done: true }) + "\n");
      }
    }, 60);
  });
  const silent = await rawServer((req, res) => {
    res.writeHead(200);
    res.write(JSON.stringify({ message: { content: "a" }, done: false }) + "\n");
  });
  try {
    assert.equal((await chat({ provider: "ollama", url: slow.url, model: "m", prompt: "x", timeoutMs: 250 })).text, "aaaaaa");
    await assert.rejects(chat({ provider: "ollama", url: silent.url, model: "m", prompt: "x", timeoutMs: 150 }), /No answer from .* within 150 ms/);
  } finally {
    await slow.close();
    await silent.close();
  }
});

test("built-in tasks: hedged lists fail and the article form of أمس passes", () => {
  const task = (id) => set.tasks.find((t) => t.id === id).scorer;
  assert.equal(score(task("mix-05"), "iPhone ثم Galaxy Tab"), false);
  assert.equal(score(task("mix-05"), "Galaxy Tab"), true);
  assert.equal(score(task("msa-03"), "مهندسين / مهندسان"), false);
  assert.equal(score(task("msa-04"), "طالبتان، طالبتين"), false);
  assert.equal(score(task("msa-09"), "يكتب، نكتب"), false);
  assert.equal(score(task("msa-09"), "نحن نكتب"), true);
  assert.equal(score(task("lev-02"), "الأمس"), true);
  assert.equal(score(task("sum-01"), "عذراً، لا أستطيع تلخيص خبر المكتبة الجديدة."), false);
  assert.equal(score(task("sum-02"), "لا يمكنني تلخيص نشرة الأمطار وانخفاض الحرارة."), false);
});

test("a stream that stops before the server says it is done is an error, not an answer", async () => {
  const cut = await rawServer((req, res) => {
    if (req.url === "/api/chat") {
      res.writeHead(200);
      res.end(JSON.stringify({ message: { content: "ORD-5" }, done: false }) + "\n");
    } else {
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: "Galaxy" } }] })}\n\n`);
    }
  });
  // Some servers end with finish_reason and no [DONE]: that answer is complete.
  const finishOnly = await rawServer((req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: "تم" }, finish_reason: "stop" }] })}\n\n`);
  });
  try {
    await assert.rejects(chat({ provider: "ollama", url: cut.url, model: "m", prompt: "x" }), (e) => /closed the stream/.test(e.message) && e.publicMessage === "the answer stream ended early");
    await assert.rejects(chat({ provider: "openai", url: cut.url, model: "m", prompt: "x" }), /closed the stream/);
    assert.equal((await chat({ provider: "openai", url: finishOnly.url, model: "m", prompt: "x" })).text, "تم");
    const row = await runModel({ provider: "ollama", url: cut.url, model: "m", taskSet: filterTasks(set, { ids: ["mix-01", "msa-01"] }), warmup: false });
    assert.deepEqual(row.tasks.map((t) => t.error), ["the answer stream ended early", "the answer stream ended early"]);
    assert.equal(row.score, null);
  } finally {
    await cut.close();
    await finishOnly.close();
  }
});

test("503 while the model loads, and 429, are retried until the timeout", async () => {
  let calls = 0;
  const loading = await rawServer((req, res) => {
    req.resume();
    req.on("end", () => {
      calls++;
      if (calls === 1) {
        res.writeHead(503, { "content-type": "application/json" });
        return res.end(JSON.stringify({ error: { code: 503, message: "Loading model" } }));
      }
      if (calls === 2) {
        res.writeHead(429, { "retry-after": "0" });
        return res.end();
      }
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: "جاهز" }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`);
    });
  });
  const down = await rawServer((req, res) => {
    req.resume();
    req.on("end", () => {
      res.writeHead(503);
      res.end();
    });
  });
  const missing = await rawServer((req, res) => {
    req.resume();
    req.on("end", () => {
      calls++;
      res.writeHead(404);
      res.end();
    });
  });
  try {
    assert.equal((await chat({ provider: "openai", url: loading.url, model: "m", prompt: "x" })).text, "جاهز");
    assert.equal(calls, 3);
    const t0 = performance.now();
    await assert.rejects(chat({ provider: "openai", url: down.url, model: "m", prompt: "x", timeoutMs: 1200 }), (e) => e.publicMessage === "the server answered 503 Service Unavailable");
    assert.ok(performance.now() - t0 < 1200, "gives up before the timeout passes");
    calls = 0;
    await assert.rejects(chat({ provider: "ollama", url: missing.url, model: "m", prompt: "x" }), /404/);
    assert.equal(calls, 1, "other errors are not retried");
  } finally {
    await loading.close();
    await down.close();
    await missing.close();
  }
});

test("result files are replaced whole, with no temporary file left behind", () => {
  const dir = mkdtempSync(join(tmpdir(), "alb-"));
  try {
    const file = join(dir, "results.json");
    writeFileSync(file, "old");
    writeFileAtomic(file, '{"new":true}\n');
    assert.equal(readFileSync(file, "utf8"), '{"new":true}\n');
    assert.deepEqual(readdirSync(dir), ["results.json"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
