import * as T from 'three'
import {Builder,random,type Arena,type Block,type Deco,type V} from '../maps/schema'

const pi=Math.PI
const dark=0x24303d
const white=0xf3f2e6
const shade=(c:number,k:number)=>new T.Color(c).multiplyScalar(k).getHex()
const css=(c:number)=>'#'+c.toString(16).padStart(6,'0')
const vec=(a:V)=>new T.Vector3(...a)
type Sign=Extract<Deco,{type:'text'}>

/** Static terrain is baked into three indexed batches, independent of prop count. */
class Batch {
  pos:number[]=[];norm:number[]=[];col:number[]=[];idx:number[]=[];uv:number[]=[]
  private v=new T.Vector3()
  private m=new T.Matrix4()
  private q=new T.Quaternion()
  private n=new T.Matrix3()
  add(g:T.BufferGeometry,p:V,s:V,c:number,r:V|T.Quaternion,ao=false,rect?:number[]){
    const base=this.pos.length/3
    const color=new T.Color(c)
    const mat=this.m.compose(vec(p),Array.isArray(r)?this.q.setFromEuler(new T.Euler(...r,'XYZ')):r,vec(s))
    const normal=this.n.getNormalMatrix(mat)
    const {position,normal:ns,uv}=g.attributes
    for (let i=0;i<position.count;i++){
      const v=this.v.fromBufferAttribute(position,i).applyMatrix4(mat)
      this.pos.push(v.x,v.y,v.z)
      const height=v.y
      if(ns)v.fromBufferAttribute(ns,i).applyMatrix3(normal).normalize()
      else v.set(0,1,0)
      this.norm.push(v.x,v.y,v.z)
      const a=ao? (0.61+0.39*Math.min(1,Math.max(0,height)*0.58))*(v.y<-.5?.68:1):1
      this.col.push(color.r*a,color.g*a,color.b*a)
      if(rect)this.uv.push(rect[0]+uv.getX(i)*rect[2],rect[1]+uv.getY(i)*rect[3])
    }
    const index=g.index?.array
    if(index) for(let i=0;i<index.length;i++)this.idx.push(base+index[i])
    else for(let i=0;i<position.count;i++)this.idx.push(base+i)
  }
  geometry(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.norm,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.col,3))
    if(this.uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setIndex(this.idx)
    return g
  }
}

function ramp(b:Block) {
  const {x,z,w,d,h,dir,base}=b
  const corners:V[]=[]
  for (const [i,k] of [[-1,-1],[1,-1],[1,1],[-1,1]])corners.push([x+w*i/2,base,z+d*k/2])
  for(let i=0;i<4;i++){
    const [X,Y,Z]=corners[i]
    const high=dir==='+x'?X>x:dir==='-x'?X<x:dir==='+z'?Z>z:Z<z
    corners.push([X,Y+(high?h:0),Z])
  }
  const f=[0,1,2,0,2,3,4,6,5,4,7,6]
  for(let i=0;i<4;i++){const j=(i+1)%4;f.push(i,i+4,j+4,j+4,j,i)}
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(f.flatMap(i=>corners[i]),3))
  g.computeVertexNormals()
  return g
}

