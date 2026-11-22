import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
export async function checkWeChatPackage(root) {
  const config=JSON.parse(await readFile(join(root,'game.json'),'utf8')),
    packages=config.subpackages||config.subPackages||[],totals=new Map([['main',0],...packages.map(p=>[p.root.replace(/\/$/,''),0])]);
  async function walk(path) {
    for(const entry of await readdir(path,{withFileTypes:true})) {
      const file=join(path,entry.name);if(entry.isDirectory()){await walk(file);continue;}
      const rel=relative(root,file).replaceAll('\\','/');
      if(/\.(webp|woff2?|pem|key)$/i.test(rel))throw Error('Non-uploadable or private resource: '+rel);
      const key=[...totals.keys()].find(k=>k!=='main'&&rel.startsWith(k+'/'))||'main';
      totals.set(key,totals.get(key)+(await stat(file)).size);
    }
  }
  await walk(root);
  const total=[...totals.values()].reduce((a,b)=>a+b,0);
  if(totals.get('main')>=4*1024*1024||total>=30*1024*1024)throw Error('Cocos WeChat output exceeds 4 MiB main / 30 MiB total limits');
  console.log(JSON.stringify({mainBytes:totals.get('main'),totalBytes:total,subpackages:Object.fromEntries([...totals].filter(([k])=>k!=='main'))},null,2));
  return {main:totals.get('main'),total};
}
