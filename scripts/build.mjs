import { build } from "esbuild";
import { mkdir, copyFile, cp, rm } from "node:fs/promises";
// Only generated browser output is removed; source assets and local saves are untouched.
await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await mkdir("wechat/assets", { recursive: true });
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
  filter: (file) => !file.endsWith("hero.png") && !file.endsWith("arena.jpg"),
});
for (const file of ["arena.jpg", "actors.png"])
  await copyFile(`assets/${file}`, `wechat/assets/${file}`);
console.log("Built browser version in dist/ and WeChat mini game in wechat/");
