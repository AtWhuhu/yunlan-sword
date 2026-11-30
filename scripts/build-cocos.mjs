import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { packageWeChatBundles } from './package-cocos-wechat.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const platform=process.argv[2];
if(!['web-mobile','wechatgame'].includes(platform))throw Error('Expected web-mobile or wechatgame');
const executable=process.env.COCOS_CREATOR_PATH;
if(!executable||!existsSync(executable))throw Error('Set COCOS_CREATOR_PATH to the official Cocos Creator 3.8.8 executable on macOS or Windows. No build has run.');
if(!existsSync(resolve(root,'cocos/runtime-manifest.json')))throw Error('Run npm run cocos:sync first');
const config=resolve(root,`cocos/build-config.${platform}.json`);
const child=spawn(executable,['--project',resolve(root,'cocos'),'--build',`configPath=${config}`],{cwd:root,stdio:'inherit'});
const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('exit',resolve);});
// Creator documents 36 as successful builder exit; normal exits may be 0.
if(![0,36].includes(code))throw Error(`Creator exited with ${code}`);
const output=resolve(root,'cocos/build',platform);
if(!existsSync(resolve(output,platform==='wechatgame'?'game.js':'index.html')))throw Error('Creator exited without the expected output; inspect its build log');
// Enlarge the engine's shared TTF letter atlas (default 1024²). It caches one
// cell per (char, size, color, outline) tuple with no eviction, and a
// CJK-heavy UI silently renders blank glyphs once it fills mid-session.
{
  const cocosJs=resolve(output,'cocos-js');
  const { readdirSync, writeFileSync } = await import('node:fs');
  let patched=0;
  for(const name of readdirSync(cocosJs).filter(n=>n.endsWith('.js'))){
    const path=resolve(cocosJs,name);
    const src=readFileSync(path,'utf8');
    const next=src.replace(/new (\w+)\(1024,1024\)(?=\),\w+\.getTexture\(\))/,'new $1(2048,2048)');
    if(next!==src){writeFileSync(path,next);patched++;}
  }
  if(patched!==1)throw Error(`Expected exactly one font-atlas patch site in ${cocosJs}, found ${patched}`);
}
if(platform==='wechatgame') {
  const project=JSON.parse(readFileSync(resolve(output,'project.config.json'),'utf8'));
  if(project.appid!=='wxac20664382f81d98')throw Error('WeChat AppID differs from the configured test account');
  await packageWeChatBundles(output);
  const { checkWeChatPackage }=await import('./check-cocos-wechat.mjs');
  await checkWeChatPackage(output);
}
console.log(`Official Creator output: ${output}`);
