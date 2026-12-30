import * as THREE from 'three'

// All measurements in this fabrication layer are millimetres; exported geometry is in metres.
export type V = [number,number,number]
type Axis = 'x'|'y'|'z'
type Ring = [number,number,number,number?,number?,number?]
const tau = Math.PI * 2
const add = (p:V,q:V):V=>[p[0]+q[0],p[1]+q[1],p[2]+q[2]]
const sub = (p:V,q:V):V=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]]
const mul = (p:V,a:number):V=>[p[0]*a,p[1]*a,p[2]*a]
const dot = (p:V,q:V)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2]
const cross = (a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit = (a:V)=>mul(a,1/(Math.sqrt(dot(a,a)) || 1))
const plane = (axis:Axis,u:number,v:number,z:number):V=>axis==='z'?[u,v,z]:axis==='x'?[z,v,u]:[u,z,v]
const palette = new Map<number, THREE.Color>()
const rgb = (c:number)=>{
  const seen=palette.get(c)
  if (seen) return seen
  const v=new THREE.Color(c)
  if (palette.size<160) palette.set(c,v)
  return v
}
const ink:Record<string,string[]> = {
  '0':['111','101','101','101','111'],'1':['010','110','010','010','111'],
  '2':['111','001','111','100','111'],'3':['111','001','111','001','111'],
  '4':['101','101','111','001','001'],'5':['111','100','111','001','111'],
  '6':['111','100','111','101','111'],'7':['111','001','010','010','010'],
  '8':['111','101','111','101','111'],'9':['111','101','111','001','111'],
  'A':['010','101','111','101','101'],'B':['110','101','110','101','110'],
  'C':['111','100','100','100','111'],'F':['111','100','110','100','100'],
  'G':['111','100','101','101','111'],'H':['101','101','111','101','101'],
  'I':['111','010','010','010','111'],'K':['101','101','110','101','101'],
  'L':['100','100','100','100','111'],'M':['10001','11011','10101','10101','10101'],
  'N':['1001','1101','1011','1001','1001'],'O':['111','101','101','101','111'],
  'P':['111','101','111','100','100'],'R':['110','101','110','101','101'],
  'S':['111','100','111','001','111'],'T':['111','010','010','010','010'],
  'V':['101','101','101','101','010'],'X':['101','101','010','101','101'],
  '-':['000','000','111','000','000'],'.':['0','0','0','0','1']
}

/** Flat cut facets, hard edge normals and per-vertex paint batched into one draw per joint. */
export class Forge {
  private p:number[]=[]
  private n:number[]=[]
  private c:number[]=[]
  private l:number[]=[]
  private i:number[]=[]

  private face(v:V[],col:number,inner:V,light=0,shade=1) {
    if(v.length < 3) return
    const norm=unit(cross(sub(v[1],v[0]),sub(v[2],v[0])))
    const sign=dot(norm,sub(v[0],inner))>=0?1:-1
    const n=mul(norm,sign)
    const color=rgb(col)
    const at=this.l.length
    for(const vtx of v) {
      this.p.push(vtx[0]*.001,vtx[1]*.001,vtx[2]*.001)
      this.n.push(n[0],n[1],n[2])
      this.c.push(color.r*shade,color.g*shade,color.b*shade)
      this.l.push(light)
    }
    for(let k=1;k<v.length-1;k++) {
      if(sign>0) this.i.push(at,at+k,at+k+1)
      else this.i.push(at,at+k+1,at+k)
    }
  }

  private shell(rings:V[][],color:number,light=0,cap=true,shade=1) {
    const center=(v:V[])=>mul(v.reduce(add,[0,0,0] as V),1/v.length)
    const start=center(rings[0]), end=center(rings[rings.length-1])
    if(cap) {
      this.face(rings[0],color,end,light)
      this.face(rings[rings.length-1],color,start,light)
    }
    for(let r=1;r<rings.length;r++) {
      const a=rings[r-1],b=rings[r]
      const ref=mul(add(center(a),center(b)),.5)
      for(let j=0;j<a.length;j++) {
        const k=(j+1)%a.length
        this.face([a[j],a[k],b[k],b[j]],color,ref,light,j%2===0?1:shade)
      }
    }
    return this
  }

  /** Axis, then [distance, width, height, horizontal offset, vertical offset, corner]. */
  hull(axis:Axis,rs:Ring[],color:number,light=0) {
    return this.shell(rs.map(([t,w,h,x=0,y=0,r=Math.min(w,h)*.21])=>{
      const a=w/2,b=h/2,k=Math.min(a*.98,b*.98,Math.max(.001,r))
      return [[a-k,b],[-a+k,b],[-a,b-k],[-a,-b+k],[-a+k,-b],[a-k,-b],[a,-b+k],[a,b-k]]
        .map(([u,v])=>plane(axis,x+u,y+v,t))
    }),color,light,true,1.04)
  }

  /** Edge chamfer uses a capped octagonal extrusion for hardware, with optional rotation in local space. */
  box(x:number,y:number,z:number,w:number,h:number,d:number,col:number,r=0,rx=0,ry=0,rz=0,light=0) {
    const a=w*.5,b=h*.5,c=d*.5
    const k=Math.max(0,Math.min(a*.94,b*.94,c*.94,r))
    const center:V=[x,y,z]
    const rot=rx||ry||rz?new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz)).elements:null
    const point=(u:number,v:number,s:number):V=>rot?
      [x+u*rot[0]+v*rot[4]+s*rot[8],y+u*rot[1]+v*rot[5]+s*rot[9],z+u*rot[2]+v*rot[6]+s*rot[10]]:[x+u,y+v,z+s]
    if (!k) {
      const ring=(s:number)=>[point(-a,-b,s),point(a,-b,s),point(a,b,s),point(-a,b,s)]
      return this.shell([ring(-c),ring(c)],col,light)
    }
    const u=a-k,v=b-k,q=c-k
    for(const p of [-1,1]) {
      this.face([point(a*p,v,q),point(a*p,-v,q),point(a*p,-v,-q),point(a*p,v,-q)],col,center,light)
      this.face([point(u,b*p,q),point(-u,b*p,q),point(-u,b*p,-q),point(u,b*p,-q)],col,center,light)
      this.face([point(u,v,c*p),point(-u,v,c*p),point(-u,-v,c*p),point(u,-v,c*p)],col,center,light)
      for(const t of [-1,1]) {
        this.face([point(p*a,t*v,-q),point(p*a,t*v,q),point(p*u,t*b,q),point(p*u,t*b,-q)],col,center,light,1.06)
        this.face([point(p*a,-v,t*q),point(p*a,v,t*q),point(p*u,v,t*c),point(p*u,-v,t*c)],col,center,light,1.06)
        this.face([point(-u,p*b,t*q),point(u,p*b,t*q),point(u,p*v,t*c),point(-u,p*v,t*c)],col,center,light,1.06)
        for(const s of [-1,1]) this.face([point(p*a,t*v,s*q),point(p*u,t*b,s*q),point(p*u,t*v,s*c)],col,center,light,1.08)
      }
    }
    return this
  }

  /** Convex cut sheet extruded on an arbitrary axis. */
  panel(axis:Axis,at:number,thick:number,profile:[number,number][],col:number,light=0) {
    return this.shell([at-thick/2,at+thick/2].map(z=>profile.map(([u,v])=>plane(axis,u,v,z))),col,light)
  }

  /** Polyhedral sleeve with independently tapered ends. */
  rod(a:V,b:V,r:number,col:number,segments=8,end=r,light=0,start=0) {
    const v=unit(sub(b,a))
    const i=unit(cross(v,Math.abs(v[1])>.9?[1,0,0]:[0,1,0]))
    const j=cross(v,i)
    return this.shell([a,b].map((o,m)=>Array.from({length:segments},(_,n)=>{
      const t=(n+start)*tau/segments
      return add(o,mul(add(mul(i,Math.cos(t)),mul(j,Math.sin(t))),m?end:r))
    })),col,light)
  }

  /** Open bore, with a contrasting interior and true see-through geometry. */
  ring(x:number,y:number,z:number,d:number,r:number,hole:number,col:number,inner:number,segments=12,light=0) {
    const s=(radius:number,dz:number)=>Array.from({length:segments},(_,n):V=>{
      const a=(n+.5)*tau/segments
      return [x+radius*Math.cos(a),y+radius*Math.sin(a),z+dz]
    })
    const a=s(r,-d*.5), b=s(r,d*.5), c=s(hole,-d*.5), e=s(hole,d*.5)
    const origin:V=[x,y,z]
    for(let j=0;j<segments;j++){
      const k=(j+1)%segments
      this.face([a[j],a[k],b[k],b[j]],col,origin,light)
      this.face([c[j],c[k],e[k],e[j]],inner,a[j],light*.25)
      this.face([a[j],a[k],c[k],c[j]],col,origin,light)
      this.face([b[j],b[k],e[k],e[j]],col,origin,light)
    }
    return this
  }

  /** High-contrast precision lettering, printed as merged vector faces; no texture loads. */
  mark(axis:Axis,at:number,u:number,v:number,label:string,size:number,col:number,sign=1,light=0) {
    const unit=size/5
    let pen=0
    const dir=axis==='x'?-sign:sign
    for(const ch of label) {
      const rows=ink[ch]
      if (!rows) { pen+=unit*2;continue }
      for(let j=0;j<5;j++) {
        const row=rows[j]
        for(let k=0;k<row.length;k++) {
          if (row[k]==='0') continue
          let m=k+1
          while(m<row.length&&row[m]==='1') m++
          const a=u+dir*(pen+k*unit),b=u+dir*(pen+m*unit)
          const top=v+(2.5-j)*unit,bt=top-unit
          this.face([plane(axis,a,bt,at),plane(axis,b,bt,at),plane(axis,b,top,at),plane(axis,a,top,at)],col,plane(axis,u,v,at-sign),light)
          k=m-1
        }
      }
      pen+=(rows[0].length+1)*unit
    }
    return this
  }

  geometry() {
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3))
    g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3))
    g.setAttribute('lit',new THREE.Float32BufferAttribute(this.l,1))
    g.setIndex(this.i)
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  }
}

