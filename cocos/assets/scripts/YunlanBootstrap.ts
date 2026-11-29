import { _decorator, Component, Node, Canvas, Camera, UITransform, Layers, Color, view,
  ResolutionPolicy, assetManager, ImageAsset, Texture2D, Font, AudioClip, AudioSource,
  input, Input, EventTouch, EventKeyboard, KeyCode, Label, Vec2, EffectAsset, resources as nativeResources,
  game as lifecycle, Game as CocosGame, sys } from 'cc';
import { Game, View, AudioMixer, cleanProfile, portraitPoint, W, H } from './generated/GameRuntime';
import { resources } from './generated/Resources';
import { DrawContext, point } from './native/DrawContext.js';
import { readSave, writeSave } from './native/SaveBridge.js';
import { CocosRenderer } from './native/CocosRenderer';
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
  private screen:any;
  private renderer:CocosRenderer|null=null;
  private mixer:any;
  private ready=false;
  private resumed=false;
  private storageFailed=false;
  private viewportHeight=H;
  private displayRoot:Node|null=null;
  private camera:Camera|null=null;
  private clips=new Map<string,AudioClip>();
  private audioNodes:Node[]=[];
  private assets:any={error:false,headingFont:'Cloudwake Serif'};
  private loading:Label|null=null;
  private touchLocation=new Vec2();
  async onLoad() {
    this.createDisplay();this.bindInput();
    try {
      const bundles=Object.fromEntries(await Promise.all(['world','characters','sound'].map(async name=>[name,await loadBundle(name)])));
      await Promise.all(Object.entries(resources).map(async ([key,res])=>{
        const image=await load<ImageAsset>(bundles[res.bundle],res.path,ImageAsset),texture=new Texture2D();texture.image=image;
        this.assets[key]={texture,width:image.width,height:image.height};
      }));
      const [sans,serif,lighting]=await Promise.all([
        load<Font>(bundles.characters,'sans',Font),load<Font>(bundles.characters,'serif',Font),
        load<EffectAsset>(nativeResources,'battle-lighting',EffectAsset).catch(()=>undefined),
      ]);
      await new Promise<void>((resolve,reject)=>bundles.sound.loadDir('',AudioClip,(error:any,clips:AudioClip[])=>{
        if(error){reject(error);return;}for(const clip of clips)this.clips.set(clip.name,clip);resolve();
      }));
      this.renderer=new CocosRenderer(this.displayRoot!,sans,serif,lighting,this.assets.terrain);
      const context=new DrawContext(this.renderer,this.renderer.lightingEnabled);
      this.assets.portraitMotion={draw:(ctx:any,image:any,index:number,x:number,bottom:number,height:number,time:number,alpha=1)=>{
        if(!image?.width)return false;
        // The original painted pixels, deformed by the same local idle rig.
        // 128 ordinary Cocos Sprite quads batch together; no offscreen Canvas.
        for(let row=0;row<16;row++)for(let col=0;col<8;col++){
          const sx=col*64,sy=row*64;
          const points=[[sx,sy],[sx+64,sy],[sx,sy+64],[sx+64,sy+64]].map(([px,py])=>{
            const p=portraitPoint(index,px,py,Math.floor(time*24)/24);
            return point(ctx.state.matrix,x-height/4+p.x/512*height/2,bottom-height*.94+p.y/1024*height);
          });
          this.renderer!.emit({kind:'image',image,source:{x:index*512+sx,y:sy,w:64,h:64},points,
            alpha:ctx.globalAlpha*alpha,blend:ctx.globalCompositeOperation,clips:ctx.state.clips});
        }
        return true;
      }};
      let saved=null;
      try{saved=readSave(sys.localStorage,wxPlatform());}catch{this.storageFailed=true;}
      this.simulation=new (Game as any)(saved);
      // This logical drawing surface is not a DOM or WeChat Canvas. The native
      // renderer consumes every instruction through Cocos' normal render loop.
      this.screen=new (View as any)({getContext:()=>context},this.simulation,this.assets);
      this.screen.touch=true;
      this.mixer=new (AudioMixer as any)(()=>this.createAudio(),()=>this.simulation.profile?.settings||{},'');
      this.resize();this.ready=true;this.loading?.node.destroy();this.loading=null;
      if(this.storageFailed)this.simulation.notify('本机存档读取失败，请导入备份');
      // Deliberately separate from the legacy preview marker.
      (globalThis as any).__YUNLAN_COCOS__={version:'0.9.0-cocos',creator:'3.8.8',backend:'native-nodes'};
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
    this.camera.clearColor=new Color(23,30,52,255);canvas.cameraComponent=this.camera;
    this.displayRoot=new Node('Approved Interface');this.displayRoot.layer=Layers.Enum.UI_2D;
    this.displayRoot.addComponent(UITransform);this.displayRoot.parent=canvasNode;
    const loadingNode=new Node('Loading');loadingNode.layer=Layers.Enum.UI_2D;loadingNode.parent=canvasNode;
    loadingNode.addComponent(UITransform);this.loading=loadingNode.addComponent(Label);
    this.loading.string='山门启卷…';this.loading.fontSize=24;this.loading.color=new Color(239,176,155,255);
    view.resizeWithBrowserSize(true);this.resize();
  }
  private resize=()=>{
    const size=view.getFrameSize();
    this.viewportHeight=Math.max(H,size.height/Math.max(1,size.width)*W);
    view.setDesignResolutionSize(W,this.viewportHeight,ResolutionPolicy.SHOW_ALL);
    if(this.camera)this.camera.orthoHeight=this.viewportHeight/2;
    this.displayRoot?.setPosition(-W/2,this.viewportHeight/2,0);
    if(this.screen){
      const wx=wxPlatform(),windowHeight=(wx?.getWindowInfo?.()??wx?.getSystemInfoSync?.())?.windowHeight;
      const capsule=wx?.getMenuButtonBoundingClientRect?.();
      this.screen.topPad=windowHeight&&capsule?.bottom?
        Math.max(0,Math.min(this.viewportHeight-H,capsule.bottom*this.viewportHeight/windowHeight+4-22)):0;
      this.screen.viewportHeight=this.viewportHeight;this.simulation.viewportHeight=this.viewportHeight;this.screen.releaseInputs();
    }
  };
  private touch=(e:EventTouch,phase:string)=>{
    if(!this.ready)return;
    const p=e.getUILocation(this.touchLocation),y=this.viewportHeight-p.y,id=e.getID();
    if(phase==='start'){this.mixer.unlock();this.mixer.resume();this.screen.pointerDown(id,p.x,y);}
    else if(phase==='move')this.screen.pointerMove(id,p.x,y);
    else if(phase==='cancel')this.screen.pointerCancel(id);
    else this.screen.pointerUp(id);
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
    if(code){if(down){this.mixer.unlock();this.mixer.resume();}this.screen.key(code,down);this.events();}
  };
  private keyDown=(e:EventKeyboard)=>this.key(e,true);
  private keyUp=(e:EventKeyboard)=>this.key(e,false);
  private hide=()=>{if(!this.ready)return;this.screen.releaseInputs();if(this.simulation.mode==='playing'&&!this.simulation.paused)this.simulation.pause();this.persist();this.mixer.suspend();};
  private show=()=>{if(this.ready){this.resumed=true;this.mixer.resume();}};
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
    const wrapper:any={pause:()=>source.pause(),play:()=>{if(!source.playing)source.play();},seek:(seconds:number)=>source.currentTime=seconds};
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
      this.screen.confirm('导入存档','以所选存档替换本机进度，确认前可先取消并导出当前存档。',()=>{
        this.simulation.loadProfile(profile);this.screen.close();this.mixer.scene('camp');this.persist();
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
  update(dt:number) {
    if(!this.ready)return;
    this.renderer!.trackPerformance(dt,this.simulation.active&&!this.simulation.inCamp,this.resumed);
    this.resumed=false;
    this.simulation.update(Math.min(.05,dt));this.screen.draw();this.renderer!.endFrame();this.events();
  }
  onDestroy() {
    this.persist();
    input.off(Input.EventType.TOUCH_START,this.touchStart,this);input.off(Input.EventType.TOUCH_MOVE,this.touchMove,this);
    input.off(Input.EventType.TOUCH_END,this.touchEnd,this);input.off(Input.EventType.TOUCH_CANCEL,this.touchCancel,this);
    input.off(Input.EventType.KEY_DOWN,this.keyDown,this);input.off(Input.EventType.KEY_UP,this.keyUp,this);
    view.off('canvas-resize',this.resize,this);lifecycle.off(CocosGame.EVENT_HIDE,this.hide,this);lifecycle.off(CocosGame.EVENT_SHOW,this.show,this);
    this.renderer?.destroy();for(const node of this.audioNodes)node.destroy();
    for(const asset of Object.values(this.assets) as any[])if(asset?.texture){asset.frame?.destroy();asset.texture.destroy();}
  }
}
