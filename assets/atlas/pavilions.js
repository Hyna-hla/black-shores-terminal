import * as T from './third-party/three.module.min.js';

const tau=Math.PI*2;
const {sin,cos,sqrt,pow}=Math;
const ivory=0xfffdf1, silver=0xb1c6ce, brass=0xf7bb49, jade=0x2d9c97;
const chalk=0xe5f1fa, blue=0x1751af, ink=0x18344b, wood=0xc88959;
const v=(x,y,z)=>new T.Vector3(x,y,z);
const arc=(r,t,y=0,x=0,z=0)=>v(x+r*cos(t),y,z+r*sin(t));
const mix=(p,q,t)=>p.clone().lerp(q,t);
const palette=new Map();
function tone(c){
  if(!palette.has(c))palette.set(c,new T.Color(c));
  return palette.get(c);
}

// All ribs, tiles, columns and railings of a building are baked into three static batches.
// Geometry uses island-local units. Y=0 is the stone plinth.
function workshop() {
  const batches=[0,1,2].map(()=>({points:[],colors:[]}));
  function tri(a,b,c,color,batch=0) {
    const t=batches[batch],ink=tone(color);
    for(const pt of [a,b,c]){
      t.points.push(pt.x,pt.y,pt.z);
      t.colors.push(ink.r,ink.g,ink.b);
    }
  }
  function panel(a,b,c,d,color,batch=0) {
    tri(a,b,d,color,batch);tri(b,c,d,color,batch);
  }
  function beam(a,b,r,color,end=r,n=5,batch=0) {
    const axis=b.clone().sub(a).normalize();
    const cross=axis.clone().cross(Math.abs(axis.y)>.93?v(0,0,1):v(0,1,0)).normalize();
    const up=cross.clone().cross(axis);
    let c=a.clone().addScaledVector(cross,r),d=b.clone().addScaledVector(cross,end);
    for(let i=1;i<=n;i++){
      const f=i*tau/n;
      const vector=cross.clone().multiplyScalar(cos(f)).addScaledVector(up,sin(f));
      const p=a.clone().addScaledVector(vector,r),q=b.clone().addScaledVector(vector,end);
      panel(c,d,q,p,color,batch);
      if(end>0)tri(d,b,q,color,batch);
      c=p;d=q;
    }
  }
  function link(pts,r,color,n=4){
    for(let i=1;i<pts.length;i++)beam(pts[i-1],pts[i],r,color,r,n);
  }
  function loop(rad,y,r,color,x=0,z=0,n=56,start=0,sweep=tau){
    link(Array.from({length:n+1},(_,i)=>arc(rad,start+i*sweep/n,y,x,z)),r,color);
  }
  function floor(rad,y,h,color,x=0,z=0,n=64,top=rad){
    beam(v(x,y,z),v(x,y+h,z),rad,color,top,n);
  }
  function finish(){
    const result=new T.Group();
    for (const [i,{points,colors}] of batches.entries()){
      if(!points.length)continue;
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      geo.computeVertexNormals();
      const material=new T.MeshStandardMaterial({
        vertexColors:true,side:T.DoubleSide,roughness:[.58,.16,.26][i],metalness:[.12,.4,.02][i],
        transparent:i!==0,opacity:[1,.65,.44][i],depthWrite:i===0,
      });
      const mesh=new T.Mesh(geo,material);
      mesh.castShadow=i===0;mesh.receiveShadow=true;
      result.add(mesh);
    }
    return result;
  }
  return {tri,panel,beam,link,loop,floor,finish};
}

