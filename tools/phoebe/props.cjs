const {THREE:T}=require('./config.cjs'),{C,sides,V}=require('./skin.cjs');
function shape(){
 const p=[],norm=[],col=[],idx=[];
 function add(geo,color,x=0,y=0,z=0,rx=0,ry=0,rz=0){
   if(rx||ry||rz)geo.rotateX(rx).rotateY(ry).rotateZ(rz);geo.translate(x,y,z);
   const base=p.length/3,a=geo.attributes.position.array,b=geo.attributes.normal.array,c=color!==null?new T.Color(color):null,vc=geo.attributes.color?.array;
   for(let i=0;i<a.length;i+=3){
     p.push(a[i],a[i+1],a[i+2]);norm.push(b[i],b[i+1],b[i+2]);
     if(vc)col.push(vc[i],vc[i+1],vc[i+2]);else col.push(c.r,c.g,c.b);
   }
   if(geo.index)for(let k of geo.index.array)idx.push(base+k);else for(let k=0;k<a.length/3;k++)idx.push(base+k);
 }
 function orb(c,x,y,z,w,h,d,r=0,s=20){add(new T.SphereGeometry(1,s,Math.max(5,s/2)).scale(w,h,d),c,x,y,z,0,0,r)}
 function disc(c,x,y,z,w,h){add(new T.CircleGeometry(1,64).scale(w,h,.001),c,x,y,z)}
 function tube(c,r,points,k=20,q=7){add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a=>V(...a))),k,r,q),c)}
 function rod(c,from,to,r1,r2){const a=V(...from),b=V(...to),v=b.clone().sub(a),g=new T.CylinderGeometry(r2,r1,v.length(),14);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),v.normalize()));add(g,c,...a.lerp(b,.5).toArray())}
 return {p,norm,col,idx,add,orb,disc,tube,rod};
}
const rainbowPath=[
 //    x       z     roof  floor  half-thickness
    [-.028, .080, .635, .580, .014],
    [-.027, .137, .649, .560, .027],
    [-.022, .193, .663, .546, .040],
    [-.008, .244, .680, .542, .046],
    [ .019, .291, .701, .543, .048],
    [ .078, .339, .738, .548, .049],
    [ .181, .379, .783, .538, .054],
    [ .315, .414, .814, .496, .060],
    [ .486, .453, .815, .420, .068],
    [ .660, .492, .779, .316, .075],
    [ .820, .528, .706, .218, .079],
    [ .932, .552, .618, .172, .063],
    [ .987, .565, .507, .175, .038],
    [1.012, .570, .386, .251, .014]
];
function sampleStream(u){
  const t=Math.max(0,Math.min(1,u))*(rainbowPath.length-1);
  const i=Math.min(Math.floor(t),rainbowPath.length-2),f=t-i;
  return rainbowPath[i].map((b,j)=>{
    const a=rainbowPath[Math.max(i-1,0)][j],c=rainbowPath[i+1][j],d=rainbowPath[Math.min(i+2,rainbowPath.length-1)][j];
    return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
  });
}
const glintCoords=[[.119,.703,.427],[.259,.630,.481],[.450,.743,.547],[.565,.511,.582],[.663,.424,.607]];
function props(g){
 // Reference Image #4 (我坐好了): Warm matte honey-wood chair frame with calm royal-indigo cushion
 const chair=shape(),wood=0xbc8a56,rim=0xdec296,gold=0xe8cc92,navy=0x353264,pad=0x4f4b92,light=0x706cb8;
 const seatZ=-.121;
 function oval(color,w,h,d,y,z){
   const a=new T.CylinderGeometry(1,1,1,52,1).scale(w,h,d);chair.add(a,color,C,y,z);
   chair.orb(color,C,y+h*.46,z,w,.011,d,0,40);
 }
 oval(wood,.290,.030,.156,.087,seatZ);
 oval(rim,.294,.012,.160,.102,seatZ);
 oval(navy,.286,.030,.152,.118,seatZ);
 oval(pad,.280,.020,.146,.136,seatZ);
 for(let s of sides){
   for(let z of [-.195,-.009]){
    chair.rod(wood,[C+s*.215,.009,z],[C+s*.208,.095,z*.92],.020,.025);
    chair.rod(rim,[C+s*.215,.011,z],[C+s*.209,.081,z*.92],.016,.021);
    chair.orb(navy,C+s*.215,.008,z,.020,.009,.020,0,12);
   }
   chair.rod(wood,[C+s*.247,.09,-.154],[C+s*.268,.46,-.217],.021,.019);
   chair.orb(gold,C+s*.268,.45,-.217,.024,.024,.024);
 }
 chair.orb(wood,C,.384,-.245,.322,.200,.044,0,40);
 chair.orb(rim,C,.385,-.216,.311,.191,.039,0,40);
 chair.orb(navy,C,.387,-.201,.295,.173,.040,0,40);
 chair.orb(pad,C,.383,-.196,.281,.162,.046,0,40);
 chair.tube(light,.0035,Array.from({length:25},(_,k)=>[C+.279*Math.cos(k*Math.PI/24),.140,seatZ+.145*Math.sin(k*Math.PI/24)]));
 g.prop('Chair','Root',V(C,0,seatZ),chair);

 // Meridian of a rolled lip and a recessed, closed oral bowl. All coordinates
 // are in the bind space of Head. The mouth and the stream share a depth buffer.
 const mouth=shape(),cy=.624,cz=.259,rx=.102,ry=.102;
 const lip=0x301d19;
 const wall=[
   [1,-.0035,lip],[.985,-.001,lip],[.955,0,lip],[.920,-.001,lip],
   [.894,-.004,lip],[.883,-.007,lip],[.877,-.008,0x69302a],
   [.868,-.014,0x873e35],[.855,-.024,0x853b33],[.833,-.039,0x78322c],
   [.800,-.059,0x6f2c28],[.750,-.082,0x602522],[.665,-.110,0x52201f],
   [.530,-.134,0x451b1c],[.350,-.147,0x3e191b],[.16,-.153,0x391819]
 ];
 const sidesM=144;
 const bowl=new T.BufferGeometry(),mp=[],mc=[],mi=[];
 for(let i=0;i<wall.length;i++){
   const [r,d,hex]=wall[i],base=new T.Color(hex);
   for(let k=0;k<sidesM;k++){
     const angle=2*Math.PI*k/sidesM,c=Math.cos(angle),s=Math.sin(angle);
     const x=rx*r*c*(1-.035*r*s),y=ry*r*s;
     const z=cz+d-(.78*x*x+.27*y*y)*r;
     mp.push(C+x,cy+y,z);
     const light=i<6?1:1-.26*s;
     mc.push(base.r*light,base.g*light,base.b*light);
     const v=i*sidesM+k,w=i*sidesM+(k+1)%sidesM;
     if(i)mi.push(v-sidesM,w-sidesM,v, w-sidesM,w,v);
     if(i===wall.length-1)mi.push(v,w,wall.length*sidesM);
   }
 }
 mp.push(C,cy,cz-.155);mc.push(...new T.Color(0x37171b).toArray());
 bowl.setAttribute('position',new T.Float32BufferAttribute(mp,3));
 bowl.setAttribute('color',new T.Float32BufferAttribute(mc,3));
 bowl.setIndex(mi);bowl.computeVertexNormals();mouth.add(bowl,null);
 // The tongue sits behind the lower lip. Its own vertices retract during flow.
 mouth.orb(0xd37a78,C,cy-.058,cz-.038,.057,.026,.020,0,56);
 g.prop('OpenMouth','Head',V(C,cy,cz),mouth,2);
 const lashes=shape();
 // Geometry for viewers which cannot run the terminal's procedural strokes.
 for(const side of sides){
   function point(x,y){return [C+side*x,y,.257-.76*x*x]}
   function line(col,r,x0,y0,x1,y1){
     const points=Array.from({length:8},(_,i)=>point(x0+(x1-x0)*i/7,y0+(y1-y0)*i/7));
     lashes.tube(col,r,points,16,10);
     for(const p of [points[0],points[7]])lashes.orb(col,...p,r,r,r,0,12);
   }
   line(lip,.0074,.076,.717,.196,.721);
   line(lip,.0074,.076,.717,.169,.670);
   for(let k=0;k<3;k++)line(0xbf7773,.0035,.139+.016*k,.650,.129+.016*k,.628);
 }
 g.prop('Squint','Head',V(C,.695,.240),lashes,2);

 // One watertight sweep. The first rings are behind the pharynx. Each
 // section is normal to the bend in XZ, with independently curved top and
 // bottom silhouettes. No face-colour or screen-space continuation.
 const arc=shape(),geo=new T.BufferGeometry(),a=[],vc=[],ix=[],uv=[];
 const stops=[0xee4a32,0xf99525,0xf8ce27,0x41b84a,0x208ce4,0x393bb0,0x9949cd].map(h=>new T.Color(h));
 const path=rainbowPath;
 function section(t){
   return sampleStream(t/(path.length-1));
 }
 const N=(path.length-1)*8,M=64;
 for(let i=0;i<=N;i++){
   const t=i/8,[x,z,top,bot,thick]=section(t);
   const p=section(Math.max(0,t-.01)),q=section(Math.min(path.length-1,t+.01));
   const dx=q[0]-p[0],dz=q[1]-p[1],len=Math.hypot(dx,dz);
   for(let j=0;j<M;j++){
     const angle=j*Math.PI*2/M,f=(1-Math.cos(angle))*.5;
     const width=thick*Math.sin(angle);
     a.push(C+x-width*dz/len,top+(bot-top)*f,z+width*dx/len);
     uv.push(i/N,f);
     const k=f*stops.length,b=Math.min(stops.length-1,Math.floor(k));
     const col=stops[b].clone();
     if(b<stops.length-1)col.lerp(stops[b+1],T.MathUtils.smoothstep(k-b,.76,1));
     vc.push(...col.toArray());
     if(i){
       const v=(i-1)*M+j,w=(i-1)*M+(j+1)%M;
       ix.push(v,w,v+M,w,w+M,v+M);
     }
   }
 }
 for(const end of [0,N]){
   const [x,z,top,bot]=section(end/8);
   const cap=a.length/3,base=end*M;
   a.push(C+x,(top+bot)/2,z);vc.push(...stops[3].toArray());uv.push(end/N,.5);
   for(let j=0;j<M;j++){
     const v=base+j,w=base+(j+1)%M;
     if(end)ix.push(v,w,cap);else ix.push(w,v,cap);
   }
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(a,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(vc,3));
 geo.setIndex(ix);geo.computeVertexNormals();
 arc.add(geo,null);arc.uv=uv;
 g.prop('Spectrum','Head',V(C,.620,cz),arc,2);

 // World-space sparkles ride on the forward side of the stream.
 for(let k=0;k<5;k++){
   const b=shape(),[gx,gy,gz]=glintCoords[k],x=C+gx;
   const r=k%2===1?.024:.0155;
   if(k%2) b.orb(0xadd9fa,x,gy,gz,r,r,.008,0,16);
   else {
     const star=new T.Shape();
     star.moveTo(0,r*1.42);
     for(const [ex,ey,cx,cy] of [[r,0,.12,.15],[0,-1.42*r,.12,-.15],[-r,0,-.12,-.15],[0,1.42*r,-.12,.15]])
       star.quadraticCurveTo(cx*r,cy*r,ex,ey);
     b.add(new T.ShapeGeometry(star,6),0xfffae9,x,gy,gz);
   }
   g.prop('Glint'+k,'Head',V(x,gy,gz),b,2);
 }
}
module.exports=props;
module.exports.glintCoords=glintCoords;
module.exports.sampleStream=sampleStream;
