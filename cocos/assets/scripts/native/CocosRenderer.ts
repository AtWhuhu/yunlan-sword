import { _decorator, Node, Sprite, SpriteFrame, Texture2D, Color, Graphics,
  Label, UITransform, Mask, Layers, Font, EffectAsset, Material, Vec4, gfx } from 'cc';
import { Gradient, rgba, sampleGradient } from './DrawContext.js';
import { SUN } from './BattleLighting.js';
const { ccclass } = _decorator;
type P = {x:number,y:number};
type Image = {width:number,height:number,texture:Texture2D,frame?:SpriteFrame};

// Four-vertex UI assembler, using Creator 3.8.8's RenderData/IBatcher protocol.
// No monkey-patching of the engine's private simple-assembler methods: those
// may be renamed by a production engine build. Cocos owns materials/batching.
const QUAD_INDICES=[0,1,2,1,3,2];
@ccclass('YunlanQuadSprite')
export class QuadSprite extends Sprite {
  corners:P[]=[];
  source={x:0,y:0,w:1,h:1};
  imageSize={width:1,height:1};
  private nativeAssembler:any;
  protected _flushAssembler() {
    if(!this.nativeAssembler) {
      this.nativeAssembler={
        createData(sprite:QuadSprite){
          const rd=sprite.requestRenderData();rd.dataLength=4;rd.resize(4,6);rd.chunk.setIndexBuffer(QUAD_INDICES);return rd;
        },
        updateRenderData(sprite:QuadSprite){
          const rd=sprite.renderData,frame=sprite.spriteFrame;
          if(!rd||!frame)return;
          if(sprite.corners.length===4)[2,3,0,1].forEach((j,i)=>{
            rd.data[i].x=sprite.corners[j].x;rd.data[i].y=-sprite.corners[j].y;
          });
          this.updateUVs(sprite);this.updateColor(sprite);rd.updateRenderData(sprite,frame);
        },
        updateUVs(sprite:QuadSprite){
          const rd=sprite.renderData;if(!rd)return;
          const s=sprite.source,im=sprite.imageSize,
            uv=[s.x/im.width,(s.y+s.h)/im.height,(s.x+s.w)/im.width,(s.y+s.h)/im.height,
              s.x/im.width,s.y/im.height,(s.x+s.w)/im.width,s.y/im.height];
          for(let i=0;i<4;i++){rd.chunk.vb[i*rd.floatStride+3]=uv[i*2];rd.chunk.vb[i*rd.floatStride+4]=uv[i*2+1];}
        },
        updateColor(sprite:QuadSprite){
          const rd=sprite.renderData;if(!rd)return;
          const c=sprite.color;
          for(let i=0;i<4;i++)rd.chunk.vb.set([c.r/255,c.g/255,c.b/255,c.a/255],i*rd.floatStride+5);
        },
        fillBuffers(sprite:QuadSprite){
          const rd=sprite.renderData;if(!rd)return;
          const chunk=rd.chunk,m=sprite.node.worldMatrix;
          for(let i=0;i<4;i++){
            const p=rd.data[i],x=p.x,y=p.y,offset=i*rd.floatStride;
            chunk.vb[offset]=m.m00*x+m.m04*y+m.m12;
            chunk.vb[offset+1]=m.m01*x+m.m05*y+m.m13;
            chunk.vb[offset+2]=m.m02*x+m.m06*y+m.m14;
          }
          const buffer=chunk.meshBuffer,start=buffer.indexOffset;
          for(let i=0;i<6;i++)buffer.iData[start+i]=chunk.vertexOffset+QUAD_INDICES[i];
          buffer.indexOffset+=6;rd.vertDirty=false;
        },
      };
    }
    this._assembler=this.nativeAssembler;
    if(!this.renderData) {
      const rd=this.nativeAssembler.createData(this);
      this._renderData=rd;rd.material=this.getRenderMaterial(0);
      this.markForUpdateRenderData();
      this.nativeAssembler.updateUVs(this);
      this.nativeAssembler.updateColor(this);
    }
  }
  setGeometry(points:P[],source:any,image:Image) {
    this.corners=points;this.source=source;this.imageSize=image;
    this.sizeMode=Sprite.SizeMode.CUSTOM;
    if(!image.frame){image.frame=new SpriteFrame();image.frame.texture=image.texture;image.frame.packable=false;}
    if(this.spriteFrame!==image.frame)this.spriteFrame=image.frame;
    if(this.renderData)this.renderData.vertDirty=true;
    this.markForUpdateRenderData();
  }
}
type Entry={node:Node,comp:any,used:number};
function color(value:any,alpha=1) {
  const c=rgba(value);
  return new Color(c[0],c[1],c[2],Math.round(c[3]*Math.max(0,Math.min(1,alpha))));
}
function bounds(paths:any[]) {
  let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;
  for(const path of paths)for(const p of path.points){x=Math.min(x,p.x);y=Math.min(y,p.y);r=Math.max(r,p.x);b=Math.max(b,p.y);}
  return {x,y,w:r-x,h:b-y};
}
function trace(g:Graphics,paths:any[]) {
  for(const p of paths){
    if(!p.points.length)continue;
    g.moveTo(p.points[0].x,-p.points[0].y);
    for(let i=1;i<p.points.length;i++)g.lineTo(p.points[i].x,-p.points[i].y);
    if(p.closed)g.close();
  }
}
function blend(comp:any,additive:boolean) {
  if(!additive)return;
  comp.getMaterialInstance(0)?.overridePipelineStates({blendState:{targets:[{
    blend:true,blendSrc:gfx.BlendFactor.SRC_ALPHA,blendDst:gfx.BlendFactor.ONE,
    blendSrcAlpha:gfx.BlendFactor.ONE,blendDstAlpha:gfx.BlendFactor.ONE_MINUS_SRC_ALPHA,
  }]}});
}
export class CocosRenderer {
  private pools=new Map<string,Entry[]>();
  private cursors=new Map<string,number>();
  private clipNodes=new Map<any,Node>();
  private order=new Map<Node,number>();
  private frame=0;
  private lastGraphics:Entry|null=null;
  private graphicsTransform='';
  private gradients=new Map<string,{image:Image,used:number}>();
  private metrics=new Map<string,number>();
  private measure:Label;
  private lighting:Record<string,Material>={};
  private lightQuad:Image|null=null;
  private slowFrames=0;
  lowQuality=false;
  get lightingEnabled() { return this.lightQuad!==null; }
  constructor(public root:Node,private sans:Font,private serif:Font,effect?:EffectAsset,terrain?:Image) {
    const node=new Node('Text metrics');node.layer=Layers.Enum.UI_2D;
    node.addComponent(UITransform);this.measure=node.addComponent(Label);
    this.measure.cacheMode=Label.CacheMode.NONE;
    node.parent=root;node.setPosition(-10000,-10000);
    this.measure.color=new Color(255,255,255,0);
    if(effect&&terrain) {
      for(const [technique,name] of ['terrain','shadow','glow'].entries()){
        const material=new Material();material.initialize({effectAsset:effect,technique});
        this.lighting[name]=material;
      }
      if(!Object.values(this.lighting).every(material=>material.passes[0]?.tryCompile())){
        for(const material of Object.values(this.lighting))material.destroy();
        this.lighting={};
        return;
      }
      this.lighting.terrain.setProperty('terrainParams',new Vec4(1/terrain.width,1/terrain.height,SUN.x,SUN.y));
      const texture=new Texture2D();
      texture.reset({width:1,height:1,format:Texture2D.PixelFormat.RGBA8888});
      texture.uploadData(new Uint8Array([255,255,255,255]));
      this.lightQuad={texture,width:1,height:1};
    }
  }
  trackPerformance(dt:number,battle:boolean,resumed=false) {
    if(!battle||this.lowQuality||!this.lightQuad||resumed)return;
    this.slowFrames=dt>1/29 ? this.slowFrames+1 : Math.max(0,this.slowFrames-1);
    if(this.slowFrames>=60)this.lowQuality=true;
  }
  beginFrame() {
    this.frame++;this.cursors.clear();this.clipNodes.clear();this.order.clear();this.lastGraphics=null;
  }
  endFrame() {
    for(const pool of this.pools.values())for(const entry of pool)
      if(entry.used!==this.frame && entry.node.active)entry.node.active=false;
    // Only evict textures no node can still reference in the rendered frame.
    if(this.gradients.size>128)for(const [key,value] of this.gradients) {
      if(this.frame-value.used>120){value.image.frame?.destroy();value.image.texture.destroy();this.gradients.delete(key);}
    }
  }
  private entry(kind:string,parent:Node):Entry {
    const i=this.cursors.get(kind)||0;this.cursors.set(kind,i+1);
    let pool=this.pools.get(kind);
    if(!pool){pool=[];this.pools.set(kind,pool);}
    let e=pool[i];
    if(!e) {
      const node=new Node(kind+' '+i);node.layer=Layers.Enum.UI_2D;
      node.addComponent(UITransform).setContentSize(1,1);
      node.parent=parent;
      let comp:any;
      if(kind.startsWith('image'))comp=node.addComponent(QuadSprite);
      else if(kind.startsWith('graphics'))comp=node.addComponent(Graphics);
      else if(kind==='text'){comp=node.addComponent(Label);comp.cacheMode=Label.CacheMode.NONE;}
      else {comp=node.addComponent(Mask);comp.type=Mask.Type.GRAPHICS_STENCIL;}
      if(kind.endsWith(':add'))blend(comp,true);
      e={node,comp,used:0};pool.push(e);
    }
    e.node.active=true;
    if(e.node.parent!==parent)e.node.parent=parent;
    const order=this.order.get(parent)||0;
    e.node.setSiblingIndex(order);this.order.set(parent,order+1);e.used=this.frame;
    return e;
  }
  private clipped(clips:any[]):Node {
    let parent=this.root;
    for(const clip of clips) {
      let node=this.clipNodes.get(clip);
      if(!node) {
        const e=this.entry('mask',parent);node=e.node;
        const g=e.comp.subComp as Graphics;g.clear();g.fillColor=new Color(255,255,255,0);
        trace(g,clip.paths);g.fill();this.clipNodes.set(clip,node);
      }
      parent=node;
    }
    return parent;
  }
  private graphics(parent:Node,additive:boolean,matrix:number[]|null):Graphics {
    const kind='graphics'+(additive?':add':'');
    const key=matrix?matrix.join(','):'';
    if(this.lastGraphics?.node.parent===parent && this.lastGraphics.node.name.startsWith(kind+' ')&&this.graphicsTransform===key)return this.lastGraphics.comp;
    const e=this.entry(kind,parent);e.comp.clear();this.lastGraphics=e;
    this.graphicsTransform=key;
    if(matrix){
      const [a,b,c,d,x,y]=matrix,sx=Math.hypot(a,b),sy=(a*d-b*c)/(sx||1);
      e.node.setPosition(x,-y);e.node.setScale(sx,sy,1);e.node.setRotationFromEuler(0,0,-Math.atan2(b,a)*180/Math.PI);
    }else{e.node.setPosition(0,0);e.node.setScale(1,1,1);e.node.setRotationFromEuler(0,0,0);}
    return e.comp;
  }
  emit(command:any) {
    const parent=this.clipped(command.clips),additive=command.blend==='lighter';
    if(command.kind==='image'){this.image(command,parent,additive);return;}
    if(command.kind==='glow'){
      if(this.lightQuad)this.image({...command,surface:'glow',image:this.lightQuad,source:{x:0,y:0,w:1,h:1}},parent,false);
      return;
    }
    if(command.kind==='text'){this.text(command,parent);return;}
    if(command.style instanceof Gradient) {
      this.gradient(command,parent,additive);return;
    }
    // Native node transforms preserve anisotropic ground-road strokes, not just
    // their center line. Affine shears (not used for roads) retain projected
    // geometry and the equivalent mean stroke width.
    const m=command.matrix,det=m?m[0]*m[3]-m[1]*m[2]:0;
    const local=m&&Math.abs(det)>1e-8&&Math.abs(m[0]*m[2]+m[1]*m[3])<1e-6;
    const paths=local?command.paths.map((p:any)=>({...p,points:p.points.map((v:P)=>{
      const x=v.x-m[4],y=v.y-m[5];return {x:(x*m[3]-y*m[2])/det,y:(y*m[0]-x*m[1])/det};
    })})):command.paths;
    const width=local?command.nativeLineWidth:command.lineWidth;
    const g=this.graphics(parent,additive,local?m:null);
    if(command.shadowBlur>0 && command.shadowColor!=='transparent') {
      for(let i=3;i>=1;i--) {
        g.strokeColor=color(command.shadowColor,command.alpha*.075);
        g.lineWidth=width+command.shadowBlur*i/2;
        g.lineCap=Graphics.LineCap.ROUND;g.lineJoin=Graphics.LineJoin.ROUND;
        trace(g,paths);g.stroke();
      }
    }
    if(command.stroke) {
      g.strokeColor=color(command.style,command.alpha);g.lineWidth=width;
      g.lineCap=command.lineCap==='round'?Graphics.LineCap.ROUND:command.lineCap==='square'?Graphics.LineCap.SQUARE:Graphics.LineCap.BUTT;
      g.lineJoin=command.lineJoin==='round'?Graphics.LineJoin.ROUND:command.lineJoin==='bevel'?Graphics.LineJoin.BEVEL:Graphics.LineJoin.MITER;
      trace(g,paths);g.stroke();
    } else {g.fillColor=color(command.style,command.alpha);trace(g,paths);g.fill();}
  }
  private image(c:any,parent:Node,additive:boolean) {
    this.lastGraphics=null;
    const material=c.surface==='terrain'&&this.lowQuality?null:this.lighting[c.surface];
    if(c.surface==='shadow'&&!material)return;
    const e=this.entry('image'+(material?':'+c.surface:additive?':add':''),parent),sprite=e.comp as QuadSprite;
    if(material&&sprite.customMaterial!==material)sprite.customMaterial=material;
    sprite.setGeometry(c.points,c.source,c.image);
    sprite.color=c.color?color(c.color,c.alpha):new Color(255,255,255,Math.round(255*Math.max(0,Math.min(1,c.alpha))));
  }
  private gradient(c:any,parent:Node,additive:boolean) {
    const box=bounds(c.paths);
    if(!Number.isFinite(box.w)||box.w<=0||box.h<=0)return;
    const gradient=c.style as Gradient,m=gradient.matrix,a=gradient.args,det=m[0]*m[3]-m[1]*m[2];
    if(Math.abs(det)<1e-12)return;
    const inverse=(x:number,y:number)=>({x:((x-m[4])*m[3]-(y-m[5])*m[2])/det,y:((y-m[5])*m[0]-(x-m[4])*m[1])/det});
    const o=inverse(box.x,box.y),u=inverse(box.x+box.w,box.y),v=inverse(box.x,box.y+box.h);
    let normalized:number[];
    if(gradient.kind==='linear') {
      const dx=a[2]-a[0],dy=a[3]-a[1],n=dx*dx+dy*dy||1;
      normalized=[((o.x-a[0])*dx+(o.y-a[1])*dy)/n,((u.x-o.x)*dx+(u.y-o.y)*dy)/n,((v.x-o.x)*dx+(v.y-o.y)*dy)/n];
    } else {
      const dr=a[5]-a[2]||1;
      normalized=[(o.x-a[3])/dr,(o.y-a[4])/dr,(u.x-o.x)/dr,(u.y-o.y)/dr,(v.x-o.x)/dr,(v.y-o.y)/dr,a[2]/dr,(a[3]-a[0])/dr,(a[4]-a[1])/dr];
    }
    const key=JSON.stringify([gradient.kind,normalized.map(n=>Math.round(n*10000)/10000),gradient.stops]);
    let cached=this.gradients.get(key);
    if(!cached) {
      const width=gradient.kind==='linear'&&Math.abs(normalized[1])<1e-6?2:128,
        height=gradient.kind==='linear'&&Math.abs(normalized[2])<1e-6?2:128,
        pixels=new Uint8Array(width*height*4);
      for(let y=0;y<height;y++)for(let x=0;x<width;x++)pixels.set(sampleGradient(gradient,box.x+x/(width-1)*box.w,box.y+y/(height-1)*box.h),(y*width+x)*4);
      const texture=new Texture2D();texture.reset({width,height,format:Texture2D.PixelFormat.RGBA8888});texture.uploadData(pixels);
      texture.setFilters(Texture2D.Filter.LINEAR,Texture2D.Filter.LINEAR);
      cached={image:{texture,width,height},used:this.frame};this.gradients.set(key,cached);
    }
    cached.used=this.frame;
    const e=this.entry('mask',parent),g=e.comp.subComp as Graphics;
    g.clear();g.fillColor=new Color(255,255,255,0);trace(g,c.paths);g.fill();
    const im=cached.image;
    this.image({...c,image:im,source:{x:0,y:0,w:im.width,h:im.height},points:[
      {x:box.x,y:box.y},{x:box.x+box.w,y:box.y},{x:box.x,y:box.y+box.h},{x:box.x+box.w,y:box.y+box.h}]},e.node,additive);
    this.lastGraphics=null;
  }
  private setFont(label:Label,font:string) {
    const size=Number(font.match(/([\d.]+)px/)?.[1]||14);
    const asset=/Cloudwake Serif|serif/.test(font)&&!font.includes('sans-serif')?this.serif:this.sans;
    if(label.font!==asset){label.font=asset;label.useSystemFont=false;}
    label.fontSize=size;label.lineHeight=size*1.25;label.isBold=/\b(bold|600|700)\b/.test(font);
    label.overflow=Label.Overflow.NONE;
  }
  private text(c:any,parent:Node) {
    this.lastGraphics=null;
    const e=this.entry('text',parent),label=e.comp as Label;
    this.setFont(label,c.font);label.string=c.text;label.color=color(c.style,c.alpha);
    const t=e.node.getComponent(UITransform)!;
    const anchorX=c.align==='center'?.5:c.align==='right'||c.align==='end'?1:0;
    const anchorY=c.baseline==='middle'?.5:c.baseline==='top'||c.baseline==='hanging'?1:c.baseline==='bottom'?0:.2;
    t.setAnchorPoint(anchorX,anchorY);
    e.node.setPosition(c.origin.x,-c.origin.y);
    const m=c.matrix,scalex=Math.hypot(m[0],m[1]),det=m[0]*m[3]-m[1]*m[2];
    e.node.setScale(scalex,det/(scalex||1),1);
    e.node.setRotationFromEuler(0,0,-Math.atan2(m[1],m[0])*180/Math.PI);
  }
  measureText(text:string,font:string):number {
    const key=font+'|'+text,cached=this.metrics.get(key);
    if(cached!==undefined)return cached;
    this.setFont(this.measure,font);this.measure.string=text;this.measure.updateRenderData(true);
    const width=this.measure.node.getComponent(UITransform)!.width;
    if(this.metrics.size>8192)this.metrics.clear();this.metrics.set(key,width);
    return width;
  }
  destroy() {
    this.measure.node.destroy();
    for(const pool of this.pools.values())for(const e of pool)e.node.destroy();
    for(const {image} of this.gradients.values()){image.frame?.destroy();image.texture.destroy();}
    this.lightQuad?.frame?.destroy();this.lightQuad?.texture.destroy();
    for(const material of Object.values(this.lighting))material.destroy();
    this.pools.clear();this.gradients.clear();
  }
}
