import { GEM_TYPES, QUALITY } from "./equipment.js";
import { PETS } from "./growth.js";
import { REALMS } from "./content.js";
import { STORY_NODES } from "./story.js";
import { SKILL_SEALS } from "./skill-seals.js";

// 存档 v4：法宝、心法、飞剑、铭套、洗炼、经脉、成就的特效名目已移除。
const LABELS = {
  forge:"淬炼成功", merge:"合器升阶", quickMerge:"合器完成", gemMerge:"灵晶升阶",
  socket:"灵晶入器", socketBest:"灵晶齐鸣", breakthrough:"破境成功", train:"法诀精进",
  skillSeal:"真印铭成", petLevel:"灵宠成长", petStar:"灵宠升星", summon:"灵宠出战",
  talent:"心性已悟", resetTalents:"重修心性", story:"山海落笔",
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
  if(action==="story"){
    const node=STORY_NODES.find(n=>n.id===id);
    fx.icon="story";fx.tier=3;fx.name=node?.title||"主线奖赏已收入囊中";
  }
  if(action==="talent" || action==="resetTalents"){
    fx.icon="mind";fx.tier=3;fx.name=LABELS[action];
  }
  if(category==="growth") {
    if(PETS[id]){fx.petId=id;fx.name=PETS[id].name;fx.tier=cap(2+(p.growth.pets[id]?.star||0));}
  }
  if(action==="train") {fx.icon=g.cls.skills[+id]?.icon||"mind";fx.name=g.cls.skills[+id]?.name||"法诀精进";}
  fx.color=QUALITY[fx.tier].color;
  g.upgradeFx=fx;
  // 按系统玩法类型分发更贴合的反馈音效
  if(action==="breakthrough") g.emit("breakthrough",{tier:fx.tier});
  else if(["gemMerge","socket","socketBest","skillSeal"].includes(action)) g.emit("gem",{tier:fx.tier});
  else if(action==="story") g.emit("reward",{tier:fx.tier});
  else if(action==="forge") g.emit(fx.tier>=4?"evolve":"craft",{tier:fx.tier});
  else g.emit(fx.tier>=4?"evolve":"upgrade",{tier:fx.tier});
  return true;
}

export function upgradeActive(g) {
  const f=g.upgradeFx,age=f?g.visualTime-f.at:-1;
  return !!f && age>=0 && age<=f.duration;
}
