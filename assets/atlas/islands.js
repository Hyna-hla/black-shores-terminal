import * as T from './third-party/three.module.min.js';
import {pavilion} from './pavilions.js';

export const islands = [
  { name:'听潮屿', latin:'Echo', x:0, z:2.32, scale:1.13, scene:'shores.png', residents:['aemeath','shorekeeper','cartethyia','iuno','mornye','sigrika','shu','surtr','lucielle'] },
  { name:'云帆岬', latin:'Sail', x:-5.64, z:-2.82, scale:.91, scene:'mist.webp', residents:['qingxiao','lily','hutao','si','sakiko','mutsumi','feiying','anna'] },
  { name:'星簇礁', latin:'Prism', x:5.4, z:-2.43, scale:.96, scene:'rinascita.jpg', residents:['denia','rover-female','rover-male','silver-wolf','morpheus','cinderella','elyms','lacrimosa','aya'] },
];
export const islandOf = id => Math.max(0,islands.findIndex(s=>s.residents.includes(id)));
export const seq = n => String(n+1).padStart(2,'0');
export const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
export const side = 3.85;
export const steps = 112;
const tau = Math.PI * 2;
const { sin,cos,hypot,abs } = Math;

// A sloping headland, its rain grooves and a sheltered platform share a continuous height field.
function relief(u,v,index) {
  const a = index*1.9;
  const x = u + .26*sin(v*2+a)+.13*sin(v*4.5-u);
  const z = v + .26*cos(u*2.3+a);
  const r = [hypot(x*.88, z*1.08), hypot((x-z*.65)*1.08,z*.97),
    hypot(x*.97,z*1.12)+.3*cos(4*Math.atan2(z,x))][index];
  const slope = .79 - r*.31 + .21*cos(u*1.8 + a)*sin(v*1.44)
    + .17*cos(3.2*x+z)*cos(1.75*v+a) - .09*v;
  const ridge = Math.exp(-((v+1.18)**2*.86+(u-.58+index*.51)**2*.23));
  const rock = .56 + .34*cos(u*3.5+v*1.5) + .18*sin(5*v+3*x);
  let y = slope+ridge*rock;
  for(let n=0;n<5;n++){
    const frequency = 4.1 * 1.91**n;
    y += .082/1.55**n * sin(frequency*x+a+n) * cos((frequency+.91)*z-n);
  }
  const pad = clamp((hypot(u,v)-1.63)/.56,0,1);
  return Math.max(-.12, (.67+.04*index)*(1-pad) + y*pad);
}

const filters = new Map();
function enamel(tone) {
  if(!filters.has(tone))filters.set(tone,new T.MeshStandardMaterial({color:tone,metalness:.14,roughness:.65}));
  return filters.get(tone);
}
const ink=0x1c2e49, white=0xf7f9f6, cobalt=0x226286, sun=0xf2bb63, ice=0x8ebce5;

