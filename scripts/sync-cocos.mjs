import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
process.chdir(root);
export function assetUuid(name) {
  const h=createHash('sha256').update('yunlan-cocos:'+name).digest('hex').slice(0,32);
  return `${h.slice(0,8)}-${h.slice(8,12)}-5${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20)}`;
}
const records=[];
async function copy(from,to) {
  const data=await readFile(from);await mkdir(dirname(to),{recursive:true});await copyFile(from,to);
  records.push({source:from,target:to,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});
}
await rm('cocos/assets/bundles',{recursive:true,force:true});
const mappings={
  world:{props:'assets/wechat/cloudwake-props.png',terrain:'assets/wechat/cloudwake-ground.jpg',
    sunriseCamp:'assets/wechat/cloudwake-sunrise-camp.jpg',sunriseForge:'assets/wechat/cloudwake-sunrise-forge.jpg',
    sunriseStone:'assets/wechat/cloudwake-sunrise-stone.jpg',
    cloudwakeRooms:'assets/wechat/cloudwake-rooms.jpg',cloudwakeSpells:'assets/wechat/cloudwake-spells.png',
    cloudwakeSkills:'assets/wechat/cloudwake-skills.png',cloudwakeSkillOutlines:'assets/wechat/cloudwake-skill-outlines.png',
    cloudwakeHub:'assets/wechat/cloudwake-hub.jpg',cloudwakeIcons:'assets/wechat/cloudwake-icons.png',uiKit:'assets/wechat/ui-kit.png',cloudSea:'assets/wechat/cloudwake-cloudsea.jpg',stageMap:'assets/wechat/cloudwake-stagemap.jpg',towerArt:'assets/wechat/cloudwake-tower.jpg',farmScene:'assets/wechat/cloudwake-farm.jpg',cloudwakeIconOutlines:'assets/wechat/cloudwake-icon-outlines.png',
    vfxSlash:'assets/wechat/vfx/vfx-slash.png',vfxCross:'assets/wechat/vfx/vfx-cross.png',
    vfxSpin:'assets/wechat/vfx/vfx-spin.png',vfxThrust:'assets/wechat/vfx/vfx-thrust.png',
    vfxLightning:'assets/wechat/vfx/vfx-lightning.png',vfxSkyStrike:'assets/wechat/vfx/vfx-skystrike.png',
    vfxFireBurst:'assets/wechat/vfx/vfx-fireburst.png',vfxCrit:'assets/wechat/vfx/vfx-crit.png',
    vfxImpact:'assets/wechat/vfx/vfx-impact.png',vfxLootBeam:'assets/wechat/vfx/vfx-lootbeam.png',
    vfxLevelUp:'assets/wechat/vfx/vfx-levelup.png',vfxSparks:'assets/wechat/vfx/vfx-sparks.png',
    sceneForgeCauldron:'assets/wechat/scene-forge-cauldron.jpg',sceneForgeAnvil:'assets/wechat/scene-forge-anvil.jpg',
    sceneForgeBagua:'assets/wechat/scene-forge-bagua.jpg',sceneForgeDisc:'assets/wechat/scene-forge-disc.jpg',
    realmHero:'assets/wechat/realm-hero.png',
    vfxSunburst:'assets/wechat/vfx/vfx-sunburst.png',vfxStarPop:'assets/wechat/vfx/vfx-starpop.png',
    vfxAura:'assets/wechat/vfx/vfx-aura.png',vfxParry:'assets/wechat/vfx/vfx-parry.png'},
  characters:{actors:'assets/wechat/cloudwake-actors.png',heroes:'assets/wechat/cloudwake-combat-heroes.png',bosses:'assets/wechat/bosses.png',
    cloudwakeGrowth:'assets/wechat/cloudwake-growth.png',cloudwakeGrowthOutlines:'assets/wechat/cloudwake-growth-outlines.png',
    cloudwakeGems:'assets/wechat/cloudwake-gems.png',cloudwakeGemOutlines:'assets/wechat/cloudwake-gem-outlines.png',cloudwakeHeroes:'assets/wechat/cloudwake-heroes.png'},
};
const resources={};
for(const [bundle,images] of Object.entries(mappings)) {
  for(const [key,source] of Object.entries(images)) {
    const target=`cocos/assets/bundles/${bundle}/${key}${source.endsWith('.jpg')?'.jpg':'.png'}`;
    await copy(source,target);resources[key]={bundle,path:key};
  }
}
for(const name of (await readdir('assets')).filter(p=>p.endsWith('.mp3')))
  await copy('assets/'+name,'cocos/assets/bundles/sound/'+name);
