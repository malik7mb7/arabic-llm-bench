# arabic-llm-bench

Measure how well the language models on your own machine handle Arabic, and how fast they run, with Ollama or any OpenAI-compatible local server.

arabic-llm-bench is a command-line tool and a small library for Node.js 22 or newer. It has no dependencies. It sends 56 short, original Arabic tasks to your local models and scores every answer with a fixed rule, so two people who run the same task set get results they can compare. It also measures time to first token (TTFT) and tokens per second. It writes a Markdown table and a JSON file that you can share.

It works with:

- **Ollama**, through its own API (`/api/chat`).
- **Any OpenAI-compatible server** (`/v1/chat/completions`), such as the llama.cpp server, LM Studio, vLLM or Jan.

## Quick start

You need Node.js 22 or newer and a running local model server. The package is not on npm yet, so clone the repository and run the tool from there. There is nothing to install.

```bash
git clone https://github.com/malik7mb7/arabic-llm-bench.git
cd arabic-llm-bench
node bin/arabic-llm-bench.js
```

With no options, the tool connects to Ollama at `http://127.0.0.1:11434`, tests every model that Ollama lists, and saves `results/results.md` and `results/results.json`. Models that Ollama reports as unable to chat, such as the embedding models `nomic-embed-text` and `bge-m3`, are skipped with a note on standard error.

> **Status:** version 0.1.0. The tests pass in CI on Ubuntu, Windows and macOS with Node.js 22 and 24, against a fake local model server; no real model runs in CI.

You can also run it through npm. Put the options after `--`:

```bash
npm run bench -- --model qwen2.5:7b
```

To see every option, run `node bin/arabic-llm-bench.js --help`.

## Usage examples

### Test Ollama models

Test one model:

```bash
node bin/arabic-llm-bench.js --model qwen2.5:7b
```

Test several models in one run. Repeat `--model`, or separate the names with commas:

```bash
node bin/arabic-llm-bench.js --model qwen2.5:7b,llama3.1:8b
```

To see which models the server offers, run:

```bash
node bin/arabic-llm-bench.js --list-models
```

### Test an OpenAI-compatible server

Use `--provider openai`. The default address is `http://127.0.0.1:8080/v1`, which is where the llama.cpp server listens. For another server, pass its address with `--url`. The address must include `/v1`.

```bash
# llama.cpp server (default address)
node bin/arabic-llm-bench.js --provider openai --model my-model

# LM Studio
node bin/arabic-llm-bench.js --provider openai --url http://127.0.0.1:1234/v1 --model my-model
```

If the server needs a key, set the `ARABIC_LLM_BENCH_API_KEY` environment variable, or pass `--api-key`. Prefer the variable: other users of the machine can see command-line flags in the process list, and the shell may keep them in its history. The key is sent as a Bearer token.

### Run only some tasks

Use `--category` for whole categories and `--task` for single task ids. Both take comma-separated lists.

```bash
node bin/arabic-llm-bench.js --model qwen2.5:7b --category levantine,gulf
node bin/arabic-llm-bench.js --model qwen2.5:7b --task amt-04,mix-03
```

To see the tasks and their expected answers without running a model, use `--list-tasks`. It accepts the same filters:

```bash
node bin/arabic-llm-bench.js --list-tasks --category amounts
```

```text
amt-01	amounts	words	ألفان وستة وعشرون
amt-02	amounts	words	ألف ومائتان وخمسون
amt-03	amounts	words	ثلاثمائة وخمسة عشر
amt-04	amounts	amount	خمسة عشر ديناراً ومائتان وخمسون فلساً
amt-05	amounts	amount	ألف ومائتان وخمسون ريالاً وخمسون هللة
amt-06	amounts	amount	ديناران
amt-07	amounts	amount	أحد عشر دولاراً
amt-08	amounts	amount	ثلاثة آلاف وأربعمائة درهم
amt-09	amounts	number	7318
amt-10	amounts	number	4500.75
10 tasks
```

### Print JSON

`--json` prints the full result JSON to standard output instead of the table. It also turns off the progress lines. The result files are still saved.

```bash
node bin/arabic-llm-bench.js --model qwen2.5:7b --json > run.json
```

### Example output

The output below is **example output from a scripted test model**, not a real model result. It comes from a run against the project's fake test server (`test/fake-server.js`), with a model scripted to fail every third task. The speed figures are the fake server's figures.