function add(parent,shape,color,x,y,z) {
  const mesh = new T.Mesh(shape,enamel(color));
  mesh.position.set(x,y,z);
  mesh.receiveShadow = mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
function ring(parent,r,y,color,tube=.016) {
  const mesh=add(parent,new T.TorusGeometry(r,tube,6,96),color,0,y,0);
  mesh.rotation.x=Math.PI/2;
  return mesh;
}
function column(parent,x,y,z,r,h,color,top=r,facets=24) {
  return add(parent,new T.CylinderGeometry(top,r,h,facets),color,x,y+h/2,z);
}
function block(parent,x,y,z,w,h,d,color,angle=0) {
  const box=add(parent,new T.BoxGeometry(w,h,d),color,x,y+h/2,z);
  box.rotation.y=angle;
  return box;
}

function terrain(index) {
  const data = new Float32Array((steps+1)**2);
  const verts=[], colors=[], indices=[];
  const px = i => side*(2*i/steps-1);
  const rockColor = new T.Color();
  for(let j=0;j<=steps;j++)for(let i=0;i<=steps;i++){
    const n=j*(steps+1)+i;
    const y=data[n]=relief(px(i),px(j),index);
    verts.push(px(i),y,px(j));
    rockColor.set(y<.065?0x7cbeda:y<.135?0xd5ebe5:y<.38?0xa4bbce:y<.84?0xcddee5:0xf7f8f7);
    rockColor.multiplyScalar(.94+.06*sin(i*.6+j*1.3));
    colors.push(...rockColor.toArray());
    if(i===steps||j===steps)continue;
    const b=n+steps+1;
    indices.push(n,b,n+1,n+1,b,b+1);
  }
  const group = new T.Group();
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const surface=new T.MeshStandardMaterial({vertexColors:true,roughness:.97,flatShading:true});
  // Topographic ink is evaluated in object space so it follows every camera rotation.
  surface.onBeforeCompile = program => {
    program.vertexShader = 'varying float summit;\n'+program.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsummit=position.y;');
    program.fragmentShader='varying float summit;\n'+program.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\nif(summit<0.0) discard;\nfloat bands=abs(fract(summit*7.0)-.5);\ndiffuseColor.rgb*=1.0-.22*(1.0-smoothstep(.01,.062,bands));');
  };
  const land = new T.Mesh(geo,surface);
  land.castShadow = land.receiveShadow = true;
  group.add(land);
  const spire = pavilion(index);
  group.add(spire);
  const slicePlane=new T.Plane(new T.Vector3(0,0,-1),10);
  const paints = new Map();
  spire.traverse(node=>{
    if(!node.isMesh)return;
    if(!paints.has(node.material)){
      const coat=node.material.clone();
      coat.clippingPlanes=[slicePlane];
      coat.clipShadows=true;
      coat.side=T.DoubleSide;
      paints.set(node.material,coat);
    }
    node.material=paints.get(node.material);
  });
  const base = new T.Group();
  group.add(base);
  const shelf=block(base,0,-.48,-side,side*2,.48,1,ink);
  const ledger=block(base,0,-.09,-side,side*2,.075,1,ice);
  const cut = new T.BufferGeometry();
  const coords = new T.BufferAttribute(new Float32Array(6*(steps+1)),3);
  cut.setAttribute('position',coords);
  const wallIndices=[];
  for(let i=0;i<steps;i++){
    const k=i*2;
    wallIndices.push(k,k+1,k+2,k+1,k+3,k+2);
  }
  cut.setIndex(wallIndices);
  const wall=new T.Mesh(cut,new T.MeshBasicMaterial({color:sun,side:T.DoubleSide}));
  wall.frustumCulled=false;
  base.add(wall);
  const seams = new T.BufferGeometry();
  const lines = new T.BufferAttribute(new Float32Array(6*(steps+1)),3);
  seams.setAttribute('position',lines);
  const pen = new T.LineSegments(seams,new T.LineBasicMaterial({color:0x8c6a18,transparent:true,opacity:.42}));
  pen.frustumCulled=false;
  base.add(pen);
  const rim=ring(group,3.44,.012,cobalt,.012);
  const waves=ring(group,3.56,.019,white,.026);

  function slice(value) {
    const live=value!=null;
    base.visible=live;
    rim.visible=waves.visible=!live;
    const row=live? Math.round(steps*value/100):steps;
    geo.setDrawRange(0,row*steps*6);
    slicePlane.constant=group.position.z+px(row)*group.scale.z;
    if(!live)return;
    const z=px(row);
    for(const m of [shelf,ledger]){
      m.position.z=(z-side)*.5;
      m.scale.z=z+side;
    }
    const profile=[];
    for(let i=0;i<=steps;i++){
      const amp=Math.max(0,data[row*(steps+1)+i]);
      profile.push(amp);
      coords.setXYZ(i*2,px(i),-.47,z+.006);
      coords.setXYZ(i*2+1,px(i),amp,z+.006);
      lines.setXYZ(i*2,px(i),-.47,z+.014);
      lines.setXYZ(i*2+1,px(i),amp,z+.014);
    }
    coords.needsUpdate=lines.needsUpdate=true;
    return profile;
  }
  slice(null);
  const s=islands[index];
  group.position.set(s.x,0,s.z);
  group.scale.setScalar(s.scale);
  return {group, slice, wall, rim};
}

function soundings() {
  const plate=new T.Group();
  const chart=document.createElement('canvas');
  chart.width=chart.height=1536;
  const ctx=chart.getContext('2d');
  ctx.translate(768,768);
  ctx.lineWidth=1;
  ctx.strokeStyle='#3252863b';
  for(let i=-768;i<=768;i+=48)for(let k=-768;k<=768;k+=48){
    ctx.beginPath();ctx.moveTo(i-2,k);ctx.lineTo(i+2,k);ctx.moveTo(i,k-2);ctx.lineTo(i,k+2);ctx.stroke();
  }
  for(let i=0;i<5;i++){
    ctx.beginPath();ctx.arc(0,0,155+86*i,0,tau);
    ctx.setLineDash(i%2?[3,8]:[]);ctx.stroke();
  }
  ctx.setLineDash([]);
  for(let n=0;n<240;n++){
    ctx.rotate(tau/240);
    ctx.beginPath();ctx.moveTo(505,0);ctx.lineTo(n%10?511:526,0);ctx.stroke();
  }
  const texture=new T.CanvasTexture(chart);
  texture.colorSpace=T.SRGBColorSpace;
  const chartMesh=new T.Mesh(new T.PlaneGeometry(26,26),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}));
  chartMesh.rotation.x=-Math.PI/2;
  chartMesh.position.y=.008;
  plate.add(chartMesh);
  const ocean=new T.Mesh(new T.PlaneGeometry(40,40),new T.ShadowMaterial({opacity:.18}));
  ocean.rotation.x=-Math.PI/2; ocean.receiveShadow=true; plate.add(ocean);

  const buoys=[];
  for(let i=0;i<3;i++) {
    const a=islands[i],b=islands[(i+1)%3];
    const line=new T.QuadraticBezierCurve3(new T.Vector3(a.x,.07,a.z),
      new T.Vector3((a.x+b.x)*.7,.07,(a.z+b.z)*.7+.75),new T.Vector3(b.x,.07,b.z));
    const path=new T.Line(new T.BufferGeometry().setFromPoints(line.getPoints(80)),new T.LineDashedMaterial({
      color:cobalt,dashSize:.18,gapSize:.085,linewidth:1,
    }));
    path.computeLineDistances();
    plate.add(path);
    for(const f of [.45,.56]){
      const p=line.getPoint(f);
      const buoy=column(plate,p.x,.035,p.z,.084,.19,sun,.026,4);
      buoys.push(buoy);
    }
  }
  return plate;
}

