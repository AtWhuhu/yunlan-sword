// Official SDK docs: https://developers.weixin.qq.com/miniprogram/dev/devtools/ci.html
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const root = path.resolve(__dirname, "../..");
const projectPath = path.join(root, "cocos", "build", "wechatgame");
const config = JSON.parse(fs.readFileSync(path.join(projectPath, "project.config.json")));
const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"))).version;
const action = process.argv[2] || "check";
const privateKey = process.env.WECHAT_UPLOAD_PRIVATE_KEY;
let temporaryKeyDirectory;

function inspect(directory) {
  let bytes = 0;
  for (const name of fs.readdirSync(directory)) {
    if (name === "project.private.config.json") continue;
    const file = path.join(directory, name), info = fs.statSync(file);
    if (info.isDirectory()) bytes += inspect(file);
    else {
      if (!/\.(?:png|jpg|jpeg|mp3|ttf|js|json|txt)$/i.test(name))
        throw Error(`Unsupported upload file: ${path.relative(projectPath, file)}`);
      bytes += info.size;
    }
  }
  return bytes;
}

(async () => {
  if (!["check", "upload", "preview"].includes(action)) throw Error("Use check, upload or preview");
  if (config.compileType !== "game" || !/^wx[0-9a-f]{16}$/.test(config.appid))
    throw Error("Configure a registered mini game AppID in cocos/build/wechatgame/project.config.json");
  fs.accessSync(path.join(projectPath, "game.js"));
  const total = inspect(projectPath);
  const game = JSON.parse(fs.readFileSync(path.join(projectPath, "game.json")));
  const main = total - game.subpackages.reduce((sum, p) => sum + inspect(path.join(projectPath, p.root)), 0);
  if (main >= 4 * 1024 * 1024 || total >= 30 * 1024 * 1024)
    throw Error("Package exceeds 4 MiB main / 30 MiB total limits");
  console.log(JSON.stringify({ appid: config.appid, type: "miniGame", version, mainBytes: main, totalBytes: total }));
  if (action === "check") return;
  let privateKeyPath = process.env.WECHAT_UPLOAD_KEY_PATH;
  if (!privateKeyPath && privateKey) {
    temporaryKeyDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "yunlan-wechat-key-"));
    privateKeyPath = path.join(temporaryKeyDirectory, "upload.key");
    fs.writeFileSync(privateKeyPath, privateKey, { mode: 0o600 });
    delete process.env.WECHAT_UPLOAD_PRIVATE_KEY;
  }
  if (!privateKeyPath) throw Error("Set WECHAT_UPLOAD_KEY_PATH or WECHAT_UPLOAD_PRIVATE_KEY; AppSecret is not used");
  const robot = Number(process.env.WECHAT_CI_ROBOT || 1);
  if (!Number.isInteger(robot) || robot < 1 || robot > 30) throw Error("WECHAT_CI_ROBOT must be 1–30");
  const ci = require("miniprogram-ci");
  const project = new ci.Project({
    appid: config.appid, type: "miniGame", projectPath, privateKeyPath,
    ignores: ["node_modules/**/*", "**/*.key", "**/*.pem", "project.private.config.json"],
  });
  const options = {
    project, robot, desc: `云岚剑记 ${version} 真机试玩`,
    setting: { es6: false, minify: true }, onProgressUpdate() {},
  };
  console.log(`WeChat ${action} started`);
  if (action === "upload") {
    const result = await ci.upload({ ...options, version });
    console.log(JSON.stringify({ uploaded: true, version, robot, subPackageInfo: result.subPackageInfo }));
  } else {
    const qrcodeOutputDest = path.resolve(process.env.WECHAT_QR_PATH || path.join(os.tmpdir(), `yunlan-wechat-${version}.jpg`));
    fs.mkdirSync(path.dirname(qrcodeOutputDest), { recursive: true });
    const result = await ci.preview({ ...options, qrcodeFormat: "image", qrcodeOutputDest });
    fs.accessSync(qrcodeOutputDest);
    console.log(JSON.stringify({ preview: true, qrcodeOutputDest, subPackageInfo: result.subPackageInfo }));
  }
})().catch(error => {
  let message = String(error.message || error);
  if (privateKey) message = message.replaceAll(privateKey, "[redacted]");
  console.error(message.replace(/-----BEGIN[\s\S]*?-----END[^\r\n]+/g, "[redacted]"));
  process.exitCode = 1;
}).finally(() => {
  if (temporaryKeyDirectory) fs.rmSync(temporaryKeyDirectory, { recursive: true, force: true });
});
