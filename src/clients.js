// Talk to local model servers: Ollama's own API, or any OpenAI-compatible server.
// Every request streams, so the time to the first token can be measured.

import { setTimeout as sleep } from "node:timers/promises";

export const PROVIDERS = Object.freeze(["ollama", "openai"]);
export const DEFAULT_URLS = Object.freeze({ ollama: "http://127.0.0.1:11434", openai: "http://127.0.0.1:8080/v1" });

const now = () => performance.now();

function joinUrl(base, path) {
  return base.replace(/\/+$/, "") + path;
}

// An error with a second message that is safe to publish: no address and no server reply.
function fail(message, publicMessage) {
  return Object.assign(new Error(message), { publicMessage });
}

// Abort when nothing arrives for `ms`; call touch() whenever data arrives.
function idleTimer(ms, signal) {
  const controller = new AbortController();
  let timer;
  const touch = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(new DOMException("idle", "TimeoutError")), ms);
  };
  touch();
  return { signal: signal ? AbortSignal.any([controller.signal, signal]) : controller.signal, touch, stop: () => clearTimeout(timer) };
}

function timedOut(url, ms) {
  return fail(`No answer from ${url} within ${ms} ms`, `no answer within ${ms} ms`);
}

// "Busy" and "still loading the model" (llama.cpp answers 503 while it loads) are worth another try.
const RETRY_STATUS = new Set([429, 503]);
const RETRY_FIRST_MS = 500;
const RETRY_MAX_MS = 8_000;

// Seconds from a Retry-After header, as milliseconds. A date or a bad value gives null.
function retryAfterMs(res) {
  const value = res.headers.get("retry-after")?.trim();
  if (!value || !/^\d+$/.test(value)) return null;
  return Math.min(Number(value) * 1000, 30_000);
}

// Send a request; on 429 or 503, wait and try again until the timeout would pass.
async function request(url, options = {}) {
  const started = now();
  for (let attempt = 1; ; attempt++) {
    try {
      return await requestOnce(url, options);
    } catch (e) {
      if (!RETRY_STATUS.has(e.status)) throw e;
      const wait = e.retryAfterMs ?? Math.min(RETRY_FIRST_MS * 2 ** (attempt - 1), RETRY_MAX_MS);
      if (now() - started + wait > options.timeoutMs) throw e;
      options.idle?.touch(); // waiting is not silence from a stalled stream
      await sleep(wait, undefined, { signal: options.idle?.signal ?? options.signal });
    }
  }
}

async function requestOnce(url, { method = "GET", body, apiKey, timeoutMs, signal, idle } = {}) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (apiKey) headers.authorization = `Bearer ${apiKey}`;
  const signals = [idle ? idle.signal : AbortSignal.timeout(timeoutMs)];
  if (signal && !idle) signals.push(signal);
  let res;
  try {
    res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.any(signals) });
  } catch (e) {
    if (e.name === "TimeoutError") throw timedOut(url, timeoutMs);
    if (signal?.aborted) throw e;
    const code = e.cause?.code ?? "request failed";
    throw fail(`Cannot reach ${url}: ${e.cause?.code ?? e.message}. Is the server running?`, `cannot reach the server (${code})`);
  }
  if (!res.ok) {
    const text = (await res.text().catch(() => "")).slice(0, 300);
    const e = fail(`${url} answered ${res.status} ${res.statusText}${text ? `: ${text}` : ""}`, `the server answered ${res.status} ${res.statusText}`);
    throw Object.assign(e, { status: res.status, retryAfterMs: retryAfterMs(res) });
  }
  return res;
}

// Yield the lines of a streamed response body as they arrive (LF, CRLF or CR).
async function* lines(body, touch) {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of body) {
    touch();
    buffer += decoder.decode(chunk, { stream: true });
    const parts = buffer.split(/\r\n|\r|\n/);
    buffer = parts.pop();
    for (const line of parts) if (line.trim()) yield line;
  }
  buffer += decoder.decode();
  if (buffer.trim()) yield buffer.trim();
}