function terraces(b,index){
  const R=[1.69,1.7,1.62][index];
  b.floor(R,-.66,.69,0x8399ac);
  b.floor(R+.055,.03,.035,ivory);
  b.floor(R-.1,.065,.085,ink);
  b.floor(R-.08,.15,.032,ivory);
  b.loop(R-.075,.183,.013,brass);
  for(let i=0;i<84;i++){
    const t=i*tau/84;
    const x=arc(R-.098,t,.07);
    b.beam(x,arc(R-.098,t,.154),.012,silver);
    if(i%3===0&&Math.abs(t-tau/4)>.21){
      b.beam(arc(R-.14,t,.18),arc(R-.14,t,.266),.006,ink);
    }
  }
  // Keep an opening in both handrails above the stair landing.
  const gate=Math.asin(.32/(R-.14));
  for(const [y,r,metal] of [[.265,.009,brass],[.21,.004,silver]]){
    b.loop(R-.14,y,r,metal,0,0,76,tau/4+gate,tau-2*gate);
  }
  for(const side of [-1,1]){
    const z=(R-.14)*cos(gate);
    b.beam(v(.32*side,.181,z),v(.32*side,.268,z),.009,ink);
  }
  for(let j=0;j<12;j++){
    const z=R-.08+j*.062;
    const y=.18-j*.043;
    const p=v(-.32,y,z),q=v(.32,y,z);
    b.panel(p,q,q.clone().add(v(0,0,.063)),p.clone().add(v(0,0,.063)),ivory);
    b.panel(v(-.32,y-.044,z+.063),v(.32,y-.044,z+.063),v(.32,y,z+.063),v(-.32,y,z+.063),silver);
    if(j%3===0)for(const sign of [-1,1]){
      b.beam(v(.32*sign,y,z),v(.32*sign,y+.11,z),.009,ink);
    }
  }
  for(const s of [-1,1]){
    b.beam(v(s*.32,.29,R-.08),v(s*.32,-.19,R+.61),.01,brass);
    b.beam(v(s*.32,.265,(R-.14)*cos(gate)),v(s*.32,.29,R-.08),.01,brass);
    b.beam(v(s*.32,.158,R-.08),v(s*.32,-.323,R+.61),.027,ink);
  }
  for(let i=0;i<12;i++){
    const p=arc(R-.27,i*tau/12+.211,.19);
    if(p.z>1.22)continue;
    b.floor(.066,p.y,.135,ink,p.x,p.z,10,.048);
    b.floor(.053,p.y+.132,.035,brass,p.x,p.z,10,.044);
  }
}

// A rain garden under a triangulated double-curved shell. The top sinks towards a clear throat.
function rain(b){
  b.floor(1.32,.18,.09,blue);
  b.floor(1.29,.27,.035,ivory);
  b.floor(.66,.305,.026,ink);
  b.floor(.61,.331,.008,0x3ebcc7);
  for(const r of [.25,.37,.51,.59])b.loop(r,.343,.008,0xbffaff);
  // Two levels of walkways around the inner basin.
  for (const y of [.352,.81]) {
    for(let j=0;j<48;j++){
      const a=j*tau/48,c=(j+1)*tau/48;
      const r=y<.4?.72:.91;
      b.panel(arc(r,a,y),arc(r+.19,a,y),arc(r+.19,c,y),arc(r,c,y),j%2?wood:brass);
      b.beam(arc(r,a,y),arc(r,a,y+.078),.006,ink);
      b.beam(arc(r,a,y+.078),arc(r,c,y+.078),.008,ivory);
      b.beam(arc(r,a,y),arc(r,c,y),.014,ivory);
      if(y>.4&&j%4===0)b.beam(arc(r+.1,a,.31),arc(r+.1,c,y),.021,silver);
    }
  }
  for(let i=0;i<42;i++){
    const a=tau*i/42;
    b.beam(arc(1.21,a,.29),arc(1.38,a,.73),.021,ivory,.016,6);
    b.beam(arc(1.21,a,.29),arc(1.38,a+.128,.722),.011,brass,.006,4);
    if(i%7>1)b.panel(arc(1.17,a,.33),arc(1.17,a+.15,.33),arc(1.29,a+.15,.72),arc(1.29,a,.72),0x367a9c,1);
  }
  b.loop(1.38,.72,.038,ivory);
  const shell=(i,j)=>{
    const p=j/18,t=tau*(i+(j%2)*.5)/52;
    const a=Math.PI*(.045+.91*p);
    const r=.832+.577*cos(a);
    const top=.675+1.18*sin(a)+.17*sin(3*t+.35)*sin(a)**2+.24*p;
    return v(r*cos(t)+.21*p,top,r*sin(t)-.06*p);
  };
  const glass=[0x20497e,0x276595,0x4b90ae,0x78c1d4,0x346598,0xadd8de];
  for(let j=0;j<18;j++)for(let i=0;i<52;i++){
    const a=shell(i,j),c=shell(i+1,j),d=shell(i+1,j+1),e=shell(i,j+1);
    const tint=glass[(i*29+j*17+i*j)%glass.length];
    if(j%2){ b.tri(a,c,d,tint,1);b.tri(a,d,e,0x5096af,1);b.beam(a,d,.006,chalk); }
    else { b.tri(a,c,e,tint,1);b.tri(c,d,e,0x3e7ca8,1);b.beam(c,e,.006,chalk); }
    b.beam(a,c,.0066,j===15?brass:ivory);
    b.beam(a,e,.007,i%4===0?brass:chalk);
  }
  for(let i=0;i<13;i++){
    const rib=[];
    for(let j=0;j<=32;j++){
      const t=tau*i/13,p=j/32,a=Math.PI*(.045+.91*p),r=.837+.595*cos(a);
      rib.push(v(r*cos(t)+.21*p,.692+1.18*sin(a)+.17*sin(3*t+.35)*sin(a)**2+.24*p,r*sin(t)-.06*p));
    }
    b.link(rib,.016,ivory,6);
  }
  const collar=Array.from({length:53},(_,i)=>shell(i,14));
  b.link(collar,.02,brass,7);
  b.loop(.261,1.081,.016,brass,.21,-.06);
  for(let i=0;i<35;i++){
    const t=tau*i/35;
    const p=arc(.256,t,1.08,.21,-.06),q=arc(.147,t,.35,.21,-.06);
    b.beam(p,q,.014,i%3?0x70dff8:whiteWater,.022,5,2);
  }
}
const whiteWater=0xe6fdff;