function finish(b:Block,B:Builder){
  const {x,z,w,d,h,base:y,color:c,style:t,dir}=b
  const accent=B.meta.palette.accent
  const edge=shade(c,.58),light=shade(c,1.29)
  if(dir){
    const xx=dir.endsWith('x'),v=dir[0]==='+'?1:-1
    const l=xx?w:d,q=xx?d:w
    const len=Math.hypot(l,h)
    const a=Math.atan2(h,l)*v
    const rail=(side:number,width:number,col:number)=>{
      B.box(x+(xx?0:side),y+h/2+.012,z+(xx?side:0),xx?len:width,.021,xx?width:len,col,0,xx?a:0,xx?0:-a)
    }
    for (const i of [-1,1]){rail(i*(q*.5-.13),.18,edge);rail(i*(q*.5-.26),.045,accent)}
    for(let k=1;k<l/.46;k++){
      const along=k*.46-l/2
      B.box(x+(xx?along:0),y+(along*v/l+.5)*h+.012,z+(xx?0:along),xx?.038:q-.68,.02,xx?q-.68:.038,shade(c,.79),0,xx?a:0,xx?0:-a)
    }
    return
  }
  B.box(x,y+h/2,z,w,h,d,c)
  if(t==='plain'||h<.3||w<.25||d<.25)return
  const cargo=t==='cargo',crate=t==='crate',metal=t==='metal',panel=t==='panel'
  const thin=Math.min(.085,h*.08)
  const top=t==='stone'?shade(c,1.12):t==='glass'?dark:light
  B.box(x,y+h-thin*.5,z,w+.018,thin,d+.018,top)
  if(t==='stone'){
    for(let j=1;j<h/.82;j++)B.box(x,y+j*.82,z,w+.012,.024,d+.012,edge)
    return
  }
  B.box(x,y+thin*.62,z,w+.028,thin*1.27,d+.028,edge)
  if(cargo||crate||metal||panel){
    const corner=crate?.1:.061
    for(const dx of [-1,1]) for(const dz of [-1,1]){
      B.box(x+(w/2-corner*.37)*dx,y+h/2,z+(d/2-corner*.37)*dz,corner,h+.012,corner,cargo||crate?dark:edge)
    }
  }
  const side=(axis:boolean,sign:number)=>{
    const length=axis?w:d
    if(length<.52)return
    const surface=(u:number,v:number,a:number,b:number,col:number,off=.016,depth=.014,rot=0)=>{
      B.box(x+(axis?u:sign*(w/2+off)),y+v,z+(axis?sign*(d/2+off):u),a,b,depth,col,axis?0:pi/2,rot)
    }
    if(cargo){
      const n=Math.floor(length/.33)
      for(let i=1;i<n;i++) surface(-length/2+i*length/n,h*.5,.076,Math.max(.05,h-.27),shade(c,.73),.016,.043)
      for(const j of [0,1])surface(0,.095+j*(h-.19),length,.068,edge,.027,.055)
      if(length>1.5&&h>.9){
        // ISO corner castings and reflective strips on both long faces.
        for(const s of [-1,1]){
          const end=s*(length/2-.107)
          for(const v of [.128,h-.128]){
            surface(end,v,.205,.19,dark,.055,.041)
            surface(end,v,.092,.054,light,.079)
          }
          surface(end-s*.38,.212,.34,.055,0xffda75,.05)
        }
        if(length<=Math.min(w,d)){
          // The door rods sit outside the central painted shipping number.
          for(const s of [-1,1]){
            const u=(length/2-.34)*s
            surface(u,h/2,.106,h-.35,edge,.045,.04)
            surface(u,h/2,.048,h-.31,0x9aadb0,.072,.038)
            for(const v of [.34,h*.45,h-.35])surface(u,v,.152,.08,dark,.092,.036)
            surface(u-s*.142,h*.45,.26,.051,0xe3ded0,.105,.026)
            for(const v of [.29,.74])surface(s*(length/2-.105),v*h,.2,.103,dark,.059,.025)
          }
          surface(0,h*.21,.045,h*.29,edge,.04)
          return
        }
        surface(-length*.28,h*.59,.47,.32,white,.047)
        for(let n=0;n<3;n++)surface(-length*.28,h*.645-n*.054,.30-n*.038,.024,dark,.057)
        surface(length*.33,h*.26,.23,.23,dark,.049,.015,pi/4)
        surface(length*.33,h*.26,.173,.173,0xfbc532,.062,.015,pi/4)
        for(let i=0;i<5;i++)surface(length*.25+i*.108,h-.27,.058,.13,white,.041,.012,-.41)
      }
    }else if(crate){
      surface(0,h*.5,length*.86,h*.75,edge)
      surface(0,h*.5,length*.8,h*.66,c,.026)
      for (const i of [-1,1]){
        surface(i*length*.34,h*.5,.092,h*.96,dark,.041,.04)
        surface(i*length*.34,h*.84,.115,.09,accent,.067)
      }
      if(length>1.15) {
        surface(0,h*.5,length*.41,h*.27,dark,.048)
        for(let j=-1;j<=1;j++)surface(j*length*.105,h*.5,length*.048,h*.14,light,.058,.012,-.4)
      }
    }else if(t==='concrete'){
      const pieces=Math.ceil(length/2.7)
      for(let i=1;i<pieces;i++)surface((i/pieces-.5)*length,h*.5,.017,h,edge,.004,.006)
      for(const j of [-1,1])for(let a=0;a<pieces;a++){
        for(const i of [.15,.85])surface(((a+i)/pieces-.5)*length,h*.5+j*Math.max(0,h/2-.22),.04,.04,edge,.006,.008)
      }
    }else if(t==='glass'){
      surface(0,h*.22,length,.048,light)
      surface(0,h*.80,length,.036,white)
      for(let i=-length/2+.04;i<length/2;i+=1.8)surface(i,h*.5,.078,h,dark,.03,.06)
    }else{
      const n=Math.ceil(length/(metal?1.45:2.85))
      for(let i=1;i<n;i++)surface(-length/2+i*length/n,h*.5,.028,h,edge,.006,.008)
      if(h>.7){
        surface(0,h-.17,length,.038,edge,.006,.012)
        if(h>1.55)surface(0,.31,length,.034,edge,.007,.01)
      }
      if(length>1.2&&h>.8){
        surface(-length*.5+.31,h-.32,.31,.066,metal?edge:accent,.011,.018)
        if(metal)for(let i=0;i<4;i++)surface(length*.5-.35,.22+.067*i,.36,.028,edge,.012,.014)
      }
    }
  }
  for(const sign of [-1,1]){side(true,sign);side(false,sign)}
}