export function paint() {
  const m = new THREE.MeshPhongMaterial({vertexColors:true,specular:0x384958,shininess:46})
  m.onBeforeCompile=(s)=>{
    s.vertexShader='attribute float lit; varying float vLit;\n'+s.vertexShader.replace('#include <color_vertex>','#include <color_vertex>\nvLit=lit;')
    s.fragmentShader='varying float vLit;\n'+s.fragmentShader
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vLit + 0.045);')
      .replace('#include <opaque_fragment>',`
        float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        outgoingLight+=vec3(.065,.109,.15)*edge*edge*edge*(.55+.45*normal.y);
        #include <opaque_fragment>`)
  }
  return m
}
export const meshOf=(f:Forge,m:THREE.Material)=>new THREE.Mesh(f.geometry(),m)
export function clearModel(root:THREE.Object3D,material:THREE.Material) {
  const gs=new Set<THREE.BufferGeometry>()
  root.traverse(o=>{if ((o as THREE.Mesh).isMesh&&(o as THREE.Mesh).material===material) gs.add((o as THREE.Mesh).geometry)})
  gs.forEach(g=>g.dispose())
  material.dispose()
}
export function child(parent:THREE.Object3D,x=0,y=0,z=0) {
  const g=new THREE.Group()
  g.position.set(x*.001,y*.001,z*.001)
  parent.add(g)
  return g
}
export function smooth(a:number,b:number,x:number) {
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
