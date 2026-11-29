import { GEM_TYPES, QUALITY } from "./equipment.js";
import { PETS, ARTIFACTS } from "./growth.js";
import { FLIGHTS } from "./late-content.js";
import { drawGrowthItem } from "./system-art.js";
import { drawPet } from "./pet-art.js";

const LABELS = {
  forge:"淬炼成功", merge:"合器升阶", quickMerge:"合器完成", gemMerge:"灵晶升阶",
  socket:"灵晶入器", breakthrough:"破境成功", train:"法诀精进", hatch:"灵宠破壳",
  petLevel:"灵宠成长", petStar:"灵宠升星", awaken:"灵物苏醒", artifactLevel:"器纹进阶",
  mindLearn:"心法参悟", flightLevel:"飞剑进阶", research:"图鉴研习", imprint:"铭套凝成",
  reroll:"洗炼凝成", acceptReroll:"词缀纳入", meridian:"经脉贯通",
};
const cap = n => Math.min(5,Math.max(0,n));

// Called only after a committed, successful transaction. A visual snapshot is
// not part of the save, does not award anything and never delays the mutation.
export function celebrateUpgrade(g, action, args, result, before, category="equipment") {
  if(!LABELS[action] || result.error) return false;
  const p=g.profile, id=args[0];
  const item=result.item || [...p.inventory,...(p.vault||[])].find(i=>[id,args[1],args[2]].includes(i.uid))
    || (action==="quickMerge" ? p.inventory[p.inventory.length-1] : null);
  const fx={title:LABELS[action],name:item?.name||"修为精进",icon:item?.slot||"mind",
    tier:item?.tier??2,at:g.visualTime,duration:1.8,delta:g.stats.power-before,
    gather:["merge","gemMerge","quickMerge"].includes(action)?3:1};
  if(item && action==="forge")fx.name=`${item.name} +${item.forge-1} → +${item.forge}`;
  if(item && action==="merge")fx.name=`${QUALITY[item.tier-1].name} → ${QUALITY[item.tier].name} · ${item.name}`;
  if(action==="gemMerge" || action==="socket") {
    const key=action==="gemMerge"?result.key:args[1], [type,rank]=String(key).split(":"), gem=GEM_TYPES[type];
    if(gem){fx.gem=gem.color;fx.gemTier=cap(+rank-1);fx.name=`${gem.name} · ${rank}阶${action==="socket"?"已镶嵌":""}`;
      if(action==="gemMerge"){fx.icon="gem";fx.tier=fx.gemTier;}}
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
  g.emit(fx.tier>=4?"evolve":"upgrade",{tier:fx.tier});
  return true;
}

export function upgradeActive(g) {
  const f=g.upgradeFx,age=f?g.visualTime-f.at:-1;
  return !!f && age>=0 && age<=f.duration;
}

export function drawUpgrade(v) {
  const f=v.game.upgradeFx;if(!f)return;
  const age=v.game.visualTime-f.at;if(age<0||age>f.duration)return;
  const t=age/f.duration,c=v.ctx,x=216,y=329,color=f.color;
  c.save();c.globalAlpha*=Math.min(1,age/.12,(f.duration-age)/.25);
  // A short object-sized flourish, not another full-screen mask or input modal.
  v.rect(62,190,308,277,18,"#18233a",color+"a0");
  const glow=c.createRadialGradient(x,y,5,x,y,115);
  glow.addColorStop(0,color+"66");glow.addColorStop(1,color+"00");
  c.fillStyle=glow;c.fillRect(x-115,y-115,230,230);
  for(let i=0;i<8+f.tier*3;i++) {
    const a=i*Math.PI*2/(8+f.tier*3)+age*.5;
    const r=t<.3?115*(1-t/.32):30+(t-.3)*125;
    const alpha=t<.3?1:Math.max(0,1-(t-.3)/.65);
    c.save();c.globalAlpha*=alpha;
    const px=x+Math.cos(a)*r,py=y+Math.sin(a)*r*.72;
    v.line({x:px-3,y:py},{x:px+3,y:py},color,1.6);
    v.line({x:px,y:py-3},{x:px,y:py+3},"#fff5e8",1.2);c.restore();
  }
  const item=(px,py,size)=>{
    if(f.petId)drawPet(v,f.petId,px,py+size/5,size/60,v.game.visualTime,f.tier);
    else if(f.art!==undefined)drawGrowthItem(v,f.art,px,py,size,f.tier);
    else v.gearIcon(f.icon,px,py,size,f.icon==="gem"?f.gem:color,{tier:f.tier,detail:true});
  };
  if(f.gather===3 && t<.3) {
    for(let i=0;i<3;i++){
      const a=i*Math.PI*2/3-Math.PI/2,r=76*(1-t/.3);
      item(x+Math.cos(a)*r,y+Math.sin(a)*r*.6,43+t*70);
    }
  } else {
    const burst=Math.max(0,1-Math.abs(t-.36)/.14);
    item(x,y-Math.sin(Math.min(1,t/.8)*Math.PI)*10,102+burst*23);
  }
  if(f.gem&&f.icon!=="gem")v.gearIcon("gem",x+68*(1-Math.min(1,t*3)),y+32,30,f.gem,{tier:f.gemTier});
  v.heading(f.title,x,224,22,color,"center");
  v.text(f.name,x,414,12,"#f0e7f7","center");
  v.text(f.delta?`武力 ${f.delta>0?"+":""}${f.delta}`:"灵韵已凝成",x,442,12,color,"center");
  v.hotspot("upgradeFx",62,190,308,277,()=>{v.game.upgradeFx=null;});
  c.restore();
}