export function buildSea(container) {
  const view=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  view.setPixelRatio(Math.min(devicePixelRatio,1.75));
  view.localClippingEnabled=true;
  view.shadowMap.enabled=true;
  view.shadowMap.type=T.PCFSoftShadowMap;
  view.shadowMap.autoUpdate=false;
  container.append(view.domElement);
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-10,10,7,-7,.1,150);
  const daylight=new T.DirectionalLight(0xfffafa,2.37);
  daylight.position.set(6,12,5);
  daylight.castShadow=true;
  daylight.shadow.mapSize.set(2048,2048);
  Object.assign(daylight.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:1,far:50});
  daylight.shadow.bias=-.00035;
  daylight.shadow.normalBias=.032;
  const fill=new T.DirectionalLight(0xb2d7ff,1.03);
  fill.position.set(-4,4,-5);
  const areas = islands.map((_,i)=>terrain(i));
  const chart=soundings();
  scene.add(daylight,fill,new T.HemisphereLight(0xf9fcff,0xa3b4de,1.47),chart,...areas.map(a=>a.group));

  const ray=new T.Raycaster();
  let ratio=1, w=0, h=0;
  function resize() {
    w=container.clientWidth;h=container.clientHeight;
    if(!w||!h)return;
    ratio=w/h;
    view.setSize(w,h,false);
  }
  function section(site,value) {
    chart.visible=value==null;
    let cross;
    for(const [i,area] of areas.entries()) {
      area.group.visible=chart.visible||i===site;
      const heights=area.slice(i===site?value:null);
      if(heights)cross=heights;
      area.rim.material=enamel(site===i?0xe9b565:0x83cadd);
    }
    view.shadowMap.needsUpdate=true;
    return cross;
  }
  function draw({heading,tilt,zoom,site,focus}) {
    const loc=islands[site];
    const bounds=Math.max(5.95,9.6/ratio);
    const close=chart.visible ? Math.max(2.65,3.12/ratio)*loc.scale : Math.max(4.12,4.94/ratio);
    const range=(bounds+focus*(close-bounds))/zoom;
    Object.assign(camera,{left:-range*ratio,right:range*ratio,top:range,bottom:-range});
    camera.updateProjectionMatrix();
    const target=new T.Vector3(loc.x*focus,.45+focus*(chart.visible?loc.scale*1.59-.45:.06),loc.z*focus);
    const theta=heading*Math.PI/180, elevation=tilt*Math.PI/180;
    camera.position.set(34*sin(theta)*cos(elevation),34*sin(elevation),34*cos(theta)*cos(elevation)).add(target);
    camera.lookAt(target);
    view.render(scene,camera);
    return islands.map(s=>{
      const p=new T.Vector3(s.x,.78*s.scale,s.z).project(camera);
      return {x:(p.x+1)*w/2,y:(1-p.y)*h/2};
    });
  }
  function pick(x,y) {
    const b=container.getBoundingClientRect();
    ray.setFromCamera({x:2*(x-b.left)/b.width-1,y:1-2*(y-b.top)/b.height},camera);
    const hits=ray.intersectObjects(areas.filter(a=>a.group.visible).map(a=>a.group),true);
    for (const hit of hits) {
      if(hit.point.y<0 && !areas.some(a=>a.wall===hit.object))continue;
      let parent=hit.object;
      while(parent.parent!==scene)parent=parent.parent;
      const i=areas.findIndex(a=>a.group===parent);
      if(i>=0)return {site:i,wall:hit.object===areas[i].wall};
    }
    return null;
  }
  container.dataset.triangles=areas.map(({group})=>group.children[1].children.reduce((sum,child)=>sum+child.geometry.attributes.position.count/3,0)).join(',');
  return { draw, resize, section, pick };
}