// Run one streaming request with an idle timeout. `read` consumes the response.
async function stream(endpoint, { body, apiKey, timeoutMs, signal }, read) {
  const idle = idleTimer(timeoutMs, signal);
  try {
    const start = now();
    const res = await request(endpoint, { method: "POST", body, apiKey, timeoutMs, signal, idle });
    return await read(lines(res.body, idle.touch), start);
  } catch (e) {
    if (e.name === "TimeoutError" && !signal?.aborted) throw timedOut(endpoint, timeoutMs);
    throw e;
  } finally {
    idle.stop();
  }
}

// A stream that stops before the server says it is done holds a cut-off answer, which must not be scored.
function endedEarly(url) {
  return fail(`${url} closed the stream before the answer was complete`, "the answer stream ended early");
}

function parseJson(line, url) {
  try {
    return JSON.parse(line);
  } catch {
    throw fail(`${url} sent a line that is not JSON: ${line.slice(0, 120)}`, "the server sent a reply that is not JSON");
  }
}

/** List the model names a server offers. */
export async function listModels({ provider, url, apiKey, timeoutMs = 10_000 }) {
  if (provider === "ollama") {
    const res = await request(joinUrl(url, "/api/tags"), { apiKey, timeoutMs });
    const data = await res.json();
    return (data.models ?? []).map((m) => m.name ?? m.model).filter(Boolean);
  }
  const res = await request(joinUrl(url, "/models"), { apiKey, timeoutMs });
  const data = await res.json();
  return (data.data ?? []).map((m) => m.id).filter(Boolean);
}

/**
 * The models a server offers that can chat. Ollama also lists embedding-only models (such as
 * nomic-embed-text or bge-m3); /api/show names their capabilities, and a model without "completion"
 * is left out. When /api/show fails or names no capabilities (older Ollama), the model is kept.
 * Returns { models, skipped: [{ model, reason }] }.
 */
export async function chatModels(server) {
  const all = await listModels(server);
  if (server.provider !== "ollama") return { models: all, skipped: [] };
  const models = [];
  const skipped = [];
  for (const model of all) {
    let capabilities = null;
    try {
      const res = await request(joinUrl(server.url, "/api/show"), { method: "POST", body: { model }, apiKey: server.apiKey, timeoutMs: server.timeoutMs ?? 10_000 });
      const data = await res.json();
      if (Array.isArray(data.capabilities)) capabilities = data.capabilities;
    } catch {
      capabilities = null;
    }
    if (capabilities && !capabilities.includes("completion")) skipped.push({ model, reason: capabilities.includes("embedding") ? "embedding model" : `capabilities: ${capabilities.join(", ") || "none"}` });
    else models.push(model);
  }
  return { models, skipped };
}

/**
 * Send one chat request and stream the answer.
 * Returns { text, ttftMs, totalMs, tokens, tokensPerSecond, tokenSource }.
 * tokenSource says where the token count came from: "server" (exact) or "chunks" (one per streamed piece, an estimate).
 */
export async function chat({ provider, url, apiKey, model, system, prompt, maxTokens = 512, seed = 42, timeoutMs = 120_000, signal }) {
  const messages = [];
  if (system) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: prompt });
  if (provider === "ollama") return chatOllama({ url, apiKey, model, messages, maxTokens, seed, timeoutMs, signal });
  if (provider === "openai") return chatOpenAI({ url, apiKey, model, messages, maxTokens, seed, timeoutMs, signal });
  throw new RangeError(`Unknown provider: ${provider}. Use ${PROVIDERS.join(" or ")}`);
}

async function chatOllama({ url, apiKey, model, messages, maxTokens, seed, timeoutMs, signal }) {
  const endpoint = joinUrl(url, "/api/chat");
  const body = { model, messages, stream: true, options: { temperature: 0, seed, num_predict: maxTokens } };
  return stream(endpoint, { body, apiKey, timeoutMs, signal }, (source, start) => readOllama(endpoint, source, start));
}

