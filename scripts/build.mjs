import { build } from "esbuild";
import {
  mkdir,
  copyFile,
  cp,
  rm,
  readdir,
  writeFile,
  stat,
} from "node:fs/promises";
// Only generated browser output is removed; source assets and local saves are untouched.
await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await mkdir("wechat/typography", { recursive: true });
await copyFile(
  "assets/cloudwake-serif.woff2",
  "wechat/typography/cloudwake-serif.woff2",
);
await copyFile(
  "assets/CLOUDWAKE-FONT-LICENSE.txt",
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
await cp("assets", "dist/assets", {
  recursive: true,
  filter: (file) =>
    !file.endsWith("hero.png") &&
    !file.endsWith("hero.webp") &&
    !file.endsWith("arena.jpg") &&
    !file.endsWith("terrain.png"),
});
for (const file of (await readdir("assets")).filter(
  (name) =>
    [
      "arena.jpg",
      "cloudwake-actors.webp",
      "cloudwake-combat-heroes.webp",
      "cloudwake-props.webp",
      "bosses.png",
      "cloudwake-ground.webp",
      "cloudwake-rooms.webp",
      "cloudwake-growth.png",
      "cloudwake-growth-outlines.png",
      "cloudwake-gems.png",
      "cloudwake-gem-outlines.png",
      "cloudwake-spells.png",
      "cloudwake-hub.webp",
      "cloudwake-icons.png",
      "cloudwake-icon-outlines.png",
      "cloudwake-heroes.webp",
    ].includes(name) || name.endsWith(".mp3"),
))
  await copyFile(
    `assets/${file}`,
    `wechat/${file.endsWith(".mp3") ? "sound" : ["cloudwake-actors.webp", "cloudwake-combat-heroes.webp", "cloudwake-growth.png", "cloudwake-growth-outlines.png", "cloudwake-gems.png", "cloudwake-gem-outlines.png", "bosses.png", "cloudwake-heroes.webp"].includes(file) ? "characters" : "world"}/assets/${file}`,
  );
for (const name of ["characters", "world", "sound"]) {
  let size = 0;
  for (const file of await readdir(`wechat/${name}/assets`))
    size += (await stat(`wechat/${name}/assets/${file}`)).size;
  if (size >= 4 * 1024 * 1024)
    throw Error(
      `WeChat ${name} subpackage exceeds the conservative 4 MiB package budget`,
    );
  console.log(`WeChat ${name} assets: ${(size / 1024 / 1024).toFixed(2)} MiB`);
}
console.log("Built browser version in dist/ and WeChat mini game in wechat/");
