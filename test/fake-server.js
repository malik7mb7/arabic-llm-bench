// A fake local model server for the tests. It speaks Ollama's API and the OpenAI API,
// streams its answers in small pieces, and answers from a lookup table.

import { createServer } from "node:http";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Start a fake server on a random port.
 * models: { name: (prompt) => answer text }.
 * options.usage: send token counts (default true). options.delayMs: pause between pieces.
 * options.capabilities: { name: ["embedding"] } for Ollama's /api/show; other models report ["completion"].
 * Returns { url, requests, close }.
 */
export async function startFakeServer(models, { usage = true, delayMs = 2, chunkSize = 3, capabilities = {} } = {}) {
  const requests = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const json = body ? JSON.parse(body) : null;
    requests.push({ method: req.method, url: req.url, body: json, auth: req.headers.authorization });
    const send = (status, obj) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(obj));
    };
    if (req.url === "/api/tags") return send(200, { models: Object.keys(models).map((name) => ({ name })) });
    if (req.url === "/api/show" && req.method === "POST") {
      if (!(json.model in models)) return send(404, { error: `model "${json.model}" not found` });
      return send(200, { details: { family: "test" }, capabilities: capabilities[json.model] ?? ["completion"] });
    }
    if (req.url === "/v1/models") return send(200, { object: "list", data: Object.keys(models).map((id) => ({ id, object: "model" })) });
    if (req.method !== "POST" || (req.url !== "/api/chat" && req.url !== "/v1/chat/completions")) return send(404, { error: "not found" });
    const answer = models[json.model];
    if (!answer) return send(404, { error: `model "${json.model}" not found` });
    const prompt = json.messages.at(-1).content;
    const text = answer(prompt);
    const pieces = [];
    for (let i = 0; i < text.length; i += chunkSize) pieces.push(text.slice(i, i + chunkSize));
    if (req.url === "/api/chat") {
      res.writeHead(200, { "content-type": "application/x-ndjson" });
      for (const p of pieces) {
        res.write(JSON.stringify({ model: json.model, message: { role: "assistant", content: p }, done: false }) + "\n");
        await sleep(delayMs);
      }
      const final = { model: json.model, message: { role: "assistant", content: "" }, done: true };
      if (usage) Object.assign(final, { eval_count: pieces.length, eval_duration: pieces.length * 20_000_000 }); // 50 tokens/s
      res.end(JSON.stringify(final) + "\n");
      return;
    }
    res.writeHead(200, { "content-type": "text/event-stream" });
    for (const p of pieces) {
      res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: p } }] })}\n\n`);
      await sleep(delayMs);
    }
    if (usage) res.write(`data: ${JSON.stringify({ choices: [], usage: { completion_tokens: pieces.length, prompt_tokens: 10 } })}\n\n`);
    res.end("data: [DONE]\n\n");
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    close: () => new Promise((r) => server.close(r)),
  };
}
