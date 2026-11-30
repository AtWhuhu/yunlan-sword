import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
test("the shipped Chinese font covers every character in current UI and content sources", async () => {
  const root = new URL("../", import.meta.url),
    manifest = JSON.parse(
      await readFile(new URL("assets/yunlan-sans.coverage.json", root), "utf8"),
    );
  const srcPaths = (await readdir(new URL("src/", root)))
    .filter((p) => p.endsWith(".js")).map((p) => `src/${p}`);
  const cocosFont = await readFile(new URL("assets/wechat/yunlan-sans.ttf", root));
  assert.equal(createHash("sha256").update(cocosFont).digest("hex"), manifest.ttfHash,
    "coverage manifest and Creator TTF must be updated together");
  const cocosCovered = new Set(manifest.ttfCharacters);
  async function tree(dir, base) {
    const out = [];
    for (const e of await readdir(new URL(dir, root), { withFileTypes: true })) {
      if (e.isDirectory()) { out.push(...await tree(dir + e.name + "/", base)); continue; }
      if (/\.(js|ts)$/.test(e.name)) out.push(dir + e.name);
    }
    return out;
  }
  const covered = new Set(manifest.characters), missing = new Set();
  for (const path of srcPaths)
    for (const c of (await readFile(new URL(path, root), "utf8")).match(/[\u3400-\u9fff]/gu) || [])
      if (!covered.has(c)) missing.add(c);
  assert.deepEqual([...missing], [], "Rebuild the font with scripts/subset_font.py after adding Chinese UI text");
  for (const path of [...srcPaths, ...(await tree("cocos/assets/scripts/", "cocos"))])
    for (const c of (await readFile(new URL(path, root), "utf8")).replace(/\\u[0-9a-fA-F]{4}/g,"").replace(/\[[^\]\n]*[\u3400-\u9fff][^\]\n]*\]/g,"").match(/[\u3400-\u9fff]/gu) || [])
      assert.ok(cocosCovered.has(c), `Creator TTF lacks ${c} in ${path}; rebuild it with scripts/subset_font.py`);
});
