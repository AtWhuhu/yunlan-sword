import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
test("the shipped Chinese font covers every character in current UI and content sources", async () => {
  const root = new URL("../", import.meta.url),
    manifest = JSON.parse(
      await readFile(new URL("assets/yunlan-sans.coverage.json", root), "utf8"),
    );
  const font = await readFile(new URL("assets/yunlan-sans.woff2", root));
  assert.equal(
    createHash("sha256").update(font).digest("hex"),
    manifest.woff2Hash,
    "coverage manifest and generated font must be updated together",
  );
  const paths = [
    "index.html",
    "style.css",
    ...(await readdir(new URL("src/", root)))
      .filter((p) => p.endsWith(".js"))
      .map((p) => `src/${p}`),
  ];
  const covered = new Set(manifest.characters),
    missing = new Set();
  for (const path of paths)
    for (const c of (await readFile(new URL(path, root), "utf8")).match(
      /[\u3400-\u9fff]/gu,
    ) || [])
      if (!covered.has(c)) missing.add(c);
  assert.deepEqual(
    [...missing],
    [],
    "Rebuild the font with scripts/subset_font.py after adding Chinese UI text",
  );
});
