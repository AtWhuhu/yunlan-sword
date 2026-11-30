import { _decorator, Sprite, SpriteFrame, Texture2D } from 'cc';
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
  flip=false;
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
          const s=sprite.source,im=sprite.imageSize;
            let uv=[s.x/im.width,(s.y+s.h)/im.height,(s.x+s.w)/im.width,(s.y+s.h)/im.height,
              s.x/im.width,s.y/im.height,(s.x+s.w)/im.width,s.y/im.height];
            if(sprite.flip)uv=[uv[2],uv[3],uv[0],uv[1],uv[6],uv[7],uv[4],uv[5]];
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
            // z doubles as the sway weight for the actor-sway shader: 1 on
            // frame-top vertices (positive local y), 0 on the bottom edge.
            chunk.vb[offset+2]=y>0?1:0;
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
