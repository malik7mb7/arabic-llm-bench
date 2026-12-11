import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

// The vendored arabic-kit files must stay byte-for-byte copies of the tagged release named in
// src/vendor/arabic-kit/README.md. Line endings are made uniform first, so a Windows checkout passes.
const UPSTREAM = {
  "text.js": "2b15ee31426e1ddd2f585e987c426d65253710a714056f54512f56ab73200747",
  "words.js": "c90e41ed8d0068863619ea6cabd3cb0f0ac7e27196df6c4791811c21b0a63c1e",
  "currencies.js": "35902e5115cd7fbcbc9bba3c238bdbb88d426b7e547495d32c1d78771bfebd73",
};

for (const [file, hash] of Object.entries(UPSTREAM)) {
  test(`vendored arabic-kit ${file} equals arabic-kit v0.1.2`, () => {
    const text = readFileSync(new URL(`../src/vendor/arabic-kit/${file}`, import.meta.url), "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
    assert.equal(createHash("sha256").update(text, "utf8").digest("hex"), hash);
  });
}

test("the vendor README names the same tag and hashes", () => {
  const readme = readFileSync(new URL("../src/vendor/arabic-kit/README.md", import.meta.url), "utf8");
  assert.match(readme, /tag `v0\.1\.2`/);
  for (const hash of Object.values(UPSTREAM)) assert.ok(readme.includes(hash));
});

test("the version in code is the version in package.json", async () => {
  const { VERSION } = await import("../src/runner.js");
  assert.equal(VERSION, JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version);
});
