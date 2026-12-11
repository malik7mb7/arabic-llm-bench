# Changelog

All notable changes to arabic-llm-bench are listed here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-11

### Added

- First version: 56 original Arabic tasks with fixed-rule scoring, time to first token and tokens per second, for Ollama and any OpenAI-compatible local server, with Markdown and JSON reports.
- Without `--model`, Ollama models that cannot chat (embedding models such as `nomic-embed-text` and `bge-m3`) are skipped with a note, using the capabilities from `/api/show`. `chatModels` in the library does the same.
- The vendored arabic-kit files (`text.js`, `words.js`, `currencies.js`) are byte-for-byte copies of arabic-kit v0.1.2, checked by a sha256 test. The task set hash stays `a22f97aeb867`.
- The version is read from `package.json`.
- The README and `--help` name `ARABIC_LLM_BENCH_API_KEY` first, because `--api-key` is visible in the process list.
- CI runs on Ubuntu, Windows and macOS with Node.js 22 and 24.