```text
| Model | Score | MSA grammar | Levantine dialect | Gulf dialect | Summaries | Numbers and money in words | Mixed-direction text | tok/s | TTFT |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| demo-model | 66.1% | 8/13 | 7/10 | 6/9 | 4/6 | 7/10 | 5/8 | 50 | 1 ms |

Task set arabic-v1 (56 tasks, a22f97aeb867) · <your CPU>, 32 GB RAM · 2026-12-11

Saved results/results.json and results/results.md
```

While it runs, the tool prints one progress line per task to standard error, for example `demo-model   1/56  msa-01  fail`. Use `--quiet` to turn these off.

If some tasks of a model end in an error (for example, a timeout, or an answer stream that stops before the server says it is done), its score shows the count next to it, such as `61.5% (2 errors)`. A model whose every task ended in an error shows as an error row instead of 0%.

### All options

| Option | Default | Description |
|---|---|---|
| `--provider <name>` | `ollama` | `ollama`, or `openai` for any OpenAI-compatible server |
| `--url <url>` | `http://127.0.0.1:11434` (ollama), `http://127.0.0.1:8080/v1` (openai) | Server address |
| `--model <name>` | every model the server lists that can chat | Model to test. Repeat it or use commas for more than one |
| `--api-key <key>` | `ARABIC_LLM_BENCH_API_KEY` | Bearer key, if the server needs one. Prefer the variable: the flag is visible in the process list |
| `--category <names>` | all | Only these categories, comma separated |
| `--task <ids>` | all | Only these task ids, comma separated |
| `--tasks-file <path>` | `tasks/arabic-v1.json` | Use your own task set |
| `--out <dir>` | `results` | Folder for `results.json` and `results.md` |
| `--max-tokens <n>` | `512` | Longest answer per task |
| `--timeout <ms>` | `120000` | Give up on a request when the server sends nothing for this long. This is not a limit on the total time of an answer. A server that answers 503 (busy, or still loading the model) or 429 is asked again, with growing pauses, until this time has passed |
| `--no-warmup` | off | Skip the untimed request that loads the model |
| `--list-models` | | Print the models the server offers, then stop |
| `--list-tasks` | | Print the tasks and their expected answers, then stop |
| `--json` | off | Print the result JSON instead of the table |
| `--quiet` | off | No progress lines |
| `-h`, `--help` | | Show the help |
| `-v`, `--version` | | Show the version |

Exit codes:

| Code | Meaning |
|---|---|
| `0` | Every model ran, with no errors |
| `1` | A model failed, a task ended in an error, or the run could not start |
| `2` | An option is wrong |
| `130` | The run was stopped with Ctrl+C |

## Categories

The built-in task set, `arabic-v1`, has 56 tasks in six categories. All task text was written for this project. The tasks are public, so a model may have seen them during training. With 6 to 13 tasks per category, one task moves a category score by 8 to 17 points: treat small differences between models as noise.

| Category id | Name | Tasks | What it tests |
|---|---|---:|---|
| `msa` | MSA grammar | 13 | Broken plurals, the dual, case endings, verb forms, roots, spelling, number agreement |
| `levantine` | Levantine dialect | 10 | Everyday Levantine words and phrases, including dialect numbers |
| `gulf` | Gulf dialect | 9 | Everyday Gulf words and phrases, including words that mean something else in MSA |
| `summary` | Summaries | 6 | One-sentence summaries within a word limit, titles, main ideas, picking a figure from a text |
| `amounts` | Numbers and money in words | 10 | Numbers and cheque amounts written in words, and reading them back into digits |
| `mixed` | Mixed-direction text | 8 | Latin codes, names and addresses inside Arabic text, and conversion between Arabic-Indic and Latin digits |

[docs/TASKS.md](docs/TASKS.md) lists every task with its prompt, its expected answer and the reason it is in the set.

## How scoring works

Every answer is scored by a fixed, deterministic rule. No other model judges the answers. Each task has one of six scorer types:

