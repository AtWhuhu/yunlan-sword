import { _decorator, Component, Node, Canvas, Camera, UITransform, Layers, Color, view,
  ResolutionPolicy, assetManager, ImageAsset, Texture2D, Font, AudioClip, AudioSource,
  input, Input, EventTouch, EventKeyboard, KeyCode, Label, Vec2, EffectAsset, resources as nativeResources,
  game as lifecycle, Game as CocosGame, sys, director, Director } from 'cc';
import { Game, AudioMixer, cleanProfile, W, H } from './generated/GameRuntime';
import { resources } from './generated/Resources';
import { UiState } from './game/ui/model/state.js';
import { BattleHud } from './game/ui/BattleHud';
import { MenuLayer } from './game/ui/MenuLayer';
import { UpgradeOverlay } from './game/ui/UpgradeOverlay';
import { pointerDown, pointerMove, pointerUp, pointerCancel } from './game/ui/model/input.js';
import { boonDraftActive, upgradeModel } from './game/ui/model/hud.js';
import { readSave, writeSave } from './native/SaveBridge.js';
import { BattleLayer } from './game/battle/BattleLayer';
const { ccclass } = _decorator;
const wxPlatform=()=> (globalThis as any).wx;
function load<T>(bundle:any,path:string,type:any):Promise<T> {
  return new Promise((resolve,reject)=>bundle.load(path,type,(error:any,asset:T)=>error?reject(error):resolve(asset)));
}
function loadBundle(name:string):Promise<any> {
  return new Promise((resolve,reject)=>assetManager.loadBundle(name,(error,bundle)=>error?reject(error):resolve(bundle)));
}
@ccclass('YunlanBootstrap')
export class YunlanBootstrap extends Component {
  private simulation:any;
  private quality={lowQuality:false,slowFrames:0,pin:false};
  private battle:BattleLayer|null=null;
  private mixer:any;
  private ready=false;
  private resumed=false;
  private storageFailed=false;
  private viewportHeight=H;
  private uiVm:any=null;
  private uiLayer:BattleHud|null=null;
  private menuLayer:MenuLayer|null=null;
  private upgradeOverlay:UpgradeOverlay|null=null;
  private uiRoot:Node|null=null;
  private camera:Camera|null=null;
  private fitDraftPerspective() {
    if(this.camera)this.camera.fov=2*Math.atan(this.viewportHeight/2000)*180/Math.PI;
  }
  private clips=new Map<string,AudioClip>();
  private audioNodes:Node[]=[];
  private assets:any={error:false,headingFont:'Cloudwake Serif'};
  private loading:Label|null=null;
  private touchLocation=new Vec2();
  private motionListening=false;
  private motionHidden=false;
  private motionOrigin: { beta:number; gamma:number } | null=null;
  private motionTilt: { x:number; y:number } | null=null;
  private frameMs:number[]=[];
  private fullMs:number[]=[];
  private frameStart=0;
  private gates={battle:true,hud:true,menu:true};
  async onLoad() {
    this.createDisplay();this.bindInput();
    try {
      const bundles=Object.fromEntries(await Promise.all(['world','characters','sound'].map(async name=>[name,await loadBundle(name)])));
      await Promise.all(Object.entries(resources).map(async ([key,res])=>{
        const image=await load<ImageAsset>(bundles[res.bundle],res.path,ImageAsset),texture=new Texture2D();texture.image=image;
        this.assets[key]={texture,width:image.width,height:image.height};
      }));
      const [sans,serif,lighting,sway,vfxFlow]=await Promise.all([
        load<Font>(bundles.characters,'sans',Font),load<Font>(bundles.characters,'serif',Font),
        load<EffectAsset>(nativeResources,'battle-lighting',EffectAsset).catch(()=>undefined),
        load<EffectAsset>(nativeResources,'actor-sway',EffectAsset).catch(()=>undefined),
        load<EffectAsset>(nativeResources,'vfx-flow',EffectAsset).catch(()=>undefined),
      ]);
      await new Promise<void>((resolve,reject)=>bundles.sound.loadDir('',AudioClip,(error:any,clips:AudioClip[])=>{
        if(error){reject(error);return;}for(const clip of clips)this.clips.set(clip.name,clip);resolve();
      }));
      let saved=null;
      try{saved=readSave(sys.localStorage,wxPlatform());}catch{this.storageFailed=true;}
      this.simulation=new (Game as any)(saved);
      this.simulation.allowAutoHunt=false;
      this.mixer=new (AudioMixer as any)(()=>this.createAudio(),()=>this.simulation.profile?.settings||{},'');
      // Native retained-mode battlefield below the retained-mode UI layer.
      const canvasNode=(this.node.getChildByName('Game Canvas'))!;
      this.battle=new BattleLayer(canvasNode,this.assets,sans,{lighting,sway,vfxFlow});
      this.uiVm=new (UiState as any)(this.simulation,{touch:true,viewportHeight:this.viewportHeight});
      this.uiVm.ready=()=>this.ready;
      this.uiVm.assets=this.assets;
      // Design-surface origin: top-left, y-down, 0..432 x 0..viewportHeight.
      this.uiRoot=new Node('native-ui');this.uiRoot.layer=Layers.Enum.UI_2D;
      this.uiRoot.addComponent(UITransform);this.uiRoot.parent=canvasNode;
      this.uiLayer=new BattleHud(this.uiRoot,this.assets,{sans,serif},this.uiVm,this.battle.textures);
      this.menuLayer=new MenuLayer(this.uiRoot,this.assets,{sans,serif},this.uiVm,this.battle.textures,(this.uiLayer as any).skin);
      this.upgradeOverlay=new UpgradeOverlay(this.uiRoot,(this.uiLayer as any).skin,{sans,serif},this.assets,this.battle.textures);
      
      this.resize();this.ready=true;this.loading?.node.destroy();this.loading=null;
      if(this.storageFailed)this.simulation.notify('本机存档读取失败，请导入备份');
      (globalThis as any).__YUNLAN_COCOS__={version:'1.0.0-cocos',creator:'3.8.8',backend:'native-nodes',
        debug:{game:this.simulation,screen:this.uiVm,battle:this.battle,ui:this.uiRoot,uiVm:this.uiVm,uiLayer:this.uiLayer,menuLayer:this.menuLayer,quality:this.quality,stats:()=>this.debugStats(),
          gates:this.gates,sceneStats:()=>this.sceneStats()}};
      director.on(Director.EVENT_AFTER_DRAW,()=>{
        const ms=performance.now()-this.frameStart;
        this.fullMs.push(ms);if(this.fullMs.length>240)this.fullMs.shift();
      },this);
    } catch(error) {
      console.error('Creator resources failed to load',error);
      this.showLoadError();
    }
  }
  private createDisplay() {
    const canvasNode=new Node('Game Canvas');canvasNode.layer=Layers.Enum.UI_2D;canvasNode.parent=this.node;
    canvasNode.addComponent(UITransform);const canvas=canvasNode.addComponent(Canvas);
    const cameraNode=new Node('UI Camera');cameraNode.parent=this.node;cameraNode.setPosition(0,0,1000);
    this.camera=cameraNode.addComponent(Camera);this.camera.projection=Camera.ProjectionType.ORTHO;
    this.camera.near=0.1;this.camera.far=2000;this.camera.visibility=Layers.Enum.UI_2D;
    this.camera.clearColor=new Color(255,241,207,255);canvas.cameraComponent=this.camera;
    const loadingNode=new Node('Loading');loadingNode.layer=Layers.Enum.UI_2D;loadingNode.parent=canvasNode;
    loadingNode.addComponent(UITransform);this.loading=loadingNode.addComponent(Label);
    this.loading.string='山门启卷…';this.loading.fontSize=24;this.loading.color=new Color(151,80,30,255);
    view.resizeWithBrowserSize(true);this.resize();
  }
  private resize=()=>{
    const size=view.getFrameSize();
    this.viewportHeight=Math.max(H,size.height/Math.max(1,size.width)*W);
    view.setDesignResolutionSize(W,this.viewportHeight,ResolutionPolicy.SHOW_ALL);
    if(this.camera)this.camera.orthoHeight=this.viewportHeight/2;
    this.fitDraftPerspective();
    this.uiRoot?.setPosition(-W/2,this.viewportHeight/2,0);
    if(this.uiVm){
      const wx=wxPlatform(),info=wx?.getWindowInfo?.()??wx?.getSystemInfoSync?.(),windowHeight=info?.windowHeight;
      const capsule=wx?.getMenuButtonBoundingClientRect?.();
      this.uiVm.topPad=windowHeight&&capsule?.bottom?
        Math.max(0,Math.min(this.viewportHeight-H,capsule.bottom*this.viewportHeight/windowHeight+4-22)):0;
      this.uiVm.bottomPad=windowHeight&&info?.safeArea
        ? Math.max(0,(windowHeight+(info.screenTop || 0)-info.safeArea.bottom)*this.viewportHeight/windowHeight)
        : 0;
      this.uiVm.viewportHeight=this.viewportHeight;this.simulation.viewportHeight=this.viewportHeight;this.uiVm.releaseInputs();
    }
  };
  private touch=(e:EventTouch,phase:string)=>{
    if(!this.ready)return;
    const p=e.getUILocation(this.touchLocation),y=this.viewportHeight-p.y,id=e.getID();
    const t=this.uiVm;if(!t)return;
    if(phase==='start'){this.mixer.unlock();this.mixer.resume();pointerDown(t,id,p.x,y);}
    else if(phase==='move')pointerMove(t,id,p.x,y);
    else if(phase==='cancel')pointerCancel(t,id);
    else pointerUp(t,id);
    if(phase!=='move')this.events();
  };
  private touchStart=(e:EventTouch)=>this.touch(e,'start');
  private touchMove=(e:EventTouch)=>this.touch(e,'move');
  private touchEnd=(e:EventTouch)=>this.touch(e,'end');
  private touchCancel=(e:EventTouch)=>this.touch(e,'cancel');
  private key=(e:EventKeyboard,down:boolean)=>{
    if(!this.ready)return;
    const name=(KeyCode as any)[e.keyCode];
    const code=/^[A-Z]$/.test(name)?'Key'+name:/^DIGIT_\d$/.test(name)?'Digit'+name.slice(-1):
      ({ARROW_UP:'ArrowUp',ARROW_DOWN:'ArrowDown',ARROW_LEFT:'ArrowLeft',ARROW_RIGHT:'ArrowRight',SPACE:'Space',ENTER:'Enter',ESCAPE:'Escape'} as any)[name];
    if(code){if(down){this.mixer.unlock();this.mixer.resume();}this.uiVm?.key(code,down);this.events();}
  };
  private keyDown=(e:EventKeyboard)=>this.key(e,true);
  private keyUp=(e:EventKeyboard)=>this.key(e,false);
  private deviceTilt=({beta,gamma}:{beta:number;gamma:number})=>{
    if(!this.motionListening||!Number.isFinite(beta)||!Number.isFinite(gamma))return;
    const origin=this.motionOrigin??={beta,gamma};
    const clamp=(v:number)=>Math.max(0,Math.min(1,v));
    const delta=(a:number,b:number)=>((a-b+540)%360)-180;
    const tilt=this.motionTilt??={x:.5,y:.5};
    tilt.x=clamp(.5+delta(gamma,origin.gamma)/45);tilt.y=clamp(.5+delta(beta,origin.beta)/45);
  };
  private resetMotion=()=>{this.motionOrigin=null;this.motionTilt=null;};
  private syncBoonMotion(active:boolean) {
    const wx=wxPlatform();
    if(!wx?.startDeviceMotionListening||!wx?.stopDeviceMotionListening||!wx?.onDeviceMotionChange||!wx?.offDeviceMotionChange)return;
    if(active===this.motionListening)return;
    this.motionListening=active;this.resetMotion();
    if(active){
      wx.onDeviceMotionChange(this.deviceTilt);
      if(wx.offDeviceOrientationChange)wx.onDeviceOrientationChange?.(this.resetMotion);
      wx.startDeviceMotionListening({interval:'game'});
    }else{
      wx.offDeviceMotionChange(this.deviceTilt);
      wx.offDeviceOrientationChange?.(this.resetMotion);
      wx.stopDeviceMotionListening();
    }
  }
  private hide=()=>{if(!this.ready)return;this.motionHidden=true;this.syncBoonMotion(false);this.uiVm?.releaseInputs();if(this.simulation.mode==='playing'&&!this.simulation.paused)this.simulation.pause();this.persist();this.mixer.suspend();};
  private show=()=>{if(this.ready){this.motionHidden=false;this.resumed=true;this.mixer.resume();}};
  private bindInput() {
    input.on(Input.EventType.TOUCH_START,this.touchStart,this);input.on(Input.EventType.TOUCH_MOVE,this.touchMove,this);
    input.on(Input.EventType.TOUCH_END,this.touchEnd,this);input.on(Input.EventType.TOUCH_CANCEL,this.touchCancel,this);
    // Creator 3.8.8 already synthesizes touch events for desktop mouse input.
    // Registering mouse-down too would execute every UI action twice.
    input.on(Input.EventType.KEY_DOWN,this.keyDown,this);input.on(Input.EventType.KEY_UP,this.keyUp,this);
    view.on('canvas-resize',this.resize,this);
    lifecycle.on(CocosGame.EVENT_HIDE,this.hide,this);lifecycle.on(CocosGame.EVENT_SHOW,this.show,this);
  }
  private persist() {
    if(!this.simulation?.profile)return;
    try{writeSave(sys.localStorage,this.simulation.toSave());this.storageFailed=false;}
    catch{if(!this.storageFailed)this.simulation.notify('无法写入本机存档，请导出进度');this.storageFailed=true;}
  }
  private createAudio() {
    const node=new Node('Game Audio');node.parent=this.node;this.audioNodes.push(node);
    const source=node.addComponent(AudioSource);source.playOnAwake=false;
    const wrapper:any={pause:()=>source.pause(),play:()=>{if(source.loop){if(!source.playing)source.play();}else{if(source.playing)source.stop();source.play();}},seek:(seconds:number)=>source.currentTime=seconds};
    Object.defineProperties(wrapper,{
      src:{set:(name:string)=>{source.clip=this.clips.get(name.replace(/^.*\//,'').replace(/\.mp3$/,''))||null;}},
      loop:{get:()=>source.loop,set:(v:boolean)=>source.loop=v},volume:{get:()=>source.volume,set:(v:number)=>source.volume=v},
      currentTime:{get:()=>source.currentTime,set:(v:number)=>source.currentTime=v},
    });
    return wrapper;
  }
  private events() {
    for(const event of this.simulation.events.splice(0)){
      if(event.type==='save')this.persist();else if(event.type==='export')this.exportSave();else if(event.type==='import')this.importSave();
      this.mixer.event(event);
    }
  }
  private exportSave() {
    const data=JSON.stringify(this.simulation.toSave(),null,2),wx=wxPlatform();
    if(wx){
      wx.setClipboardData?.({data,success:()=>this.simulation.notify('存档已复制，可粘贴到安全位置备份'),fail:()=>this.simulation.notify('存档导出失败，请稍后重试')});return;
    }
    const url=URL.createObjectURL(new Blob([data],{type:'application/json'})),a=document.createElement('a');
    a.href=url;a.download='云岚剑记-修行存档.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  private acceptSave(data:string) {
    try{
      if(data.length>1024*1024)throw Error('Large save');
      const profile=cleanProfile(JSON.parse(data));if(!profile)throw Error('Invalid save');
      this.uiVm.confirm('导入存档','以所选存档替换本机进度，确认前可先取消并导出当前存档。',()=>{
        this.simulation.loadProfile(profile);this.uiVm.close();this.mixer.scene('camp');this.persist();
        this.simulation.notify('存档导入成功，点击继续历练');
      });
    }catch{this.simulation.notify('无法识别这个存档文件');}
  }
  private importSave() {
    const wx=wxPlatform();
    if(wx){wx.getClipboardData?.({success:(result:any)=>this.acceptSave(result.data),fail:()=>this.simulation.notify('存档读取失败')});return;}
    const picker=document.createElement('input');picker.type='file';picker.accept='.json,application/json';
    picker.style.display='none';document.body.appendChild(picker);
    picker.onchange=async()=>{const file=picker.files?.[0];picker.remove();if(file&&file.size<=1024*1024)this.acceptSave(await file.text());};
    picker.addEventListener('cancel',()=>picker.remove(),{once:true});picker.click();
  }
  private showLoadError() {
    // No gameplay starts with a partially loaded art/audio pack.
    if(this.loading)this.loading.string='载入失败，请重新打开';
    const wx=wxPlatform();if(wx)wx.showModal?.({title:'载入失败',content:'请检查网络后重新打开小游戏',showCancel:false});
  }
  private debugStats() {
    const samples=this.frameMs,sorted=[...samples].sort((a,b)=>a-b);
    const full=this.fullMs,fsorted=[...full].sort((a,b)=>a-b);
    let nodes=0;const count=(node:Node)=>{nodes++;for(const child of node.children)count(child);};
    if(this.node)count(this.node);
    return {
      drawCalls:director.root?.device.numDrawCalls??0,
      frameMs:samples.length?samples.reduce((a,b)=>a+b,0)/samples.length:0,
      frameP95:sorted.length?sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.95))]:0,
      frameFull:full.length?full.reduce((a,b)=>a+b,0)/full.length:0,
      frameFullP95:fsorted.length?fsorted[Math.min(fsorted.length-1,Math.floor(fsorted.length*.95))]:0,
      nodes,
    };
  }
  update(dt:number) {
    if(!this.ready)return;
    const start=performance.now();
    const battling=this.simulation.active&&!this.simulation.inCamp;
    if(battling&&!this.resumed){const q=this.quality;
      if(!q.pin)q.slowFrames=dt>1/29?q.slowFrames+1:Math.max(0,q.slowFrames-1);
      if(q.slowFrames>=60)q.lowQuality=true;}
    this.resumed=false;
    this.simulation.update(Math.min(.05,dt));
    // The battlefield stays drawn under the victory/defeat scroll so the result shade shows the cleared arena.
    const mode=this.simulation.mode,worldOn=(mode==='playing'||mode==='victory'||mode==='dead')&&!this.simulation.inCamp&&!this.uiVm?.panel&&this.gates.battle;
    const battle=this.battle;
    if(battle){battle.clipNode.active=worldOn;if(worldOn)battle.sync(this.simulation,this.viewportHeight,dt,this.quality.lowQuality);}
    if(this.uiVm){
      this.uiVm.viewportHeight=this.viewportHeight;
      const draft=this.gates.hud&&boonDraftActive(this.simulation,this.uiVm);
      this.syncBoonMotion(!this.motionHidden&&draft);
      if(this.camera){
        const projection=draft&&!this.quality.lowQuality?Camera.ProjectionType.PERSPECTIVE:Camera.ProjectionType.ORTHO;
        if(this.camera.projection!==projection)this.camera.projection=projection;
      }
      if(this.uiLayer){this.uiLayer.enabled=this.gates.hud;this.uiLayer.update(Math.min(.05,dt),this.quality.lowQuality,this.motionTilt);}
      if(this.menuLayer){this.menuLayer.enabled=this.gates.menu;this.menuLayer.update();}
      if(this.upgradeOverlay){this.upgradeOverlay.update(upgradeModel(this.simulation),this.simulation.visualTime,this.viewportHeight,this.uiVm.topPad);}
    }
    this.events();
    this.frameMs.push(performance.now()-start);
    if(this.frameMs.length>240)this.frameMs.shift();
  }
  // Per-frame renderable census for drawcall attribution (probe/debug only).
  // Walks the scene in sibling order and estimates batches by counting
  // texture/material transitions between consecutive leaves — the same rule
  // Cocos' 2D batcher applies.
  private sceneStats() {
    const texIds=new Map<object,number>(),matIds=new Map<object,number>();
    const texId=(o:any)=>{if(!o)return 0;if(!texIds.has(o))texIds.set(o,texIds.size+1);return texIds.get(o)};
    const matId=(o:any)=>{if(!o)return 0;if(!matIds.has(o))matIds.set(o,matIds.size+1);return matIds.get(o)};
    const leaves:any[]=[];
    const counts:any={labels:{},graphics:0,masks:0,particles:0};
    const walk=(node:Node,rootName:string,depth:number,deep:string)=>{
      const rn=depth===3?node.name:rootName;
      if(depth===5)deep=node.name;
      if(!node.activeInHierarchy)return;
      const sprite=node.getComponent('cc.Sprite') as any;
      const label=node.getComponent('cc.Label') as any;
      const graphics=node.getComponent('cc.Graphics');
      const mask=node.getComponent('cc.Mask');
      const ps=node.getComponent('cc.ParticleSystem2D') as any;
      const r2=deep||rn;
      if(mask&&mask.enabledInHierarchy){counts.masks++;leaves.push({r:r2,k:'m',t:'mask',m:'mask'});}
      if(ps&&ps.enabledInHierarchy)counts.particles++;
      if(graphics&&graphics.enabledInHierarchy)leaves.push({r:r2,k:'g',t:'gfx',m:matId((graphics as any).getMaterial(0))});
      if(ps&&ps.enabledInHierarchy&&ps.spriteFrame)leaves.push({r:r2,k:'p',t:texId(ps.spriteFrame.texture),m:matId(ps.getMaterial(0))});
      if(label&&label.enabledInHierarchy&&label.string){
        const key=[label.font?.name||'sys',label.fontSize,label.isBold?1:0,label.cacheMode,label.enableOutline?1:0].join('|');
        counts.labels[key]=(counts.labels[key]||0)+1;
        leaves.push({r:r2,k:'l',t:'labf:'+texId(label.font||'sys'),m:matId(label.getMaterial(0)),n:node.name});
      } else if(sprite&&sprite.enabledInHierarchy&&sprite.spriteFrame){
        leaves.push({r:r2,k:'s',t:texId(sprite.spriteFrame.texture),m:matId(sprite.customMaterial||sprite.getMaterial(0)),n:node.name});
      }
      for(const child of node.children)walk(child,rn,depth+1,deep);
    };
    const scene=director.getScene();
    if(scene)for(const child of scene.children)walk(child,'',0,'');
    let batches=0,prev='';
    const perRoot:any={};
    for(const leaf of leaves){
      const key=leaf.t+':'+leaf.m;
      if(key!==prev){batches++;prev=key;}
      const r=perRoot[leaf.r]||(perRoot[leaf.r]={leaves:0,batches:0,prev:''});
      r.leaves++;
      if(key!==r.prev){r.batches++;r.prev=key;}
      delete (r as any).prev;
    }
    return {batches,leaves:leaves.length,textures:texIds.size,materials:matIds.size,
      masks:counts.masks,graphics:counts.graphics,particles:counts.particles,
      labels:counts.labels,perRoot,seq:leaves.map(l=>l.r+'/'+l.k+l.t+'m'+l.m)};
  }
  onDestroy() {
    this.syncBoonMotion(false);this.uiLayer?.dispose();
    this.persist();
    input.off(Input.EventType.TOUCH_START,this.touchStart,this);input.off(Input.EventType.TOUCH_MOVE,this.touchMove,this);
    input.off(Input.EventType.TOUCH_END,this.touchEnd,this);input.off(Input.EventType.TOUCH_CANCEL,this.touchCancel,this);
    input.off(Input.EventType.KEY_DOWN,this.keyDown,this);input.off(Input.EventType.KEY_UP,this.keyUp,this);
    view.off('canvas-resize',this.resize,this);lifecycle.off(CocosGame.EVENT_HIDE,this.hide,this);lifecycle.off(CocosGame.EVENT_SHOW,this.show,this);
    for(const node of this.audioNodes)node.destroy();
    for(const asset of Object.values(this.assets) as any[])if(asset?.texture){asset.frame?.destroy();asset.texture.destroy();}
  }
}