for(const [source,name] of [['assets/wechat/cloudwake-serif.ttf','serif.ttf'],['assets/wechat/yunlan-sans.ttf','sans.ttf']])
  await copy(source,'cocos/assets/bundles/characters/'+name);
for(const [source,name] of [['assets/FONT-LICENSE.txt','FONT-LICENSE.txt'],['assets/CLOUDWAKE-FONT-LICENSE.txt','CLOUDWAKE-FONT-LICENSE.txt'],['assets/VINISH-ASSET-LICENSE.txt','VINISH-ASSET-LICENSE.txt']])
  await copy(source,'cocos/assets/bundles/characters/'+name);
for(const name of ['world','characters','sound']) {
  await mkdir('cocos/assets/bundles/'+name,{recursive:true});
  await writeFile(`cocos/assets/bundles/${name}.meta`,JSON.stringify({ver:'1.2.0',importer:'directory',imported:true,
    uuid:assetUuid('bundle/'+name),files:[],subMetas:{},userData:{isBundle:true,bundleName:name,priority:1,
      compressionType:{wechatgame:'subpackage'},isRemoteBundle:false}},null,2)+'\n');
}
await mkdir('cocos/assets/scripts/generated',{recursive:true});
await build({entryPoints:['scripts/cocos-runtime.mjs'],bundle:true,format:'esm',target:'es2020',minifySyntax:true,minifyWhitespace:true,
  outfile:'cocos/assets/scripts/generated/GameRuntime.ts',metafile:true,
  banner:{js:'// @ts-nocheck\n// Generated from src/: npm run cocos:sync. Do not edit.'}}).then(async result=>{
  const inputs={};
  for(const name of Object.keys(result.metafile.inputs).sort())
    inputs[name]=createHash('sha256').update(await readFile(name)).digest('hex');
  await writeFile('cocos/runtime-manifest.json',JSON.stringify({creator:'3.8.8',appid:'wxac20664382f81d98',resources,inputs,assets:records},null,2)+'\n');
});
await writeFile('cocos/assets/scripts/generated/Resources.ts','// Generated by npm run cocos:sync.\nexport const resources='+JSON.stringify(resources,null,2)+' as const;\n');
await writeFile('cocos/assets/scripts/generated.meta',JSON.stringify({ver:'1.2.0',importer:'directory',imported:true,uuid:assetUuid('generated'),files:[],subMetas:{},userData:{}},null,2)+'\n');
// Stable IDs for script imports; never replace existing Creator metadata.
async function scriptMetas(dir) {
  for(const entry of await readdir(dir,{withFileTypes:true})) {
    const path=dir+'/'+entry.name;
    if(entry.isDirectory()){await scriptMetas(path);continue;}
    if(!/\.(ts|js)$/.test(path))continue;
    try{await readFile(path+'.meta');continue;}catch{}
    await writeFile(path+'.meta',JSON.stringify({ver:'4.0.24',importer:path.endsWith('.ts')?'typescript':'javascript',imported:true,
      uuid:assetUuid(path),files:[],subMetas:{},userData:{}},null,2)+'\n');
  }
}
await scriptMetas('cocos/assets/scripts');
console.log(`Prepared Creator 3.8.8 sources and ${records.length} original resources; no editor build has run.`);