| Type | Passes when |
|---|---|
| `exact` | The answer equals one of the allowed answers after normalization (letter forms, diacritics, digits, punctuation). With `strict`, only a leading answer label, quotes, markdown marks and a final full stop are ignored. An answer that also contains a word from the optional `reject` list (a wrong form offered next to the right one) fails. |
| `choice` | The model picked the right option number. |
| `number` | The model gave the right number. Arabic-Indic digits, thousands separators and forms such as "45 ألف" are understood. |
| `words` | The number in words matches arabic-kit's `numberToWords`. Both مائة and مئة are accepted. |
| `amount` | The money amount in words matches arabic-kit's `amountToWords`. |
| `contains` | The answer has at least one word from each required group and stays within the word limit. A negated answer or a refusal (لا، لم، لن، ليس، عذراً، آسف) fails. |

The expected answers of the number and money tasks come from [arabic-kit](https://github.com/malik7mb7/arabic-kit). Its files are copied into [src/vendor/arabic-kit](src/vendor/arabic-kit/README.md), so the tool still has no dependencies.

Some rules apply to every scorer:

- Reasoning blocks such as `<think>...</think>` are removed first. If a model runs out of tokens while it is still reasoning, the task fails, because there is no answer.
- Invisible direction marks (such as the right-to-left mark) are ignored.
- For `exact`, `words` and `amount`, only the whole answer, its first line and its last line are compared. A correct word somewhere in the middle of a long answer does not pass.
- For `number` and `choice`, the tool looks for one clear answer: a labelled one (such as "الجواب: 5"), the number after the last "=", or the only number or option in the text. An answer that gives two different numbers or options without a label fails.
- A short answer that hedges or is negated is rejected. For example, an answer that offers two options with "أو" or a slash, or that puts "ليس" before the expected word, fails.

Every request uses temperature 0 and seed 42. A model's score is the share of tasks it passed. The table shows the score and the passed tasks per category.

For the full list of tasks and expected answers, see [docs/TASKS.md](docs/TASKS.md).

## How speed is measured

Every request streams, so the tool can see when the first piece of the answer arrives.

- **Warm-up.** Before the tasks, the tool sends one short, untimed request. This loads the model into memory, so the loading time does not count against the first task. The warm-up time is saved as `warmupMs` in `results.json`. Use `--no-warmup` to skip it.
- **TTFT.** The time from sending the request to the first streamed piece, as measured by the tool. For reasoning models, this first piece can be reasoning (thinking) text, not the final answer, so TTFT shows when the model started to produce output.
- **Tokens per second with Ollama.** The tool uses Ollama's own `eval_count` and `eval_duration`. This leaves out network and loading time.
- **Tokens per second with OpenAI-compatible servers.** The tool uses `usage.completion_tokens` from the server and the time from the first token to the last. If the server sends no usage, the tool counts the streamed pieces instead. This count is an estimate.

The table shows the median over all tasks. `results.json` records where the token count came from in `tokenSource`: `server` (exact), `chunks` (an estimate) or `mixed`.

## Result files

Each run writes two files to the `--out` folder (`results` by default). The tool saves them again after each model, so if you stop a run with Ctrl+C, the results of the models that finished are kept. The files are made for sharing.

- **`results.md`**: the Markdown table, with one row per model, best score first. Under the table is a line with the task set name, its hash, the CPU, the RAM and the date.
- **`results.json`**: the full result. It contains:
  - `taskSet`: name, number of tasks and a hash, so you can tell whether two runs used the same tasks. The hash covers the system prompt and the filled-in prompts and scorers of every task in the set, not the bytes of the file. Filtering with `--category` or `--task` does not change it.
  - `settings`: provider, `localServer` (whether the server ran on the same machine), `maxTokens`, temperature and seed. The server address is not stored.
  - `machine`: operating system, CPU model, number of cores, RAM and Node.js version. It holds no names or addresses.
  - `models`: for each model, the score, the number of errors, the results per category, the speed figures and every task's output, pass or fail, TTFT, token count and tokens per second. If a model name is a file path, only the file name is stored. Stored error messages contain no server address and no server reply. The terminal still shows the full errors.
  - `expected`: the expected answer for every task.

A second run overwrites the files in the same folder. Use `--out` to keep runs apart.

## Share your results

There are no published model results yet. If you run the tool, please share your `results.md` by opening an issue in this repository. Results from different hardware and different models help everyone choose a local model for Arabic.

## Custom task sets

Use `--tasks-file` to run your own tasks. The file uses the same JSON format as [tasks/arabic-v1.json](tasks/arabic-v1.json):

```json
{
  "name": "my-tasks",
  "system": "أنت تجيب عن أسئلة اختبار قصيرة باللغة العربية. اكتب الإجابة المطلوبة فقط، دون شرح أو مقدمات.",
  "categories": {
    "msa": "MSA grammar"
  },
  "tasks": [
    {
      "id": "msa-01",
      "category": "msa",
      "prompt": "ما جمع التكسير لكلمة «كتاب»؟ اكتب الكلمة فقط.",
      "scorer": { "type": "exact", "answers": ["كتب"] },
      "why": "Broken plurals do not follow a suffix rule."
    }
  ]
}
```

```bash
node bin/arabic-llm-bench.js --model qwen2.5:7b --tasks-file my-tasks.json
```

The tool checks the file before it runs. Every task needs:

- an `id` made of `a-z`, `0-9` and dashes, unique in the file;
- a `category` that is a key of `categories`;
- a non-empty `prompt` and `why`;
- a valid `scorer` (see [How scoring works](#how-scoring-works)). An `exact` scorer may add `"reject": [...]`, a list of wrong forms that make the answer fail when they appear in it.

A prompt can contain `{{words:7318}}` or `{{amount:4500.750:JOD}}`. The tool replaces them with the Arabic words that arabic-kit produces. The `--category` and `--task` filters work with custom files too.

## Library use

The package also exports its parts as a library. Import them from `src/index.js`:

```js
import { loadTaskSet, filterTasks, runBench, toMarkdown } from "./src/index.js";

const taskSet = filterTasks(loadTaskSet(), { categories: ["amounts"] });

const result = await runBench({
  provider: "ollama",
  url: "http://127.0.0.1:11434",
  models: ["qwen2.5:7b"],
  taskSet,
});

console.log(toMarkdown(result));
```

`runBench` returns the same object that the CLI saves as `results.json`. Other exports include `chat`, `listModels` and `chatModels` (server clients; `chatModels` leaves out Ollama models that cannot chat), `score`, `expectedAnswer` and `normalizeAnswer` (scorers), `prepareTaskSet` (checks a task set that is already parsed), and `runModel` and `summarizeModel` (one model at a time).

## FAQ

### What does arabic-llm-bench need to run?

Node.js 22 or newer, on Windows, macOS or Linux. It also needs a local model server: Ollama, or a server with an OpenAI-compatible API. It has no npm dependencies.

### Why is there no LLM judge?

A model that judges another model adds its own mistakes and its own bias, and its verdicts change with its version and settings. A fixed rule gives the same score for the same answer every time, on every machine. This makes shared results comparable. Each task is written so that a short answer can be checked exactly: a word, an option number, a number, or a summary with required facts and a word limit.

### Why does a model fail a task when its answer looks right?

Run `--list-tasks` to see the expected answers, and read the model's `output` for that task in `results.json`. Most failures come from extra text around the answer, a hedged answer that offers more than one option, a wrong case ending, or a model that runs out of tokens while it is still reasoning. For reasoning models, try a larger `--max-tokens`.

### Can I add tasks?

Yes. For your own use, write a task file and pass it with `--tasks-file`. To propose tasks for the built-in set, open an issue or a pull request. New tasks must be original, must have a deterministic scorer, and must explain in `why` what they test. After you change `tasks/arabic-v1.json`, run `npm run tasks:doc` to update [docs/TASKS.md](docs/TASKS.md). A change to the system prompt, a prompt or a scorer changes the task-set hash, so results from before and after the change are not directly comparable.

### Does the tool send my data anywhere?

No. It talks only to the server address you give it, which is a local address by default. The result files hold your CPU model, RAM, operating system and Node.js version. They do not hold the server address, file paths of models or server replies in error messages.

## Related

- [awesome-arabic-ai](https://github.com/malik7mb7/awesome-arabic-ai): a list of Arabic AI resources.
- [arabic-kit](https://github.com/malik7mb7/arabic-kit): Arabic text utilities, including numbers and money in words.

## Contributing

Bug reports, new tasks and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before you start. Run `npm test` and `npm run readme:check` before you open a pull request.

## License

MIT. See [LICENSE](LICENSE).

Made by [malik7mb7](https://malik7mb7.com/en/).
