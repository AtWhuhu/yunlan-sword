import { C } from "./ui.js";
import { REALMS, W } from "./content.js";
import { SLOTS, SLOT_NAMES, QUALITY } from "./equipment.js";
import { range, clamp } from "./world.js";
import { qualityFrame } from "./item-effects.js";
import { storyReady } from "./story.js";

const height=v=>v.viewportHeight||800;
export const battleDockY=v=>height(v)-72;
export const battleGearY=v=>battleDockY(v)-292;
const bossCastY=236,bossCastHeight=33;
export const guardNameplateMinY=bossCastY+bossCastHeight+7;
export const guardNameplateHeight=21;
const objectiveToken=/[+-]?\d+(?:,\d{3})*(?:\.\d+)?(?: *\/ *\d+(?:,\d{3})*(?:\.\d+)?)?(?: *(?:[%％波名息步妖处]|灵石))?|./gsu;
function plate(v,x,y,w,h,r=15) {
  const c=v.ctx,g=c.createLinearGradient(x,y,x+w,y+h);
  g.addColorStop(0,"#303b56ec");g.addColorStop(1,"#19253ded");v.rect(x,y,w,h,r,g,"#d4cfe34f");
  v.line({x:x+r,y:y+.5},{x:x+w-r,y:y+.5},"#e2daec55");
}
function toggle(v,kind) {
  const open=kind==="gear"?v.battleGearOpen:kind==="more"?v.battleMoreOpen:v.battleSkillsOpen;
  v.battleGearOpen=false;v.battleMoreOpen=false;v.battleSkillsOpen=false;
  if(!open) v[kind==="gear"?"battleGearOpen":kind==="more"?"battleMoreOpen":"battleSkillsOpen"]=true;
  v.game.uiPaused=!!(v.battleGearOpen||v.battleMoreOpen||v.panel||v.itemId||v.dialog);
  if(v.game.uiPaused)v.releaseInputs();
}
export function closeBattleDrawer(v) {
  v.battleGearOpen=false;v.battleMoreOpen=false;
  v.game.uiPaused=!!(v.panel||v.itemId||v.dialog);
}
function guideBattle(v) {
  const g=v.game;
  if(g.mission.finished){g.mode="victory";return;}
  if(g.inCamp&&storyReady(g.profile)){v.open("story");return;}
  const o=g.objective(),target=o.waypoint||o.target;
  if(g.inCamp&&target&&range(target,g.player)<145){v.open("map");return;}
  if(target){g.moveTo(target.x,target.y);return;}
  if(g.mission.farm&&!g.farmRun){v.open("bag");return;}
  g.notify(g.mission.challenge?"守住此处，等待下一波来敌":
    g.stage.type==="survive"?"守住此处，直到历练计时结束":"暂未发现目标，留意下一批来敌");
}
export function drawBattleHud(v) {
  const g=v.game,p=g.profile,c=v.ctx,h=height(v);
  const shade=c.createLinearGradient(0,0,0,180);
  shade.addColorStop(0,"#111b33c0");shade.addColorStop(1,"#19243b00");v.rect(0,0,432,180,0,shade);
  plate(v,15,25,253,68,18);v.circle(47,59,24,"#434865","#d3c9e099");
  if(v.assets.cloudwakeHeroes?.width) {
    c.save();c.beginPath();c.arc(47,59,22,0,Math.PI*2);c.clip();
    c.drawImage(v.assets.cloudwakeHeroes,Math.floor(g.cls.hero/4)*512+86,80,340,340,23,35,48,48);c.restore();
  }
  v.text(g.cls.name,83,43,15,C.ink,"left","600");v.text(REALMS[p.realm],127,44,10,C.muted);
  v.text(`武力 ${g.stats.power.toLocaleString("zh-CN")}`,83,63,12,C.gold);
  v.text(`${Math.ceil(g.player.hp)}/${g.stats.hp}`,249,63,8,C.muted,"right");
  v.bar(83,76,166,5,g.player.hp/g.stats.hp,"#e9aaa0");
  v.bar(83,85,166,3,g.player.stamina/g.stats.stamina,"#b8b2e7");
  // Reserve the native WeChat capsule row on the right.
  v.circle(312,121,22,"#24334adf","#d0c8e45e");v.gearIcon("map",312,121,25);
  v.hotspot("minimap",287,96,50,50,()=>v.open("map"));
  v.button("pause","Ⅱ",360,98,49,46,()=>g.pause(),"secondary");
  if(!g.inCamp&&!g.mission?.finished){
    const hunting=!!p.settings.autoHunt;
    v.button("autoHuntToggle",hunting?"寻怪中":"自动寻怪",295,152,114,34,()=>{
      p.settings.autoHunt=!p.settings.autoHunt;
      if(!p.settings.autoHunt){g.moveTarget=null;g.moveRoute=[];}
      g.saveNow();
      g.notify(p.settings.autoHunt?"已开启自动寻怪":"已关闭自动寻怪");
    },hunting?"selected":"secondary");
  }
  const o=g.objective();plate(v,15,105,270,81,12);
  v.text(o.title,29,128,14,C.ink,"left","600");
  v.wrap(o.detail.match(objectiveToken)||[],29,155,238,13,C.ink,17);
  v.hotspot("questinfo",15,105,270,81,()=>v.open(g.inCamp?"map":"story"));
  v.button("navigate",g.mission.finished?"捷报":"引路",222,108,57,38,()=>guideBattle(v),"secondary");
  const boss=g.enemies.find(e=>e.boss&&e.hp>0);
  if(boss) {
    const guarding=o.guards?.length || g.enemies.filter(e=>e.hp>0&&e.guardFor===boss.id).length;
    plate(v,92,197,248,31,10);
    v.text(guarding ? `护阵未破 · 先斩护阵使 ${guarding} 名` : g.region.boss,216,206,11,C.gold,"center","600");
    v.bar(104,217,224,5,boss.hp/boss.maxHP,guarding ? "#ffe3a0" : "#e5a29a");
    if(!v.battleMoreOpen&&!v.battleGearOpen) {
      const cast=[...g.hazards,...g.projectiles].reduce((next,attack)=>
        attack.bossId===boss.id && attack.delay>0 && (!next||attack.delay<next.delay) ? attack : next,null);
      if(cast) {
        v.rect(94,bossCastY,244,bossCastHeight,9,"#40272def","#ffb296");
        v.text(`首领蓄势 · ${cast.warning}`,216,bossCastY+12,12,"#ffe0cb","center","600");
        v.bar(105,bossCastY+23,222,5,1-cast.delay/cast.originalDelay,"#ffad85");
      }
    }
  } else if(o.escort&&!g.mission.finished){
    const es=o.escort,tone=es.stopped?"#ffad8a":es.attackers.length?"#ff8e80":"#9cecca",
      tag=es.stopped?"离舟停航":es.attackers.length?`受攻×${es.attackers.length}`:"护航前行";
    plate(v,15,192,270,34,10);
    v.text(`全程 ${es.pct}% · 余${es.remainingSteps}步`,27,204,10,C.ink);
    v.text(tag,273,204,10,tone,"right","600");
    v.bar(27,216,246,5,es.ratio,tone);
    const segs=Math.max(1,(g.world.layout.route||[]).length);
    for(let i=1;i<segs;i++)v.rect(27+246*(i/segs),215,1.5,7,0,"#141d31aa");
  }
  const waypoint=o.waypoint||o.target;
  const guard=waypoint?.guardFor&&waypoint.guardFor===boss?.id;
  if(waypoint&&range(waypoint,g.player)>120&&(!boss||guard)) {
    const target=v.pos(waypoint.x,waypoint.y),hero=v.pos(g.player.x,g.player.y),
      a=Math.atan2(target.y-hero.y,target.x-hero.x),x=clamp(target.x,guard?34:28,guard?398:404),
      y=clamp(target.y,guard?guardNameplateMinY+guardNameplateHeight+12:210,h-205),
      warn=o.escort&&(o.escort.stopped||o.escort.attackers.length),
      arrowColor=o.escort?.stopped?"#ffad8a":o.escort?.attackers.length?"#ff8e80":C.gold,
      steps=Math.ceil(range(waypoint,g.player)/40),
      boatOnScreen=o.escort&&target.x>=-8&&target.x<=W+8&&target.y>=0&&target.y<=h;
    c.save();c.translate(x,y);c.rotate(a);c.beginPath();c.moveTo(8,0);c.lineTo(-5,-5);c.lineTo(-2,0);c.lineTo(-5,5);c.closePath();c.fillStyle=arrowColor;c.fill();c.restore();
    if(guard) v.rect(x-30,y+7,60,19,5,"#21273fef","#ffdc8390");
    if(!boatOnScreen)
      v.text(warn?`${o.escort.stopped?"灵舟停":"灵舟受攻"} · ${steps}步`:`${guard?"护阵使 · ":""}${steps}步`,x,y+16,9,arrowColor,"center");
  }
  if(v.battleGearOpen)drawBattleEquipment(v);
  else if(v.battleMoreOpen)drawMore(v);
  else if(v.battleSkillsOpen)drawSkills(v);
  else if(g.active&&!p.movementHintSeen) {
    plate(v,121,h-220,190,36,10);
    v.text("按住空地拖动行走",216,h-202,14,C.ink,"center");
  }
  drawDock(v);
  if(g.inCamp) {
    const near=g.world.objects.find(o=>range(o,g.player)<145);
    if(near&&!v.battleGearOpen&&!v.battleMoreOpen&&!v.battleSkillsOpen)
      v.button("interact",near.type==="forge"?"打开工坊":near.type==="spring"?"灵泉修行":"选择历练",143,h-167,146,37,()=>v.open(near.type==="forge"?"forge":near.type==="spring"?"cultivation":"map"),
        "primary",false,v.hasUpgrade(near.type==="forge"?"workshop":near.type==="spring"?"cultivation":"map"));
  }
  if(!g.profile.settings.pickup&&g.drops.some(d=>range(d,g.player)<100)&&!v.battleGearOpen&&!v.battleMoreOpen)
    v.button("pickup","拾取附近",162,h-180,108,40,()=>g.collectNearby(),"secondary");
  if(g.active&&!g.inCamp&&!v.battleGearOpen&&!v.battleMoreOpen&&!v.battleSkillsOpen) {
    const offer=g.quickEquipOffer();
    if(offer) {
      const {item,gain}=offer,y=battleDockY(v)-89,color=QUALITY[item.tier].color;
      const name=item.name.length>13?item.name.slice(0,12)+"…":item.name;
      plate(v,55,y,322,39,10);
      v.text(`${QUALITY[item.tier].name} · ${name}`,68,y+19,11,color);
      v.button("quickEquip",`装备 +${gain}`,262,y+2,112,35,()=>g.quickEquip(item.uid),"primary",false,true);
    }
  }
}
function drawDock(v) {
  const y=battleDockY(v),g=v.game;plate(v,15,y,402,51,16);
  for(const x of [109,237,344])v.line({x,y:y+15},{x,y:y+37},"#d2cce135");
  v.gearIcon("robe",42,y+25,25);v.text("装备",64,y+25,13,v.battleGearOpen?C.gold:C.ink);
  v.hotspot("battleGearToggle",15,y,94,51,()=>toggle(v,"gear"),false,v.hasUpgrade("bag"));
  v.gearIcon("mind",131,y+25,25);v.text("法诀",151,y+25,13,C.ink);
  v.text(g.profile.settings.autoSkills?"· 自动":"· 手动",183,y+25,10,g.profile.settings.autoSkills?"#b9dccc":C.muted);
  v.hotspot("battleSkillsToggle",109,y,128,51,()=>toggle(v,"skills"));
  v.button("battlePotion",`回春丹 ×${g.profile.potions}`,241,y+4,98,42,()=>g.usePotion(),"secondary",
    !g.active||g.potionCooldown>0);
  v.text("··· 更多",380,y+25,13,v.battleMoreOpen?C.gold:C.ink,"center");
  v.hotspot("battleMoreToggle",344,y,73,51,()=>toggle(v,"more"),false,v.hasUpgrade("more"));
}
export function drawBattleEquipment(v) {
  const y=battleGearY(v),p=v.game.profile;plate(v,13,y,406,282,20);
  v.hotspot("battleDockShield",13,y,406,282,()=>{});
  v.rect(194,y+8,44,3,2,"#aeb6d873");v.heading("随身灵器",30,y+35,19);
  v.text("战斗已暂停",182,y+35,10,C.muted);
  v.button("battleGearClose","收起 ▾",338,y+14,65,44,()=>closeBattleDrawer(v),"secondary");
  v.text("已装备",31,y+61,10,C.muted);
  const recent=p.inventory.filter(a=>!Object.values(p.equipped).includes(a.uid)).slice(-6).reverse();
  for(let row=0;row<2;row++)for(let i=0;i<6;i++){
    const slot=SLOTS[i],item=row?recent[i]:p.inventory.find(a=>a.uid===p.equipped[slot]),x=30+i*62,yy=y+74+row*86,
      color=item?QUALITY[item.tier].color:"#8792ab";
    v.rect(x,yy,56,60,7,item?color+"28":"#19263c99",color+"99");
    if(item||!row)v.gearIcon(item?.slot||slot,x+28,yy+24,35,color,item?{tier:item.tier}:{});
    else v.text("待拾获",x+28,yy+30,9,C.muted,"center");
    if(item||!row)v.text(row?`${item.level}级 · 新`:SLOT_NAMES[slot],x+28,yy+51,9,C.ink,"center");
    if(item){qualityFrame(v,x,yy,56,60,item.tier);if(item.forge)v.text(`+${item.forge}`,x+50,yy+8,8,C.gold,"right");}
    if(item&&v.hasUpgrade(row?"bagItem":"gearItem",item.uid))v.upgradeDot(x+8,yy+8);
    v.hotspot(row?`battleLoot${item?.uid||i}`:`battleGear${slot}`,x,yy,56,60,()=>{v.open("bag");if(item)v.itemId=item.uid;});
  }
  v.text("最近拾获",31,y+148,10,C.muted);
  v.button("battleEquipBest","一键穿戴最优",30,y+238,196,33,()=>v.game.equipBest(),"primary",false,v.hasUpgrade("equipBest"));
  v.button("battleBag","行囊 ›",242,y+238,158,33,()=>v.open("bag"),"secondary",false,v.hasUpgrade("bag"));
}
function drawSkills(v) {
  const g=v.game,y=battleDockY(v)-159;plate(v,13,y,406,149,18);
  v.hotspot("battleSkillsShield",13,y,406,149,()=>{});
  v.heading("法诀",29,y+23,17);
  v.button("autoSkillsOn","自动",125,y+7,73,34,()=>{g.profile.settings.autoSkills=true;g.saveNow();},g.profile.settings.autoSkills?"selected":"secondary");
  v.button("autoSkillsOff","手动",202,y+7,73,34,()=>{g.profile.settings.autoSkills=false;g.saveNow();},!g.profile.settings.autoSkills?"selected":"secondary");
  v.button("battleSkillsClose","收起 ▾",324,y+7,77,34,()=>{v.battleSkillsOpen=false;},"secondary");
  for(let i=0;i<3;i++){
    const sk=g.cls.skills[i],lv=g.profile.skillLevels[g.profile.classId][i];
    v.skillButton(`skill${i}`,sk.name,sk.icon,58+i*96,y+85,23,()=>g.cast(i),g.cooldowns[i],!lv,lv?"":"未领悟");
  }
  v.skillButton("artifact","法宝","charm",352,y+85,23,()=>g.castArtifact(),g.artifactCooldown,!g.profile.growth.artifact,g.profile.growth.artifact?"":"未装备");
}
function drawMore(v) {
  const g=v.game,p=g.profile,y=battleDockY(v)-362;plate(v,13,y,406,352,20);
  v.hotspot("battleMoreShield",13,y,406,352,()=>{});
  v.heading("行旅仙籍",30,y+31,20);v.text(`灵石 ${p.coins} · 玄铁 ${p.ore} · 修为 ${p.cultivation}`,31,y+60,11,C.gold);
  v.button("battleMoreClose","收起 ▾",324,y+10,77,40,()=>closeBattleDrawer(v),"secondary");
  const entries=[["bag","行囊","robe"],["cultivation","修行","mind"],["forge","工坊","forge"],["growth","养成阁","pet"],["progression","进阶阁","flight"],["story","主线","story"],["farming","挂机","coins"],["map","秘境","map"],["settings","设置","charm"]];
  entries.forEach(([id,name,icon],i)=>{const x=29+i%3*128,yy=y+81+Math.floor(i/3)*64;
    v.rect(x,yy,118,56,10,"#23304c99","#c9c5dd38");v.gearIcon(icon,x+25,yy+27,26);v.text(name,x+47,yy+27,12,C.ink);
    v.hotspot(`battleEntry${id}`,x,yy,118,56,()=>v.open(id),false,v.hasUpgrade(id==="forge"?"workshop":id));});
  v.button("recall","保存并归宗",30,y+283,369,43,()=>v.confirm("返回宗门","已拾取物品保留，当前历练需要重试。",()=>{if(!g.returnCamp())v.open("bag");else v.close();}),"secondary");
}
