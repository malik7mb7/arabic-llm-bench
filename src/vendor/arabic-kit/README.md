# Copied from arabic-kit

These three files are byte-for-byte copies of the files in `js/` of [arabic-kit](https://github.com/malik7mb7/arabic-kit) at tag `v0.1.2` (commit `68e013d`). Nothing in them was changed.

| File | sha256 at arabic-kit v0.1.2 | What arabic-llm-bench uses it for |
|---|---|---|
| `text.js` | `2b15ee31426e1ddd2f585e987c426d65253710a714056f54512f56ab73200747` | `normalize` and `toLatinDigits`, to compare model answers with the expected answers |
| `words.js` | `c90e41ed8d0068863619ea6cabd3cb0f0ac7e27196df6c4791811c21b0a63c1e` | `numberToWords` and `amountToWords`, to build the expected answers of the number and money tasks |
| `currencies.js` | `35902e5115cd7fbcbc9bba3c238bdbb88d426b7e547495d32c1d78771bfebd73` | The currency nouns that `amountToWords` needs |

`test/vendor.test.js` checks these hashes, so an edit to a copy fails the tests.

arabic-kit is MIT licensed, by the same author. The files are copied, not installed, so that arabic-llm-bench keeps zero dependencies.
To update them, copy the same files from a newer arabic-kit tag without changes, write the tag, commit and hashes here and in `test/vendor.test.js`, run `npm test`, and run `node scripts/tasks-doc.mjs` to check whether the task set hash changes.
