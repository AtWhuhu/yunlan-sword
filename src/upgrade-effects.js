import { GEM_TYPES, QUALITY } from "./equipment.js";
import { PETS, ARTIFACTS, MIND_NODES } from "./growth.js";
import { FLIGHTS, MERIDIANS } from "./late-content.js";
import { REALMS, ACHIEVEMENTS } from "./content.js";
import { STORY_NODES } from "./story.js";
import { SKILL_SEALS } from "./skill-seals.js";

const LABELS = {
  forge:"淬炼成功", merge:"合器升阶", quickMerge:"合器完成", gemMerge:"灵晶升阶",
  socket:"灵晶入器", socketBest:"灵晶齐鸣", breakthrough:"破境成功", train:"法诀精进",
  skillSeal:"真印铭成", hatch:"灵宠破壳", petLevel:"灵宠成长", petStar:"灵宠升星",
  awaken:"灵物苏醒", artifactLevel:"器纹进阶", mindLearn:"心法参悟", flightLevel:"飞剑进阶",
  research:"图鉴研习", imprint:"铭套凝成", reroll:"洗炼凝成", acceptReroll:"词缀纳入",
  meridian:"经脉贯通", story:"山海落笔", achievement:"功行圆满",
};
const cap = n => Math.min(5,Math.max(0,n));

// Called only after a committed, successful transaction. A visual snapshot is
// not part of the save, does not award anything and never delays the mutation.
export function celebrateUpgrade(g, action, args, result, before, category="equipment") {
  if(!LABELS[action] || result?.error) return false;
  const p=g.profile, id=args[0];
  const item=result.item || [...p.inventory,...(p.vault||[])].find(i=>[id,args[1],args[2]].includes(i.uid))
    || (action==="quickMerge" ? p.inventory[p.inventory.length-1] : null);
  const fx={action,title:LABELS[action],name:item?.name||"修为精进",icon:item?.slot||"mind",
    tier:item?.tier??2,at:g.visualTime,duration:1.8,delta:g.stats.power-before,
    gather:["merge","gemMerge","quickMerge"].includes(action)?3:1};
  if(item && action==="forge")fx.name=`${item.name} +${item.forge-1} → +${item.forge}`;
  if(item && action==="merge")fx.name=`${QUALITY[item.tier-1].name} → ${QUALITY[item.tier].name} · ${item.name}`;
  if(action==="gemMerge" || action==="socket") {
    const key=action==="gemMerge"?result.key:args[1], [type,rank]=String(key).split(":"), gem=GEM_TYPES[type];
    if(gem){fx.gem=gem.color;fx.gemTier=cap(+rank-1);fx.name=`${gem.name} · ${rank}阶${action==="socket"?"已镶嵌":""}`;
      if(action==="gemMerge"){fx.icon="gem";fx.tier=fx.gemTier;}}
  }
  if(action==="socketBest"){fx.icon="crystal";fx.tier=3;fx.name="全身灵晶已择优入器";}
  if(action==="breakthrough"){fx.icon="mind";fx.tier=cap(p.realm+1);fx.name=`踏入 · ${REALMS[p.realm]||"新境"}`;}
  if(action==="skillSeal"){
    const seal=SKILL_SEALS[args[2]];
    fx.icon=g.cls?.skills?.[+id]?.icon||"mind";fx.tier=3;
    fx.name=seal?`${g.cls?.skills?.[+id]?.name||"法诀"} · ${seal.name}`:"真印已入法诀";
  }
  if(action==="mindLearn"){
    const node=MIND_NODES.find(n=>n.id===id);
    fx.icon="mind";fx.tier=cap(2+Math.floor((p.growth?.mind?.[id]||1)/2));
    if(node)fx.name=`${node.name} · 第${p.growth?.mind?.[id]||1}重`;
  }
  if(action==="meridian"){
    const node=MERIDIANS.find(m=>m.id===id);
    fx.icon="mind";fx.tier=cap(2+Math.floor((p.progression?.meridians?.[id]||1)/2));
    if(node)fx.name=`${node.name} · 第${p.progression?.meridians?.[id]||1}重`;
  }
  if(action==="story"){
    const node=STORY_NODES.find(n=>n.id===id);
    fx.icon="story";fx.tier=3;fx.name=node?.title||"主线奖赏已收入囊中";
  }
  if(action==="achievement"){
    const ach=ACHIEVEMENTS.find(a=>a.id===id);
    fx.icon="story";fx.tier=3;fx.name=ach?.name||"历练成就已领赏";
  }
  if(category==="growth") {
    if(ARTIFACTS[id]){fx.art=3+Object.keys(ARTIFACTS).indexOf(id);fx.name=ARTIFACTS[id].name;
      fx.tier=cap(2+Math.floor((p.growth.artifacts[id]?.level||1)/3));}
    else if(PETS[id]){fx.petId=id;fx.name=PETS[id].name;fx.tier=cap(2+(p.growth.pets[id]?.star||0));}
  }
  if(category==="progression" && FLIGHTS[id]){
    fx.art=Object.keys(FLIGHTS).indexOf(id);fx.name=FLIGHTS[id].name;
    fx.tier=cap(2+Math.floor((p.progression.flights[id]||1)/3));
  }
  if(action==="train") {fx.icon=g.cls.skills[+id]?.icon||"mind";fx.name=g.cls.skills[+id]?.name||"法诀精进";}
  fx.color=QUALITY[fx.tier].color;
  g.upgradeFx=fx;
  // 按系统玩法类型分发更贴合的反馈音效
  if(action==="breakthrough") g.emit("breakthrough",{tier:fx.tier});
  else if(["gemMerge","socket","socketBest","skillSeal"].includes(action)) g.emit("gem",{tier:fx.tier});
  else if(["story","achievement"].includes(action)) g.emit("reward",{tier:fx.tier});
  else if(action==="forge") g.emit(fx.tier>=4?"evolve":"craft",{tier:fx.tier});
  else g.emit(fx.tier>=4?"evolve":"upgrade",{tier:fx.tier});
  return true;
}

export function upgradeActive(g) {
  const f=g.upgradeFx,age=f?g.visualTime-f.at:-1;
  return !!f && age>=0 && age<=f.duration;
}
