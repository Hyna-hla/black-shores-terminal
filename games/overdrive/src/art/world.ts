import * as T from 'three'
import {random,type Arena} from '../maps/schema'
import {addTerrain} from './terrain'
import {patternBoard} from './patternBoard'

function addSky(scene:T.Scene,m:Arena){
  const p=m.palette
  const night=['orbit','abyss','forge','neon'].includes(m.id)
  const sky=new T.Mesh(new T.SphereGeometry(225,32,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,depthTest:true,
    uniforms:{top:{value:new T.Color(p.sky)},low:{value:new T.Color(p.horizon)},sun:{value:new T.Color(p.sun)},light:{value:new T.Vector3(...p.light).normalize()},clouds:{value:!night},stars:{value:m.id==='orbit'}},
    vertexShader:`varying vec3 worldDir;
    void main(){worldDir=position;vec4 vp=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=vp.xyww;}`,
    fragmentShader:`
    varying vec3 worldDir; uniform vec3 top,low,sun,light; uniform bool clouds,stars;
    float hash(vec2 p) {vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    void main(){
      vec3 d=normalize(worldDir);float a=smoothstep(-.09,.77,d.y);vec3 col=mix(low,top,pow(a,.53));float s=max(dot(d,light),0.);
      if(clouds){
        vec2 st=d.xz/(max(.001,d.y+.10))*vec2(2.,3.);
        float g=.55*noise(st)+.27*noise(st*2.6+1.7)+.12*noise(st*6.6)+.06*noise(st*15.);
        float mask=smoothstep(.50,.56,g)*smoothstep(.02,.26,d.y);
        float sunward=noise(st+light.xz*.14)-noise(st);
        vec3 c=mix(mix(low,vec3(.42,.61,.84),.56),vec3(1.,.975,.935),smoothstep(.49,.665,g-sunward*.61));
        col=mix(col,c,mask*.94);
        col+=sun*(.17*pow(s,7.)+.34*pow(s,75.)+.83*smoothstep(.998,.9987,s));
      }
      if(stars){
        vec2 st=vec2(atan(d.x,d.z),asin(clamp(d.y,-1.,1.)))*102.;
        float v=hash(floor(st));float nearStar=1.-smoothstep(.01,.18,length(fract(st)-.5));
        col+=step(.972,v)*nearStar*mix(vec3(.36,.53,.9),vec3(1.),v);
      }
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`
  }))
  sky.frustumCulled=false;sky.renderOrder=90
  scene.add(sky)
}

function createWeather(scene:T.Scene,m:Arena){
  const id=m.id
  const snow=id==='summit',petal=id==='sakura',water=id==='abyss',rain=id==='neon',hot=id==='forge'
  const num=rain?1100:snow?650:water?350:petal?265:hot?410:80
  const rnd=random(7817),p=new Float32Array(num*3)
  const [W,D]=m.size
  for(let i=0;i<num;i++){p[3*i]=(rnd()-.5)*W;p[3*i+1]=rnd()*17;p[3*i+2]=(rnd()-.5)*D}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3))
  const c=petal?0xffaecb:water?0x8ef7f9:rain?0xa8d8ff:hot?0xff8836:id==='quarry'?0xffda88:0xffffff
  const sh=new T.ShaderMaterial({
    uniforms:{clock:{value:0},tint:{value:new T.Color(c)},speed:{value:rain?-14:snow?-1.45:petal?-1.1:water?.8:hot?1.78:-.24},size:{value:rain?80:snow?42:petal?65:water?47:hot?45:20},kind:{value:rain?1:petal?2:water?3:0},density:{value:rain?.36:petal?.9:snow?.84:water?.5:hot?.88:.56}},
    transparent:true,depthWrite:false,
    vertexShader:`uniform float clock,speed,size; uniform int kind; varying float alpha; varying float rnd;
    void main(){vec3 p=position;rnd=fract(abs(p.x*13.3+p.z*22.26));p.y=mod(p.y+clock*speed*(.8+ .4*rnd),17.);
    p.x+=sin(clock*(.64+rnd*.33)+p.z)*.57+cos(p.z*6.28+clock)*.32;
    if(kind==2)p.z+=cos(clock+p.x)*.89;
    vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
    gl_PointSize=clamp(size*(-1./v.z)*(.4+.7*rnd),1.,24.);
    alpha=smoothstep(.65,3.,-v.z)*(1.-smoothstep(18.,38.,-v.z)) * smoothstep(.02,.7,p.y);
    }`,
    fragmentShader:`uniform vec3 tint; uniform float density,clock;uniform int kind;varying float alpha;varying float rnd;
    void main(){vec2 p=gl_PointCoord-.5;float a=1.-smoothstep(.27,.48,length(p));
    if(kind==1)a=(1.-smoothstep(.01,.11,abs(p.x-p.y*.16)))*(1.-abs(p.y)*2.);
    if(kind==2){float s=sin(clock*1.6+rnd*12.),c=cos(clock*1.6+rnd*12.);p=mat2(c,-s,s,c)*p;
      a=1.-smoothstep(.35,.5,length(p*vec2(1.,1.65)));}
    if(kind==3)a*=smoothstep(.21,.36,length(p));
    gl_FragColor=vec4(tint,a*density*alpha);
    #include <colorspace_fragment>
    }`,
  })
  const points=new T.Points(g,sh);points.frustumCulled=false;scene.add(points)
  return (t:number,visible:boolean)=>{sh.uniforms.clock.value=t;points.visible=visible}
}

export function releaseTree(obj:T.Object3D){
  const resources=new Set<{dispose:()=>void}>()
  obj.traverse((node:any)=>{
    if(node.geometry)resources.add(node.geometry)
    if(node.shadow)resources.add(node.shadow)
    if(node.material)for(const mat of Array.isArray(node.material)?node.material:[node.material]){
      if(mat.map)resources.add(mat.map)
      resources.add(mat)
    }
  })
  resources.forEach(r=>r.dispose())
  obj.clear()
}
export function makeWorld(m:Arena,quality=2){
  const scene=new T.Scene()
  const p=m.palette
  scene.background=new T.Color(p.sky)
  scene.fog=new T.Fog(p.fog,13,m.id==='orbit'?136:m.id==='abyss'?65:m.id==='neon'?86:93)
  const skyLight=new T.HemisphereLight(p.ambient,p.bounce??0xbec3dc,p.fill??2.05)
  const sun=new T.DirectionalLight(p.sun,p.power??2.36)
  const s=Math.max(...m.size)*.77
  sun.position.set(...p.light).normalize().multiplyScalar(85)
  sun.castShadow=quality>0
  const shadow=sun.shadow
  // Terrain is static. Lock its shadow after the first render per arena.
  shadow.mapSize.setScalar(quality>1?2048:1024)
  Object.assign(shadow.camera,{near:4,far:178,left:-s,right:s,bottom:-s,top:s})
  shadow.camera.updateProjectionMatrix()
  shadow.bias=-.00017;shadow.normalBias=.036;shadow.radius=2
  shadow.autoUpdate=false;shadow.needsUpdate=true
  scene.add(sun,sun.target,skyLight)
  addSky(scene,m)
  addTerrain(scene,m)
  if(m.id==='range')scene.add(patternBoard())
  const weather=createWeather(scene,m)
  return {scene,sun,weather,dispose(){releaseTree(scene)}}
}
export function configureRenderer(renderer:T.WebGLRenderer){
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.outputColorSpace=T.SRGBColorSpace
  renderer.toneMapping=T.NoToneMapping
}

