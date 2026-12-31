'use strict';

// The same local joint curves drive live skinning, the exported clips and the
// WebGL fallback sheets. Coordinates are metres, +Z faces the viewer.
(() => {
  const pi = Math.PI, {sin,cos} = Math;
  const clamp = x => Math.max(0,Math.min(1,x));
  const ease = x => { x=clamp(x); return x*x*(3-2*x); };
  const ramp = (t,a,b) => ease((t-a)/(b-a));
  const gate = (t,a,b,c,d) => ramp(t,a,b)*ramp(t,d,c);
  const arc = (t,a,b) => {const u=clamp((t-a)/(b-a));return 4*u*(1-u)};
  const clips = {
    pig:{boop:1.1,flip:3.21,flop:4.35,hungry:3.6,poke:1.26},
    aemeath:{console:3.6,cool:4.2,leap:1.18,stretch:2.75}
  };
  const pins = {pig:['boop','flip','flop'],aemeath:['console','cool','stretch']};
  const rig = {
    pig:[
      ['Root',null,0,.4,-.03], ['Body','Root',0,.39,-.04],
      ['Head','Body',0,.44,.105], ['Nose','Head',0,.403,.445],
      ['Tail','Body',0,.511,-.508], ['Curl','Tail',.01,.565,-.557]
    ],
    aemeath:[
      ['Root',null,-.009,.55,.04], ['Body','Root',-.009,.146,.065],
      ['Head','Body',-.009,.48,.065], ['Tuft','Head',-.009,1.02,.05],
      ['Pony','Head',.012,.874,-.266], ['PonyMid','Pony',.018,.621,-.353],
      ['PonyTip','PonyMid',.023,.348,-.388], ['Tail','Body',-.009,.141,-.09]
    ]
  };
  for (const s of [-1,1]) {
    const k=s<0?'R':'L';
    rig.pig.push(['Ear'+k,'Head',s*.235,.745,.218],
      ['Fore'+k,'Body',s*.198,.203,.234],['Hind'+k,'Body',s*.186,.203,-.31]);
    rig.aemeath.push(['Lock'+k,'Head',-.009+s*.276,.63,.155],
      ['Arm'+k,'Body',-.009+s*.177,.439,.079],
      ['Paw'+k,'Arm'+k,-.009+s*.223,.353,.098],
      ['Foot'+k,'Body',-.009+s*.105,.119,.091]);
  }

  // Centres at the sole of each hoof or the middle of each round paw.
  // They also define where the contact shadows meet the projected ground.
  const soles={
    pig:{ForeR:[-.202,0,.244],ForeL:[.202,0,.244],HindR:[-.19,0,-.315],HindL:[.19,0,-.315]},
    aemeath:{FootR:[-.116,.068,.124],FootL:[.098,.068,.124]}
  };
  // Undo the parent's YXZ rotation and scale, including its pivot. Solve
  // in actor space before camera yaw so pitch and breathing never lift a
  // supporting leg. Feet stay on the original skeleton, including in GLB.
  function toLocal([x,y,z],[,,px,py,pz],[a,b,c,dx,dy,dz,sx=1,sy=1,sz=1]){
    x-=px+dx;y-=py+dy;z-=pz+dz;
    const u=cos(b)*x-sin(b)*z,v=sin(b)*x+cos(b)*z;
    const w=cos(a)*y+sin(a)*v;
    return [px+(cos(c)*u+sin(c)*w)/sx,py+(cos(c)*w-sin(c)*u)/sy,pz+(cos(a)*v-sin(a)*y)/sz];
  }
  const pivots=Object.fromEntries(Object.entries(rig).map(([id,bones])=>
    [id,Object.fromEntries(bones.map(b=>[b[0],b]))]));
  function plant(id,b,key,phase,stride,length,run,weight,sit=0){
    if(weight<.0001)return;
    const pig=id==='pig',joint=b[key],sole=soles[id][key],bones=pivots[id];
    const [x,y,z]=sole,[,,,py,pz]=bones[key];
    const u=phase-Math.floor(phase),stance=.592-.087*run;
    const q=clamp((u-stance)/(1-stance));
    // Equal velocities either side of toe-off and touchdown. Only the
    // swing leg lifts. The opposite foot still supports the fast trot.
    const swing=q*q*q*(10+q*(6*q-15));
    const arc=16*q*q*(1-q)*(1-q)*stride;
    const reach=length*(stance*.5-u+swing);
    const lift=arc*((pig?.055:.049)+run*.029)*(1.19-.38*q);
    const a=-Math.atan2(reach,pig?.205:.136)+(.31-.57*q)*arc+.35*sit;
    const ca=cos(a),sa=sin(a);
    // A hoof has a flat contact patch with rounded edges. A paw rolls on
    // an ellipsoid. Compensate for their different radii as the heel lifts.
    const floor=pig?Math.hypot(.008,.052*sa)-.008:Math.hypot(.067*ca,.091*sa);
    const ankle=[x+Math.sign(x)*.026*sit,floor+lift,z+reach+.148*sit];
    const goal=toLocal(toLocal(ankle,bones.Root,b.Root),bones.Body,b.Body);
    const target=[a,0,0,goal[0]-x,goal[1]-py-ca*(y-py)+sa*(z-pz),goal[2]-pz-sa*(y-py)-ca*(z-pz)];
    for(let i=0;i<6;i++)joint[i]+=(target[i]-joint[i])*weight;
  }
  // Euler YXZ, then local offset and optional scale. The whole-arm and
  // shoulder rotations are kept separate from toe lift and trailing hair.
  function sample(id, action, t, live={}) {
    const {phase=0,walk=0,clock=t,hit={},sway=0,look=0,tilt=0,calm=false}=live;
    const a=action, h=hit.amount||0, pair=hit.pair||0, side=hit.side||1;
    const rub=calm?0:live.rub||0, nuzzle=rub*(live.nuzzle||0);
    const w=walk*(1-h), step=sin(phase), beat=sin(clock*3.4), soft=calm?.38:1;
    const {run=0,bank=0,drive=0,brake=0}=live;
    const stride=soft*w, bob=stride*(.009-(.013+.006*run)*cos(phase*2-.42));
    const travel=soft*(1-h)*(live.travel??(id==='pig'?.36:.29)*walk);
    const balance=soft*(.073*drive+.034*run*walk);
    const turnLean=soft*bank*(1-h);
    const b={}, fx={};
    const reach=s=>h*(pair+(1-pair)*(s===side?1:0));
    const f={joints:b,fx,yaw:live.yaw||0,opacity:1,smile:0,cross:0,mouth:0,
      size:id==='pig'?111:106, elevation:id==='pig'?.18:.098,ground:id==='pig'?48:58};
    if(id==='pig'){
      const flip=a==='flip'?gate(t,.36,.79,2.43,2.88):0;
      const takeoff=a==='flip'?arc(t,.29,.94)+arc(t,2.32,3.00):0;
      const flop=a==='flop'?gate(t,1.17,1.54,3.81,4.24):0;
      const faint=a==='flop'?gate(t,.24,.98,1.24,1.64):0;
      const poke=a==='poke'?gate(t,.13,.22,.6,.92):0;
      const hungry=a==='hungry'?gate(t,.24,1.81,2.55,3.49):0;
      const tap=a==='boop'?gate(t,.03,.28,.64,1.02):0;
      const shake=a==='poke'?sin((t-.14)*39)*gate(t,.13,.19,.34,.76):0;
      const bounce=a==='boop'?arc(t,.21,.57):0;
      const turn=a==='flip'?ramp(t,.35,.8)+ramp(t,2.42,2.89):0;
      const spread=flop*.98, dir=tap?1:side;
      f.yaw+=.08*sin(clock*1.7)*soft-.11*tap+.07*shake;
      f.cross=flop;
      f.smile=Math.max(tap,h,rub,gate(t,.92,1.17,1.92,2.18)*flip,
        Math.pow(Math.max(0,cos(clock*1.87+.62)),230));
      f.opacity=1-.81*hungry;
      f.elevation+=.034*flip;
      const lean=(stride*step*.043+sway*.045)*soft+dir*(h+tap)*.078;
      const land=a==='flip'?arc(t,.93,1.18)+arc(t,2.995,3.21):0;
      const coil=a==='flip'?arc(t,.035,.29)+arc(t,2.09,2.32):0;
      const press=soft*(.033*coil+.028*land+.016*brake);
      const rise=bob+.155*takeoff-.115*flop+.055*faint+.021*bounce-.02*poke-press;
      const squash=.025*beat*soft+.035*(hit.load||0)-.12*flop-.084*poke;
      b.Root=[-.038*faint+balance,0,pi*turn+lean+.022*shake-.073*turnLean, .028*shake,rise,.0];
      b.Body=[.025*stride*cos(phase*2)+.07*hungry-.064*(tap+h),0,.018*beat*soft,0,.005*beat,0,
        1-squash*.44+press*.52,1+squash-press,1-squash*.43+press*.41];
      b.Head=[tilt*.08-.15*faint+.10*hungry-.084*(tap+h)+.044*flop-.18*rub,look*.14+shake*.08+.17*nuzzle,.037*beat-.07*flop-.13*nuzzle];
      b.Head[0]+=.034*stride*cos(phase*2-.94)-balance*.54+.053*brake*soft;
      b.Head[1]+=.17*turnLean;
      b.Nose=[.05*beat,0,0,0,.004*beat+.012*rub,.017*(tap+h)+.005*beat+.013*rub];
      b.Tail=[.12*beat+.24*poke,.35*sin(clock*5.3)+.43*step*stride, .28*cos(clock*4.5)];
      b.Tail[1]+=.46*turnLean;
      b.Curl=[.22*sin(clock*6-.6),.25*sin(clock*5.3-.45)+.33*turnLean,.38*cos(clock*4.5-.75)];
      for(const s of [-1,1]){
        const k=s<0?'R':'L', contact=Math.max(reach(s),s<0?tap:0);
        const kick=(s*step*.54*stride+.20*sin(15*t+s)*flip)*soft;
        const lift=Math.max(0,s*cos(phase))*.073*stride;
        const twitch=rub*(.24+.18*sin(14*clock+.75*s));
        b['Ear'+k]=[.11*beat+.45*poke-.17*contact-twitch,.12*s*shake,s*(.10*beat+.38*takeoff+.26*faint+.20*flop+.17*stride*cos(phase*2-.3)+twitch)];
        b['Ear'+k][0]+=.16*stride*sin(phase*2-1.18)+soft*(.22*land-.17*drive)+s*.15*turnLean;
        b['Fore'+k]=[-kick-1.08*contact-spread,0,s*((.17-.52*pair)*contact+.18*flop),s*(.044-.126*pair)*contact,
          lift+.016*contact+.029*flop,.041*contact+.035*flop];
        b['Hind'+k]=[kick+spread,0,s*(.09*flop+.10*takeoff),0,Math.max(0,-s*cos(phase))*.073*stride+.023*flop,-.024*flop];
        const weight=1-Math.max(flip,takeoff,flop),u=phase/(2*pi)+(s>0?.5:0);
        plant(id,b,'Fore'+k,u,stride,travel,run,weight*(1-contact));
        plant(id,b,'Hind'+k,u+.5,stride,travel,run,weight);
      }
      fx.plus=Math.max(tap,hit.paper?0:h*ramp(hit.age||0,560,330));
      fx.plusPhase=a==='boop'?clamp((t-.24)/.73):clamp(((hit.age||0)-90)/360);
      fx.poke=a==='poke'?gate(t,0,.085,1.13,1.26):0;
      fx.stab=poke;fx.hungry=hungry;
      fx.spirit=a==='flop'?gate(t,1.72,2.13,3.47,3.95):0;
      fx.drift=ramp(t,1.72,3.97);
      fx.land=a==='flop'?arc(t,1.42,1.83):land;
      fx.air=takeoff;fx.roll=Math.max(flip,flop);
    } else {
      const game=a==='console', fan=a==='cool', jump=a==='leap', stretch=a==='stretch';
      const play=game?gate(t,0,.42,2.43,2.79):0;
      const breeze=fan?gate(t,.12,.69,3.48,4.13):0;
      const sit=Math.max(play,breeze);
      const pat=game?gate(t,1.37,1.78,2.32,2.63):0;
      const pre=jump?arc(t,.025,.27):game?arc(t,2.31,2.62):0;
      const air=jump?arc(t,.23,.91):game?arc(t,2.59,3.19):0;
      const land=jump?arc(t,.9,1.17):game?arc(t,3.17,3.49):0;
      const yawn=stretch?gate(t,.22,.78,1.84,2.6):0;
      const squish=pre+.71*land+pat*.33*(1+sin(t*19));
      const gust=breeze*(.91+.09*sin(14*t)), push=(.23*sin(clock*5.1)+.06*sin(clock*10.6))*soft;
      const tapping=play*soft, wag=sin(phase+.48)*stride;
      f.yaw+=.044*beat*soft-.093*breeze+.075*sin(t*6)*play;
      f.mouth=Math.max(.52*play+.21*tapping*sin(t*11),breeze*gate(t,.55,1.2,2.53,3.36),air,.75*yawn,pair*h);
      f.smile=Math.max(pat,air,h,rub);
      f.mouth=Math.max(f.mouth,.48*rub);
      b.Root=[.014*beat+balance*.54,0,.036*beat*soft-.042*wag+.047*pat*sin(18*t)+.043*sway-.075*turnLean,0,
        bob+.183*air-.044*squish-.054*sit+.019*yawn-.026*brake*soft,0];
      b.Body=[.025*beat+.027*stride-.10*sit-.10*yawn+.035*squish,0,.016*step*stride,0,
        .005*beat,0,1+.078*squish,1-.088*squish-.078*sit+.033*yawn,1+.02*squish];
      b.Head=[.032*beat+.11*tilt+.12*play-.15*gust-.15*yawn+.087*squish-.095*rub, .14*look+.042*pat*sin(t*15)+.15*nuzzle,
        -.041*beat-.085*(pair*h+yawn)+.064*pat*sin(18*t)-.17*nuzzle,0,-.019*squish+.007*air+.017*rub,0];
      b.Tuft=[.09*sin(8*clock),.09*beat,.23*sin(clock*4.2)+.5*gust-.19*sway];
      b.Head[0]+=.024*stride*sin(phase*2-.83)+.058*brake*soft;
      b.Head[1]+=.19*turnLean;
      b.Tuft[0]+=.25*stride*sin(phase*2-1.35)-.30*soft*drive;
      b.Pony=[.064*beat+.12*air+.10*sit,0,.07*push+.33*gust+.17*sway+.09*wag+.24*nuzzle];
      b.PonyMid=[.067*sin(clock*3.4-.7)+.16*air,.046*beat,
        .18*push+.26*gust+.094*sin(15*clock-.9)*gust+.13*sway+.09*wag];
      b.PonyTip=[.065*sin(clock*3.4-1.3)+.09*air,.06*beat,
        .14*sin(clock*4.1-1.23)*soft+.17*gust*sin(15*clock-1.7)+.09*sway];
      b.Pony[2]+=.21*turnLean;
      b.PonyMid[2]+=.19*turnLean;
      b.PonyTip[2]+=.13*turnLean;
      b.Pony[0]+=.14*stride+.09*soft*drive;
      b.PonyMid[0]+=.09*stride*sin(phase*2-.78)-.13*soft*brake;
      b.PonyTip[0]+=.11*stride*sin(phase*2-1.66)-.19*soft*brake;
      b.Tail=[.21*sin(clock*4.2)+.34*sit,.54*sin(clock*3.2)+.14*sway+.45*rub*sin(clock*9),.11*beat];
      for (const s of [-1,1]) {
        const k=s<0?'R':'L', contact=reach(s), kick=s*step*stride;
        const thumb=tapping*sin(t*23+s*1.56);
        b['Lock'+k]=[.095*beat+.12*air-.10*gust,.09*s*beat,
          s*.04+.39*gust+.09*gust*sin(clock*15+s)+.092*sway+.068*wag];
        b['Arm'+k]=[-s*.49*cos(phase-.16)*stride-.63*contact-.46*play-.18*breeze-.39*yawn-.53*rub,
          s*(-.28*play+.14*contact), s*(.10*beat+.41*air+.64*yawn+(.22-.67*pair)*contact-.45*play-.19*breeze),
          s*(.009*air+.014*yawn+(.018-.072*pair)*contact-.017*play),(.048-.038*pair)*contact+.023*air+.009*thumb-.037*play+.041*rub,
          .084*contact+.109*play+.071*breeze];
        b['Paw'+k]=[-.28*contact-.22*play-.11*thumb,0,s*(-.17*play+.17*yawn),0,.007*thumb,.028*(play+contact)];
        b['Foot'+k]=[-.52*kick+.35*sit+.28*air,0,s*(.09*sit+.13*air),
          .026*s*sit, .042*Math.max(0,s*cos(phase))*stride+.023*air+.021*sit,.148*sit+.037*kick];
        plant(id,b,'Foot'+k,phase/(2*pi)+(s>0?.5:0),stride,travel,run,1-air,sit);
      }
      fx.pad=play;fx.pat=pat;fx.fan=breeze;fx.gust=gust;fx.air=air;fx.land=land;
      fx.heart=Math.max(yawn,hit.paper?0:h*pair);fx.pads=sit;
    }
    fx.rub=rub;
    return f;
  }

  // Two independent pages: normal following never needs to decode the
  // performances. Give the shortest airborne poses more samples per second.
  const sheet={columns:12,cell:192,frames:{}};
  for(const [id,actions] of Object.entries(clips)){
    const table=sheet.frames[id]={};
    let i=0;
    const add=(page,key,count,duration)=>{
      table[key]={page,first:i,count,duration};i+=count;
    };
    add('fallback','idle',28,3.7);
    for(const k of ['front','walk','back','run'])add('fallback',k,18,.72);
    for(const k of ['touch','catch'])add('fallback',k,9,.16);
    add('fallback','pet',13,1);
    i=0;
    for(const [key,d] of Object.entries(actions)){
      const hz={flip:22,leap:24,console:19,hungry:11,cool:14}[key]??16;
      add('actions',key,Math.ceil(d*hz),d);
    }
  }
  function atlasPose(id,key,frame){
    const {page,count,duration}=sheet.frames[id][key];
    const contact=key==='touch'||key==='catch',pet=key==='pet';
    const u=frame/(count-(contact||pet?1:0)),t=duration*u;
    const walk=['walk','run','back','front'].includes(key),run=key==='run';
    const neutral=id==='pig'?-.68:-.145;
    const yaw=({walk:-1.36,run:-1.45,front:-.19,back:-2.97,flop:.73,poke:.73,
      touch:id==='pig'?-.54:-.21,catch:0,cool:-.28,console:-.12})[key]??neutral;
    return sample(id,page==='actions'?key:'',t,{yaw,phase:u*2*pi,walk:+walk,run:+run,
      travel:run?.39:id==='pig'?.33:.27,rub:+pet,nuzzle:2*u-1,
      hit:contact?{amount:u,pair:+(key==='catch'),side:-1,age:t*1000}:{}});
  }
  const api={rig,soles,clips,pins,sample,sheet,atlasPose};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else window.PalRig=api;
})();