function signsMesh(signs:Sign[]){
  const atlas=document.createElement('canvas')
  const cols=4,rows=Math.ceil(signs.length/cols)
  const W=512,H=192
  atlas.width=cols*W;atlas.height=rows*H
  const ctx=atlas.getContext('2d')!
  const batch=new Batch()
  const g=new T.PlaneGeometry()
  signs.forEach((s,i)=>{
    const x=i%cols*W,y=Math.floor(i/cols)*H
    ctx.save();ctx.translate(x+W/2,y+H/2)
    if(s.bg!==undefined){ctx.fillStyle=css(s.bg);ctx.fillRect(-W/2+2,-H/2+2,W-4,H-4)}
    ctx.fillStyle=css(s.c)
    ctx.font='900 114px "Arial Black", "Microsoft YaHei", Arial, sans-serif'
    ctx.textAlign='center';ctx.textBaseline='alphabetic'
    const m=ctx.measureText(s.label)
    const height=(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent)||90
    ctx.scale((W-22)*.92/(m.width||1),(H-14)*.9/height)
    ctx.fillText(s.label,0,(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2)
    ctx.restore()
    batch.add(g,s.p,[s.w,s.h,1],0xffffff,s.r,false,[(x+4)/atlas.width,1-(y+H-4)/atlas.height,(W-8)/atlas.width,(H-8)/atlas.height])
  })
  g.dispose()
  const map=new T.CanvasTexture(atlas); map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const mat=new T.MeshBasicMaterial({map,alphaTest:.46,side:T.DoubleSide})
  return new T.Mesh(batch.geometry(),mat)
}
function groundMesh(m:Arena){
  const [w,d]=m.size
  const cv=document.createElement('canvas')
  const S=1536
  cv.width=S;cv.height=S
  const ctx=cv.getContext('2d')!
  const rnd=random(8236)
  ctx.fillStyle=css(m.palette.ground);ctx.fillRect(0,0,S,S)
  const pixels=ctx.getImageData(0,0,S,S)
  for(let i=0;i<pixels.data.length;i+=4){
    const n=(rnd()-.5)*(m.id==='neon'?17:12)
    pixels.data[i]+=n;pixels.data[i+1]+=n;pixels.data[i+2]+=n
  }
  ctx.putImageData(pixels,0,0)
  ctx.translate(S/2,S/2);ctx.scale(S/w,S/d)
  const tile=['neon','orbit','abyss','forge'].includes(m.id)?2.25:3.2
  for(let x=-Math.ceil(w/tile/2)*tile;x<w/2;x+=tile)for(let z=-Math.ceil(d/tile/2)*tile;z<d/2;z+=tile){
    ctx.fillStyle=`rgba(28,34,46,${.035+rnd()*.082})`;ctx.fillRect(x,z,tile,tile)
    ctx.lineWidth=.026;ctx.strokeStyle='rgba(26,39,57,.17)';ctx.strokeRect(x,z,tile,tile)
    ctx.lineWidth=.014;ctx.strokeStyle='rgba(255,255,255,.16)';ctx.strokeRect(x+.025,z+.025,tile-.05,tile-.05)
    if(rnd()>.45){
      ctx.fillStyle='rgba(17,31,45,.25)'
      for(const i of [0,1])for(const j of [0,1])ctx.fillRect(x+.114+i*(tile-.26),z+.114+j*(tile-.26),.039,.039)
    }
  }
  if(m.id==='port')dockApron(ctx,rnd)
  if(m.id==='neon'){
    for(let i=0;i<2400;i++){
      ctx.fillStyle=i%2?'rgba(131,167,227,.07)':'rgba(6,17,42,.13)'
      ctx.fillRect((rnd()-.5)*w,(rnd()-.5)*d,rnd()*.67,.014+rnd()*.034)
    }
  }
  for(const b of m.blocks)if(b.base<.15){
    const {x,z,w,d}=b
    for(let j=1;j<=7;j++){
      const spread=j*.084
      ctx.fillStyle=`rgba(12,22,43,${.115*(1-j/9)})`
      ctx.beginPath();ctx.roundRect(x-w/2-spread,z-d/2-spread,w+spread*2,d+spread*2,spread);ctx.fill()
    }
  }
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
  const mesh=new T.Mesh(new T.PlaneGeometry(w,d),m.id==='neon'?rainMaterial(tex):new T.MeshLambertMaterial({map:tex}))
  mesh.rotation.x=-pi/2;mesh.receiveShadow=true
  return mesh
}

// The apron is drawn into the floor once. Skid marks and drains have no
// collider and don't compete with the raised route arrows for depth.
function dockApron(ctx:CanvasRenderingContext2D,rnd:()=>number){
  ctx.save()
  for(const s of [-1,1]){
    ctx.fillStyle='#425c6994';ctx.fillRect(s*2.16-.09,-17.5,.18,35)
    ctx.fillStyle='#203441a0'
    for(let i=0;i<165;i++)ctx.fillRect(s*2.16-.071,-17.5+i*.211,.142,.065)
    for(const z of [-14.8,-7.3,7.3,14.8]){
      ctx.save();ctx.translate(s*2.67,z);ctx.rotate(s*Math.PI/2)
      ctx.fillStyle='#233a4fc2';ctx.font='900 .34px Arial';ctx.textAlign='center'
      ctx.fillText('H-07   //   DOCK',0,.12)
      ctx.restore()
    }
    for(let i=0;i<56;i++){
      const x=s*(.78+rnd()*.42),z=rnd()*34-17
      ctx.fillStyle='rgba(24,37,46,.05)';ctx.fillRect(x,z,.03+rnd()*.06,.45+2.9*rnd())
    }
  }
  for(let i=0;i<1400;i++){
    ctx.fillStyle=i%2?'rgba(26,50,61,.15)':'rgba(249,249,224,.18)'
    ctx.fillRect(rnd()*32-16,rnd()*36-18,.035+.15*rnd(),.024)
  }
  ctx.restore()
}

// Closed-form reflections of the shop fronts, lantern row and bridge.
// The sign positions are fixed in world space. The glints travel with the
// eye, without rendering the arena a second time or duplicating enemies.
function rainMaterial(map:T.CanvasTexture){
  const m=new T.MeshPhongMaterial({map,specular:0x556491,shininess:26})
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 road;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nroad = (modelMatrix * vec4(position,1.)).xyz;')
    s.fragmentShader=`varying vec3 road;
      float shine(vec3 light, vec2 ripple, float width){
        vec2 mirror=(cameraPosition.xz*light.y+light.xz*cameraPosition.y)/(light.y+cameraPosition.y);
        vec2 ray=mirror-cameraPosition.xz;
        vec2 d=road.xz-mirror+ripple;
        vec2 v=ray/max(.1,length(ray));
        vec2 offset=vec2(dot(d,vec2(-v.y,v.x))/width,dot(d,v)/3.3);
        return 1./(1.+dot(offset,offset)*3.);
      }
    `+s.fragmentShader.replace('#include <opaque_fragment>',`
      float grain=clamp(.5+(diffuseColor.b-.139)*8.,0.,1.);
      float waves=sin(road.z*11.+sin(road.x*5.))*sin(road.x*2.6-road.z*17.);
      vec2 ripple=vec2((grain-.5)*.48+waves*.23,waves*.24);
      float pink=shine(vec3(-1.4,3.56,-5.),ripple,1.82)+shine(vec3(6.,3.,2.6),ripple,.53);
      float cyan=shine(vec3(2.5,3.26,-5.),ripple,1.5)+shine(vec3(6.3,3.7,4.5),ripple,.85);
      float red=shine(vec3(-8.6,3.,1.1),ripple,1.08)+shine(vec3(-4.,4.8,-3.8),ripple,.48);
      vec3 lights=pink*vec3(1.,.037,.29)+cyan*vec3(.035,.59,1.)+red*vec3(1.,.31,.085);
      outgoingLight=outgoingLight*.78+lights*(.08+.28*grain*grain)*(.9+.48*waves);
      #include <opaque_fragment>`)
  }
  return m
}