async function readOllama(endpoint, source, start) {
  let text = "";
  let first = null;
  let last = start;
  let chunks = 0;
  let final = null;
  for await (const line of source) {
    const msg = parseJson(line, endpoint);
    if (msg.error) throw fail(`${endpoint}: ${msg.error}`, "the server reported an error");
    const piece = msg.message?.content ?? "";
    const thinking = msg.message?.thinking ?? "";
    if ((piece || thinking) && first === null) first = now();
    if (piece || thinking) {
      chunks++;
      last = now();
    }
    text += piece;
    if (msg.done) final = msg;
  }
  if (!final) throw endedEarly(endpoint);
  const end = now();
  const result = { text, ttftMs: first === null ? null : first - start, totalMs: end - start };
  if (final && Number.isFinite(final.eval_count) && final.eval_duration > 0) {
    // Ollama measures generation itself, in nanoseconds; this leaves out network and loading time.
    return { ...result, tokens: final.eval_count, tokensPerSecond: final.eval_count / (final.eval_duration / 1e9), tokenSource: "server" };
  }
  return { ...result, ...rate(chunks, first, last), tokenSource: "chunks" };
}

async function chatOpenAI({ url, apiKey, model, messages, maxTokens, seed, timeoutMs, signal }) {
  const endpoint = joinUrl(url, "/chat/completions");
  const body = { model, messages, stream: true, temperature: 0, seed, max_tokens: maxTokens, stream_options: { include_usage: true } };
  return stream(endpoint, { body, apiKey, timeoutMs, signal }, (source, start) => readOpenAI(endpoint, source, start));
}

async function readOpenAI(endpoint, source, start) {
  let text = "";
  let first = null;
  let last = start;
  let chunks = 0;
  let usage = null;
  let finished = false; // [DONE] or a finish_reason
  let pending = ""; // an event may spread its JSON over several data: lines
  for await (const line of source) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (data === "[DONE]") {
      finished = true;
      break;
    }
    pending = pending ? `${pending}\n${data}` : data;
    let msg;
    try {
      msg = JSON.parse(pending);
    } catch {
      continue;
    }
    pending = "";
    if (msg.error) throw fail(`${endpoint}: ${msg.error.message ?? JSON.stringify(msg.error)}`, "the server reported an error");
    if (msg.usage) usage = msg.usage;
    if (msg.choices?.some((c) => c.finish_reason)) finished = true;
    const delta = msg.choices?.[0]?.delta ?? {};
    const piece = delta.content ?? "";
    const reasoning = delta.reasoning_content ?? delta.reasoning ?? "";
    if ((piece || reasoning) && first === null) first = now();
    if (piece || reasoning) {
      chunks++;
      last = now();
    }
    text += piece;
  }
  if (pending) parseJson(pending, endpoint);
  if (!finished) throw endedEarly(endpoint);
  const end = now();
  const result = { text, ttftMs: first === null ? null : first - start, totalMs: end - start };
  const tokens = usage?.completion_tokens;
  if (Number.isFinite(tokens) && tokens > 0 && first !== null) {
    // Generation time runs from the first token to the last one, so tokens/s leaves out the prompt.
    const genSeconds = (last - first) / 1000;
    return { ...result, tokens, tokensPerSecond: genSeconds > 0 && tokens > 1 ? (tokens - 1) / genSeconds : null, tokenSource: "server" };
  }
  return { ...result, ...rate(chunks, first, last), tokenSource: "chunks" };
}

// Tokens per second from streamed pieces: the first piece starts the clock, so it is not counted.
function rate(chunks, first, last) {
  const seconds = first === null ? 0 : (last - first) / 1000;
  return { tokens: chunks, tokensPerSecond: chunks > 1 && seconds > 0 ? (chunks - 1) / seconds : null };
}