// Fan-shaped vaults. Ruled seam strips sit above a dark curtain wall with vertical mullions.
function sails(b){
  b.floor(1.39,.18,.125,ink);
  b.floor(1.41,.305,.045,ivory);
  for(let i=0;i<64;i++){
    const a=i*tau/64,d=a+tau/64;
    b.panel(arc(1.27,a,.35),arc(1.27,d,.35),arc(1.19,d,.71),arc(1.19,a,.71),i%4?0x356385:0x48879f);
    b.beam(arc(1.285,a,.35),arc(1.2,a,.715),.013,brass);
  }
  b.floor(1.23,.71,.052,chalk);
  function fan(x,z,w,L,h,heading){
    function local(u,y,d){
      const px=x+u*cos(heading)-d*sin(heading),pz=z+d*cos(heading)+u*sin(heading);
      const offset=.52;
      return v(px*cos(offset)-pz*sin(offset),.746+y,pz*cos(offset)+px*sin(offset));
    }
    function at(t,f){
      const broad=w*(.085+.915*sin(t*1.46)),rise=h*(1-cos(t*1.51));
      return local(broad*f,rise*pow(Math.max(0,1-f*f),.72)+.112*sin(t*Math.PI),L*(t-.54)+.18*rise*(1-f*f));
    }
    for(let j=0;j<16;j++){
      const f=j/8-1,g=(j+1)/8-1;
      for(let i=0;i<20;i++){
        const t=i/20,u=(i+1)/20;
        b.panel(at(t,f),at(t,g),at(u,g),at(u,f),[0xfffdf8,0xf2efdd,0xddebf2,0xf4faff][(j*7+i)%4]);
        if(j%2===0)b.beam(at(t,f),at(u,f),.012,j===8?brass:ivory,.012,4);
        if(i%4===0)b.beam(at(t,f),at(t,g),.0038,silver);
      }
      const a=at(1,f),d=at(1,g);
      const p=local(.8*w*f,0,L*.41),q=local(.8*w*g,0,L*.41);
      b.panel(a,d,q,p,[0x244c71,0x356789,0x367699,0x305e87][j%4]);
      b.beam(a,d,.024,ivory,.024,7);
      b.beam(a,p,.009,j%3?0x81aab9:brass);
      for(const m of [.18,.39,.62,.81])b.beam(mix(a,p,m),mix(d,q,m),.006,ink);
    }
  }
  fan(-.58,-.6,.7,1.52,1.41,-.43);
  fan(.54,-.59,.73,1.59,1.69,-.11);
  fan(-.68,.39,.63,1.37,.9,-.13);
  fan(.44,.51,.68,1.5,1.12,.37);
  for(let i=0;i<9;i++){
    const t=tau/4+(i-4)*.065;
    b.beam(arc(1.31,t,.35),arc(1.32,t,.574),.01,ivory);
    if(i===8)break;
    b.panel(arc(1.15,t,.65),arc(1.15,t+.065,.65),arc(1.38,t+.065,.56),arc(1.38,t,.56),brass);
    b.beam(arc(1.38,t,.56),arc(1.38,t+.065,.56),.012,ivory);
  }
}

