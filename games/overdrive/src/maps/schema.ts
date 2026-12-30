/** Shared arena format. Metres. Y up. Start side positive Z, camera faces -Z. */
export type P = [number,number] // x, z. Gameplay points rest on highest surface at position.
export type V = [number,number,number]
export type Dir = '+x'|'-x'|'+z'|'-z'
export type Finish = 'plain'|'panel'|'crate'|'cargo'|'concrete'|'glass'|'stone'|'metal'
export interface Palette {
  sky:number; horizon:number; fog:number; sun:number; ambient:number; ground:number; accent:number
  /** Direction of sun from map origin */ light:V
  /** Optional tint of low hemisphere, direct and ambient light intensities */ bounce?:number; power?:number; fill?:number
}
export interface Block {
  x:number; z:number; w:number; d:number; h:number; base:number; color:number
  style:Finish; dir?:Dir
}
export type Deco =
  | {type:'box',p:V,s:V,c:number,r:V,glow:boolean}
  | {type:'cyl',p:V,rt:number,rb:number,h:number,c:number,n:number,r:V,glow:boolean}
  | {type:'orb',p:V,s:V,c:number,detail:number,glow:boolean}
  | {type:'line',a:V,b:V,rad:number,c:number,n:number,glow:boolean}
  | {type:'ring',p:V,rad:number,tube:number,c:number,r:V,glow:boolean}
  | {type:'text',p:V,w:number,h:number,label:string,c:number,r:V,bg?:number}
  | {type:'tri',a:V,b:V,d:V,c:number,glow:boolean}
export interface Arena {
  id:string; name:string; en:string; desc:string; tip:string; size:P; palette:Palette
  /** Camera looking at landmark, world position, target, optional vertical FOV */
  vista:[V,V,number?]
  /** 5+ spread spawn points each. a[0] is the player spawn looking down -Z. */
  a:P[]; b:P[]; /** 3+ alternated control sites, first near middle */ sites:P[]
  /** 4+ pickups, alternating health and attack boost */ pickups:P[]
  /** Firing positions. The third coordinate is legacy map metadata. */ pads?:V[]
  /** Optional linked pairs of teleporters */ gates?:[P,P][]
  blocks:Block[]; deco:Deco[]
}
export class Builder {
  blocks:Block[]=[]
  deco:Deco[]=[]
  constructor(public meta:Omit<Arena,'blocks'|'deco'>){}
  done():Arena{return {...this.meta,blocks:this.blocks,deco:this.deco}}
  /** Collision + visuals, center xz, height from base (default floor). */
  solid(x:number,z:number,w:number,d:number,h:number,color:number,style:Finish='panel',base=0){
    this.blocks.push({x,z,w,d,h,color,base,style})
  }
  /** Solid wedge. dir denotes uphill direction. */
  ramp(x:number,z:number,w:number,d:number,h:number,dir:Dir,color:number,base=0){
    this.blocks.push({x,z,w,d,h,dir,color,base,style:'metal'})
  }
  /** Decorations have no collision. Rotations in radians. Box center xyz. */
  box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,ry=0,rz=0,rx=0,glow=false){
    this.deco.push({type:'box',p:[x,y,z],s:[w,h,d],c,r:[rx,ry,rz],glow})
  }
  cyl(x:number,y:number,z:number,rt:number,rb:number,h:number,c:number,n=12,rx=0,ry=0,rz=0,glow=false){
    this.deco.push({type:'cyl',p:[x,y,z],rt,rb,h,c,n,r:[rx,ry,rz],glow})
  }
  orb(x:number,y:number,z:number,w:number,h:number,d:number,c:number,detail=0,glow=false){
    this.deco.push({type:'orb',p:[x,y,z],s:[w,h,d],c,detail,glow})
  }
  line(a:V,b:V,rad:number,c:number,n=6,glow=false){this.deco.push({type:'line',a,b,rad,c,n,glow})}
  /** Torus in xy plane facing +Z by default. */
  ring(x:number,y:number,z:number,rad:number,tube:number,c:number,rx=0,ry=0,rz=0,glow=false){
    this.deco.push({type:'ring',p:[x,y,z],rad,tube,c,r:[rx,ry,rz],glow})
  }
  /** xy plane facing +Z. rx=-PI/2 lays on ground. Offset 0.02 from surfaces. */
  text(x:number,y:number,z:number,w:number,h:number,label:string,c:number,ry=0,rx=0,bg?:number){
    this.deco.push({type:'text',p:[x,y,z],w,h,label,c,r:[rx,ry,0],bg})
  }
  tri(a:V,b:V,d:V,c:number,glow=false){this.deco.push({type:'tri',a,b,d,c,glow})}
}
export function random(seed:number){let v=seed|0;return ()=>{v=Math.imul(v,1664525)+1013904223|0;return (v>>>0)/4294967296}}
