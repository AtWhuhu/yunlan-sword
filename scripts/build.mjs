import { build } from "esbuild";
import { basename } from "node:path";
import {
  mkdir,
  copyFile,
  cp,
  rm,
  readdir,
  writeFile,
  stat,
} from "node:fs/promises";
// Only generated output is removed; source assets and local saves are untouched.
await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await rm("wechat/typography", { recursive: true, force: true });
await mkdir("wechat/typography", { recursive: true });
await copyFile(
  "assets/wechat/cloudwake-serif.ttf",
  "wechat/typography/cloudwake-serif.ttf",
);
await copyFile(
  "assets/wechat/CLOUDWAKE-FONT-LICENSE.txt",
  "wechat/typography/CLOUDWAKE-FONT-LICENSE.txt",
);
await rm("wechat/assets", { recursive: true, force: true });
for (const name of ["characters", "world", "sound"]) {
  await rm(`wechat/${name}`, { recursive: true, force: true });
  await mkdir(`wechat/${name}/assets`, { recursive: true });
  await writeFile(
    `wechat/${name}/game.js`,
    "// Asset-only WeChat subpackage.\n",
  );
}
await build({
  entryPoints: ["src/web.js"],
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2020",
  outfile: "dist/game.js",
});
await build({
  entryPoints: ["src/wechat.js"],
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2018",
  outfile: "wechat/game.js",
});
for (const file of ["index.html", "style.css", "manifest.webmanifest"])
  await copyFile(file, "dist/" + file);
const LEGACY_UNUSED = new Set([
  "hero.png",
  "hero.webp",
  "heroes.png",
  "actors.png",
  "props.png",
  "arena.jpg",
  "terrain.png",
  "terrain.jpg",
]);
await cp("assets", "dist/assets", {
  recursive: true,
  filter: (file) =>
    basename(file) !== "wechat" && !LEGACY_UNUSED.has(basename(file)),
});
const wechatPackages = {
  characters: [
    "cloudwake-actors.png",
    "cloudwake-combat-heroes.png",
    "cloudwake-growth.png",
    "cloudwake-growth-outlines.png",
    "cloudwake-gems.png",
    "cloudwake-gem-outlines.png",
    "bosses.png",
    "cloudwake-heroes.png",
  ],
  world: [
    "cloudwake-props.png",
    "cloudwake-ground.jpg",
    "cloudwake-rooms.jpg",
    "cloudwake-hub.jpg",
    "cloudwake-icons.png",
    "cloudwake-icon-outlines.png",
    "cloudwake-skills.png",
    "cloudwake-skill-outlines.png",
    "cloudwake-spells.png",
  ],
};
for (const [pkg, files] of Object.entries(wechatPackages))
  for (const file of files)
    await copyFile(`assets/wechat/${file}`, `wechat/${pkg}/assets/${file}`);
for (const file of (await readdir("assets")).filter((name) => name.endsWith(".mp3")))
  await copyFile(`assets/${file}`, `wechat/sound/assets/${file}`);
for (const name of ["characters", "world", "sound"]) {
  let size = 0;
  for (const file of await readdir(`wechat/${name}/assets`))
    size += (await stat(`wechat/${name}/assets/${file}`)).size;
  console.log(`WeChat ${name} assets: ${(size / 1024 / 1024).toFixed(2)} MiB`);
}
async function directorySize(dir) {
  let size = 0;
  for (const name of await readdir(dir)) {
    const path = `${dir}/${name}`, info = await stat(path);
    size += info.isDirectory() ? await directorySize(path) : info.size;
  }
  return size;
}
const total = await directorySize("wechat");
const subpackages = await Promise.all(["characters", "world", "sound"].map(name => directorySize(`wechat/${name}`)));
const main = total - subpackages.reduce((sum, size) => sum + size, 0);
if (main >= 4 * 1024 * 1024 || total >= 30 * 1024 * 1024)
  throw Error("WeChat package exceeds the 4 MiB main / 30 MiB total limits");
console.log(`WeChat main: ${(main / 1024 / 1024).toFixed(2)} MiB; total: ${(total / 1024 / 1024).toFixed(2)} MiB`);
console.log("Built browser version in dist/ and WeChat mini game in wechat/");