function grove(b){
  for(let i=0;i<48;i++){
    const a=tau*i/48,t=a+tau/48;
    b.panel(arc(1.05,a,.185),arc(1.28,a,.185),arc(1.28,t,.185),arc(1.05,t,.185),i%2?0x89c9c1:0x74b7bb);
    if(i%4===0)b.beam(arc(.25,a,.187),arc(1.27,a,.187),.009,brass);
  }
  const stems=[[-.47,-.42,2.7,.83],[.67,-.18,1.92,.67],[-.31,.75,1.32,.55]];
  for(const [n,[x,z,height,R]] of stems.entries()){
    b.floor(.42,.18,.11,ivory,x,z,24,.38);
    b.floor(.27,.26,height*.67,0x1e615c,x,z,24,.13);
    for(let k=0;k<16;k++){
      const a=tau*k/16;
      const trunk=f=>arc(.273-.14*f,a+.63*f,.26+height*.67*f,x,z);
      for(let j=0;j<7;j++){
        const node=trunk(j/7);
        b.beam(node,trunk((j+1)/7),.008,k%4?jade:brass);
        const tip=arc(.058,a+.55*j/7,node.y+.062,node.x,node.z);
        b.beam(node,tip,.048,[0x579579,0x98ae62,0x369380][(k*7+j)%3],.005,4);
      }
    }
    const crown=height+.22;
    const pos=(f,t)=>{
      const radius=R*(.19+.22*(1-f)**4+.81*f**5);
      return arc(radius,t+.61*f,crown*f+.22*(1-f)+.1*f**4*sin(t*6),x,z);
    };
    for(let k=0;k<24;k++){
      const a=k*tau/24;
      for(let j=0;j<13;j++){
        const p=pos(j/13,a),q=pos((j+1)/13,a);
        b.beam(p,q,.0125,k%3?ivory:brass,.01,5);
        if(j>6)b.beam(p,pos((j+1)/13,a+tau/24),.007,0x5fb9ba);
        if(j<8&&j%2===k%2){
          const l=arc(.044,a+.5,p.y+.08,p.x,p.z);
          b.beam(p,l,.05,[0x428879,0x618c60,0x478b99][(k+j)%3],.018,5);
        }
      }
      const outer=pos(1,a),near=pos(1,a+tau/24);
      b.beam(outer,near,.016,brass);
      const m=arc(R*.47,a+.61,crown-.14,x,z),q=arc(R*.47,a+tau/24+.61,crown-.14,x,z);
      b.panel(m,outer,near,q,k%2?0x64bdcb:0x477ba7,1);
      b.beam(m,outer,.012,ivory);
      b.beam(m,q,.012,ink);
      b.beam(m,arc(.06,a,crown-.09,x,z),.01,ivory);
    }
    b.loop(R*.48,crown-.14,.021,ivory,x,z);
    b.loop(R*.31,crown-.39,.023,brass,x,z);
    b.floor(.08,crown-.25,.28,blue,x,z,8,.005);
    b.floor(.308,.311+height*.52,.028,wood,x,z,32);
    b.loop(.302,.32+height*.52,.021,ink,x,z);
    b.loop(.283,.34+height*.52,.014,brass,x,z);
    const [tx,tz,th]=stems[(n+1)%3];
    function bridge(u,k,level){
      const bend=.15*sin(Math.PI*u)+k;
      return v(x*(1-u)+tx*u+(tz-z)*bend,level+.34+(height*(1-u)+th*u)*.52-.085*sin(u*Math.PI),z*(1-u)+tz*u-(tx-x)*bend);
    }
    for(let j=0;j<30;j++){
      const r=j/30,t=(j+1)/30;
      b.panel(bridge(r,-.085,0),bridge(t,-.085,0),bridge(t,.085,0),bridge(r,.085,0),j%2?wood:brass);
      for(const k of [-.085,.085]){
        b.beam(bridge(r,k,.082),bridge(t,k,.082),.008,ivory);
        b.beam(bridge(r,k,0),bridge(t,k,0),.015,ink);
        b.beam(bridge(r,k,0),bridge(r,k,.082),.006,ivory);
      }
    }
  }
}

export const halls=['潮心温室','风帆乐厅','星庭花园'];
export function pavilion(index){
  const b=workshop();
  terraces(b,index);
  [rain,sails,grove][index](b);
  const hall=b.finish();
  hall.position.y=.68+.04*index;
  return hall;
}