export function addTerrain(scene:T.Scene,map:Arena){
  const lit=new Batch(),flat=new Batch()
  const b=new Builder(map)
  for(const block of map.blocks){
    if(block.dir){const g=ramp(block);lit.add(g,[0,0,0],[1,1,1],block.color,[0,0,0],true);g.dispose()}
    finish(block,b)
  }
  const signs:Sign[]=[]
  const box=new T.BoxGeometry()
  const shapes=new Map<string,T.BufferGeometry>()
  function get(key:string,fn:()=>T.BufferGeometry){if(!shapes.has(key))shapes.set(key,fn());return shapes.get(key)!}
  const up=new T.Vector3(0,1,0)
  const zero:V=[0,0,0]
  for (const d of [...b.deco,...map.deco]){
    if(d.type==='text'){signs.push(d);continue}
    const batch=d.glow?flat:lit
    switch(d.type){
      case 'box':batch.add(box,d.p,d.s,d.c,d.r,!d.glow);break
      case 'cyl':{
        const rad=Math.max(d.rt,d.rb)
        if(!rad)break
        const a=d.rt/rad,e=d.rb/rad
        const g=get(`c${a}|${e}|${d.n}`,()=>new T.CylinderGeometry(a,e,1,d.n))
        batch.add(g,d.p,[rad,d.h,rad],d.c,d.r,!d.glow)
        break
      }
      case 'orb':{
        const g=get('o'+d.detail,()=>new T.IcosahedronGeometry(.5,d.detail))
        batch.add(g,d.p,d.s,d.c,zero,!d.glow);break
      }
      case 'line':{
        const a=vec(d.a),e=vec(d.b)
        const p=a.clone().lerp(e,.5).toArray() as V
        const dir=e.sub(a)
        const len=dir.length()
        if(len<.001)break
        const q=new T.Quaternion().setFromUnitVectors(up,dir.normalize())
        const g=get('l'+d.n,()=>new T.CylinderGeometry(1,1,1,d.n))
        batch.add(g,p,[d.rad,len,d.rad],d.c,q,!d.glow);break
      }
      case 'ring': {
        const ratio=d.tube/d.rad
        const g=get('t'+ratio,()=>new T.TorusGeometry(1,ratio,6,36))
        batch.add(g,d.p,[d.rad,d.rad,d.rad],d.c,d.r,!d.glow);break
      }
      case 'tri':{
        const g=new T.BufferGeometry()
        g.setAttribute('position',new T.Float32BufferAttribute([...d.a,...d.b,...d.d],3));g.computeVertexNormals()
        batch.add(g,zero,[1,1,1],d.c,zero,!d.glow);g.dispose();break
      }
    }
  }
  box.dispose();shapes.forEach(g=>g.dispose())
  const body=new T.Mesh(lit.geometry(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  body.castShadow=body.receiveShadow=true
  body.material.shadowSide=T.DoubleSide
  scene.add(body,groundMesh(map))
  if(flat.pos.length)scene.add(new T.Mesh(flat.geometry(),new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})))
  if(signs.length)scene.add(signsMesh(signs))
}

