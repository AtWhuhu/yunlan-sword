import { access, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function packageWeChatBundles(root) {
  const names=['characters','sound','world'];
  const gamePath=join(root,'game.json');
  const settingsFiles=(await readdir(join(root,'src'))).filter(name=>/^settings(?:\.[\w-]+)?\.json$/.test(name));
  if(settingsFiles.length!==1)throw Error('Expected one Creator WeChat settings manifest');
  const settingsPath=join(root,'src',settingsFiles[0]);
  const game=JSON.parse(await readFile(gamePath,'utf8'));
  const settings=JSON.parse(await readFile(settingsPath,'utf8'));
  const packages=game.subpackages??[];
  const assets=settings.assets;
  if(!Array.isArray(assets?.subpackages))throw Error('Missing Creator WeChat asset package settings');
  const moves=[];
  for(const name of names) {
    const path='subpackages/'+name;
    const listed=packages.find(entry=>entry.name===name);
    if(listed) {
      if(listed.root.replace(/\/$/,'')!==path||!assets.subpackages.includes(name))
        throw Error('Inconsistent Creator WeChat subpackage: '+name);
      await access(join(root,path,'game.js'));
      continue;
    }
    if(assets.subpackages.includes(name)||!assets.projectBundles?.includes(name))
      throw Error('Unexpected Creator WeChat bundle: '+name);
    const version=assets.bundleVers?.[name];
    const suffix=version?'.'+version:'';
    const source=join(root,'assets',name),destination=join(root,path);
    const index='index'+suffix+'.js';
    await access(join(source,'config'+suffix+'.json'));
    await access(join(source,index));
    moves.push({name,path,source,destination,index});
  }
  if(!moves.length)return;
  await mkdir(join(root,'subpackages'),{recursive:true});
  for(const {name,path,source,destination,index} of moves) {
    await rename(source,destination);
    await rename(join(destination,index),join(destination,'game.js'));
    packages.push({name,root:path+'/'});
    assets.subpackages.push(name);
  }
  game.subpackages=packages;
  await writeFile(gamePath,JSON.stringify(game,null,4)+'\n');
  await writeFile(settingsPath,JSON.stringify(settings));
}
