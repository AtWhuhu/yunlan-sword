import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
test("desktop serif headings and stat labels retain the shipped Chinese fallback", async () => {
  const css = await readFile(new URL("../style.css", import.meta.url), "utf8");
  // A font-face registers one family; fallbacks belong to its use sites.
  const styles = css.replace(/@font-face\s*\{[^}]*\}/g, "");
  for (const match of styles.matchAll(/\bfont(?:-family)?:\s*([^;]+);/g)) {
    if (match[1].trim() === "inherit") continue;
    assert.ok(
      match[1].includes("Yunlan Sans"),
      `Missing Chinese fallback: ${match[0]}`,
    );
  }
});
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
  const cocosFont = await readFile(new URL("assets/wechat/yunlan-sans.ttf", root));
  assert.equal(createHash("sha256").update(cocosFont).digest("hex"), manifest.ttfHash,
    "coverage manifest and Creator TTF must be updated together");
  const native = "cocos/assets/scripts/native/";
  const cocosCovered = new Set(manifest.ttfCharacters);
  for (const path of [...paths, "cocos/assets/scripts/YunlanBootstrap.ts",
    ...(await readdir(new URL(native, root))).filter(p => /\.(js|ts)$/.test(p)).map(p => native + p)])
    for (const c of (await readFile(new URL(path, root), "utf8")).match(/[\u3400-\u9fff]/gu) || [])
      assert.ok(cocosCovered.has(c), `Creator TTF lacks ${c} in ${path}; rebuild it with scripts/subset_font.py`);
});
