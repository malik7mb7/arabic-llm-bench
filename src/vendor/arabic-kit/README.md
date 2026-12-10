# Copied from arabic-kit

These three files are copied without changes from [arabic-kit](https://github.com/malik7mb7/arabic-kit), version 0.1.0 (commit `aa18112`), folder `js/`:

| File | What arabic-llm-bench uses it for |
|---|---|
| `text.js` | `normalize` and `toLatinDigits`, to compare model answers with the expected answers |
| `words.js` | `numberToWords` and `amountToWords`, to build the expected answers of the number and money tasks |
| `currencies.js` | The currency nouns that `amountToWords` needs |

arabic-kit is MIT licensed, by the same author. They are copied, not installed, so that arabic-llm-bench keeps zero dependencies.
To update them, copy the same files from a newer arabic-kit release, keep the first comment line, and run `npm test`.
