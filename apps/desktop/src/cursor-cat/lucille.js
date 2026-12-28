'use strict';
// Timed channels use the original frame durations. Cubic interpolation also bridges the last-to-first seam.
(() => {
  const sat=(n,a=0,b=1)=>Math.min(b,Math.max(a,n)),mix=(a,b,t)=>a+(b-a)*t;
  const ease=n=>{n=sat(n);return n*n*(3-2*n)};
  const rad=Math.PI/180;
  const gentle=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const A=LucilleClips.dance, B=LucilleClips.laugh;
  function track(keys,end,ms) {
    const t=((ms%end)+end)%end,n=keys.length;
    let i=0,j=n;
    while(i+1<j){const m=(i+j)>>1; if(keys[m][0]<=t)i=m;else j=m}
    const tangent=keys===A?LucilleClips.dDance:LucilleClips.dLaugh;
    const k=(i+1)%n,b=keys[i],c=keys[k];
    const span=(c[0]-b[0]+end)%end, u=(t-b[0])/span;
    const curve=[0],v=ease(u),m=u*(1-u)*span;
    for(let q=1;q<b.length;q++){
      curve.push(mix(b[q],c[q],v)+m*((1-u)*tangent[i][q]-u*tangent[k][q]));
    }
    return curve;
  }
  // Join a cheer on the closest beat travelling in the same direction.
  // Measure in eye space so this also works while turning the upper body.
  function matchCheer(p){
    if(!p)return 0;
    let best=Infinity,phase=0;
    for(let i=0;i<30;i++){
      const t=500*i/30,c=track(B,500,t);
      const e=3.8*(p[1]-c[1])**2+153*(p[19]-c[19])**2+
        .29*(p[3]-c[3])**2+.16*((p[5]-c[5])**2+(p[6]-c[6])**2)+
        .07*((p[7]-c[7])**2+(p[8]-c[8])**2);
      if(e<best){best=e;phase=t}
    }
    return phase;
  }
  const TAU=Math.PI*2;
  const windowed=(a,b,c,d,t)=>ease((t-a)/(b-a))*(1-ease((t-c)/(d-c)));
  // Stance and swing share a continuous velocity at toe-off and heel strike.
  class Stride {
    phase=0; amount=0; speed=0; dir=0; depth=0; run=0;
    advance(vx,vy,dt){
      const raw=Math.hypot(vx,vy);
      const damp=(a,b,k)=>mix(a,b,1-Math.exp(-dt/k));
      this.speed=damp(this.speed,Math.min(470,raw),raw<this.speed?.023:.038);
      if(raw>7){
        this.dir=damp(this.dir,vx/raw,.085);
        this.depth=damp(this.depth,vy/raw,.078);
      }
      if(this.speed>=11)this.on=true;
      if(this.speed<5.1)this.on=false;
      this.amount=damp(this.amount,+!!this.on,this.on?.042:.089);
      this.run=damp(this.run,ease((this.speed-101)/175),.087);
      const run=this.run;
      const hz=.68+1.04*Math.tanh(this.speed/58)+.94*run;
      const delta=dt*hz;
      if(this.on)this.phase=(this.phase+delta)%1;
      else this.phase=(this.phase+Math.min(delta*1.5,(.5-this.phase%.5)%.5))%1;
      const stance=.609-.151*run;
      const extent=Math.min(.213+.082*run,this.speed/(95*hz))*.91;
      const step=this.amount*(.24+.76*ease(this.speed/44));
      const foot=side=>{
        const u=(this.phase+(side>0?.5:0))%1;
        const a=sat((u-stance)/(1-stance));
        const arc=16*a*a*(1-a)*(1-a);
        const disp=(stance*.5-u+a*a*a*(10+a*(6*a-15)))*extent*this.amount;
        const lift=arc*(1.16-.34*a)*(.044+.029*run)*step;
        const roll=arc*(.5-1.01*a)*step;
        return {lift,disp,roll,knee:arc*step,drive:Math.cos(TAU*(u+.016))*step};
      };
      const a=this.phase*TAU;
      return {L:foot(-1),R:foot(1),step,run,dir:this.dir,depth:this.depth,phase:a,
        shift:-Math.sin(a-.12)*step,bob:-Math.cos(2*a-.26)*step,
        body:Math.cos(a-.22)*step};
    }
  }
  // A chain of tangent angles keeps the length of the tail independent
  // of its bend. Each link has angular velocity, with less stiffness and
  // a delayed impulse towards the tip. Units match the original mesh.
  class Tail {
    constructor(){
      this.links=Array.from({length:16},()=>({v:0,w:0}));
      this.line=new Float32Array(51);
      this.drive=0;
    }
    step(dt,p) {
      const xyz=this.line;
      const [sway,bob,roll,torso]=p.body;
      const [heading,rate]=p.heading;
      const [motion,run,jump]=p.detail;
      const [charge,air,land]=p.spring;
      const hit=p.hit;
      const m=this.links.length,t=p.t;
      let x=-.050+sway-.094*torso+.040*roll,y=.270+bob-.048*roll,z=-.119+.037*torso;
      xyz[0]=x;xyz[1]=y;xyz[2]=z;
      const prev=this.drive;
      this.drive=mix(prev,p.step,1-Math.exp(-dt/.100));
      const walk=this.drive;
      const spin=Math.tanh(rate/6);
      const braking=Math.max(0,(prev-walk)/dt);
      this.swish=(this.swish||0)*Math.exp(-dt/.238)+braking*dt;
      const sideView=Math.sin(heading)**2;
      // The root starts backwards and down. At rest the middle traces a
      // shallow S, while turns, footfalls and a paw landing travel outwards.
      for(let i=0;i<m;i++){
        const bone=this.links[i],u=(i+.5)/m;
        const end=ease((u-.48)/.52);
        const delay=hit.age-155*u;
        const flick=hit.amount*(windowed(4,88,118,242,delay)-.66*windowed(127,212,250,460,delay));
        const step=Math.sin(t*7.64-3.6*u+.62*p.stride[3]);
        const settle=Math.sin(2.05*t-2.9*u)+.34*Math.sin(3.78*t-4.7*u+.4);
        const tick=Math.pow(.5+.5*Math.sin(t*1.64-.7*u),7)*Math.sin(t*8.8-3.2*u);
        const sweep=motion*(.25*settle+.11*Math.sin(t*.78-2.1*u)+.32*end*tick);
        const trail=.74-.73*sideView+.19*Math.sin(2*heading)+.29*Math.sin(4*t-2.02*u);
        const phi=mix(1.07+.26*Math.sin(u*3)+sweep,trail,walk)
          -motion*spin*(.23+.83*u)+motion*(.11*p.beat[0]+.18*flick*hit.side+.13*jump);
        // Orient the last few links upwards even at a gallop. Avoid a sharp
        // hinge at the root or at the point where the tail clears the legs.
        const curve=-.91+1.55*ease(u)+.36*end+.14*Math.sin(4.3*u+.8);
        const rest=curve+motion*((.14+.47*u)*Math.sin(t*2.20-2.5*u)
          +(.094+.21*u)*Math.sin(t*3.46-4.3*u)+.37*tick*end+.20*end*Math.sin(t*1.18-2.5*u));
        const chase=-.44+.58*ease(u)+.33*end+.17*run+
          motion*((.25+.36*u)*Math.sin(t*5.12-3.64*u)+.19*step+.12*end*tick);
        const pitch=sat(mix(rest,chase,walk)+motion*(.45*flick+.22*p.beat[0]+.25*air
          -.36*land-.15*charge+.48*this.swish*end+.15*Math.sin(3.9*t-5*u)*p.raise),-1.14,1.36);
        const omega=32-17*u;
        if(bone.phi===undefined){bone.phi=phi;bone.pitch=pitch}
        bone.v+=dt*(omega*omega*(phi-bone.phi)-1.52*omega*bone.v);
        bone.w+=dt*(omega*omega*(pitch-bone.pitch)-1.42*omega*bone.w);
        bone.phi+=bone.v*dt;bone.pitch=sat(bone.pitch+bone.w*dt,-1.22,1.40);
        const span=.363/m,flat=span*Math.cos(bone.pitch);
        x-=flat*Math.sin(bone.phi);
        z-=flat*Math.cos(bone.phi);
        y+=span*Math.sin(bone.pitch);
        xyz[3*i+3]=x;xyz[3*i+4]=y;xyz[3*i+5]=z;
      }
      return xyz;
    }
  }

  class LucilleController {
    constructor({x,y,scale},preview=false) {
      this.px=x;this.py=y;this.scale=scale;this.preview=preview;
      this.side=1;this.loop=false;this.autoNap=true;this.clock=0;this.vx=this.vy=0;
      this.steps=new Stride();this.tail=new Tail();
      this.motion=new CompanionMotion('lucille');
      this.raise=this.quick=this.turn=this.nod=this.grasp=this.joy=this.lids=0;
      this.free=[0,0,0,0];this.vel=[0,0,0,0];
      this.since=this.shortStart=this.hopAt=this.pat=this.hissTime=this.shortEnd=-1e6;
      this.cheerPhase=0;this.releaseAt=-1e6;
      this.stop=this.lastTouch=-1e6;this.origin=null;this.hopDir=1;
      this.fold=this.doze=this.hips=this.paws=this.chin=this.wrap=0;this.den=null;this.denDir=1;
    }
    setBounds(w,h){this.width=w;this.height=h;this.aim();this.x??=this.tx;this.y??=this.ty;
      if(this.den){
        const prev=this.den;this.nest(prev.born,prev.manual);this.den.dur=prev.dur;
      }
    }
    setScale(s){this.scale=s;this.aim()}
    aim(){
      const s=this.scale,w=this.width,h=this.height;
      if(this.px>w-122*s)this.side=-1;
      else if(this.px<Math.max(122*s,w-216*s))this.side=1;
      const mx=Math.min(w/2,60*s),my=Math.min(h/2,72*s);
      this.tx=sat(this.px+(this.preview?0:this.side*63*s),mx,w-mx);
      this.ty=sat(this.py+(this.preview?0:33*s),my,h-my);
    }
    wake(now){
      if(this.den||this.hissTime>now-2520){
        this.returnAt=now;this.returnDelay=130*this.fold+119*this.doze;this.fromSpot=[this.x,this.y];
        this.wakePose={fold:this.fold,chin:this.chin,paws:this.paws,hips:this.hips,wrap:this.wrap,doze:this.doze};
        this.returnDuration=sat(Math.hypot(this.x-this.tx,this.y-this.ty)/this.scale,325,645);
      }
      this.den=null;this.hissTime=-1e6;this.lastTouch=now;
    }
    pointerMove(x,y,now){
      if(this.den&&Math.hypot(x-this.den.mx,y-this.den.my)>3)this.wake(now);
      if(this.hissTime>now-2450&&Math.hypot(x-this.px,y-this.py)>6)this.wake(now);
      this.px=x;this.py=y;this.lastTouch=now;this.aim();
    }
    nest(now,manual){
      const s=this.scale,area=this.workArea||{x:0,y:0,width:this.width,height:this.height};
      this.denDir=this.x<area.x+area.width/2?1:-1;
      const margin=Math.min(area.width/2,60*s);
      const tx=area.x+(this.denDir>0?margin:area.width-margin);
      const ty=area.y+area.height-Math.min(area.height/2,57*s);
      const dur=this.preview?670:sat(Math.hypot(tx-this.x,ty-this.y)/(.50*s),480,2740);
      this.wakePose=null;this.den={manual,mx:this.px,my:this.py,tx,ty,x:this.x,y:this.y,born:now,dur};
      this.stop=this.shortEnd=now;this.hopAt=this.hissTime=-1e6;
    }
    press(action,x,y,now){
      if(action==='left'||action==='both'){
        this.wake(now);
        this.hopAt=-1e6;this.stop=this.shortEnd=now;this.pat=now;
        this.motion.press(this,action,x,y,now);
        return;
      }
      this.motion.clear();
      if(action==='nap'){if(this.den)this.wake(now);else this.nest(now,true);return}
      this.wake(now);
      if(action==='hiss'||action==='right'){
        this.wakePose=null;
        this.hopAt=-1e6;
        this.stop=this.shortEnd=now;this.hissTime=now;
        this.denDir=this.x<this.width/2?1:-1;
        return;
      }
      if(action==='jump'){this.scroll(0,120,now);return}
      if(action==='laugh'){
        this.hopAt=-1e6;
        if(now>=this.shortEnd||this.shortStart<0){
          this.shortStart=now;
          this.cheerPhase=this.raise>.4?matchCheer(this.channels):0;
          this.cheerLids=this.lids;this.cheerSmile=this.joy;
        }
        this.shortEnd=now+2170;this.stop=now;this.from=null;
      }else if(action==='dance'){
        this.hopAt=-1e6;
        if(action==='dance'||this.stop<=now||this.shortEnd>now){
          this.from=this.raise>.4?this.channels?.slice():null;this.origin=now;this.since=now;
          this.releaseAt=now;this.relaxLids=this.lids;this.relaxSmile=this.joy;
          this.stop=now+7620;
        }
        this.shortEnd=now;this.pat=now;
      }
    }
    scroll(_,delta,now){
      this.motion.clear();
      this.wake(now);
      if(now-this.hopAt<735)return;
      this.hopAt=now;this.hopDir=delta>=0?1:-1;
      this.shortEnd=this.stop=now;
    }
    grab(){this.carry=true;this.den=null;this.stop=this.shortEnd=-1e6;return true}
    drop(){this.carry=false}
    update(dt,now) {
      const calm=!!gentle?.matches, s=this.scale;
      const follow=(a,b,k)=>mix(a,b,1-Math.exp(-dt/k));
      this.origin??=now;
      if(this.wasLoop&&!this.loop){this.stop=now;this.lastTouch=now}
      if(!this.wasLoop&&this.loop&&this.wasLoop!==undefined){this.origin=now;this.wake(now)}
      this.wasLoop=this.loop;
      if(this.den&&!this.autoNap&&!this.den.manual)this.wake(now);
      if(!this.den&&this.autoNap&&!this.carry&&!this.held&&now-this.lastTouch>=22000)this.nest(now,false);
      const motion=calm?.36:1;
      let tx=this.tx,ty=this.ty;
      const nest=this.den;
      if(nest){
        const u=ease((now-nest.born)/nest.dur);
        tx=mix(nest.x,nest.tx,u);ty=mix(nest.y,nest.ty,u);
      }else if(now-this.returnAt<this.returnDelay+this.returnDuration){
        const u=ease((now-this.returnAt-this.returnDelay)/this.returnDuration);
        tx=mix(this.fromSpot[0],tx,u);ty=mix(this.fromSpot[1],ty,u);
      }
      const sleepAge=nest?(now-nest.born-nest.dur)/1000:-10;
      const hissAge=(now-this.hissTime)/1000;
      const hissing=hissAge<2.52;
      const low=nest?ease((sleepAge-.1)/.46):windowed(.025,.39,2.0,2.43,hissAge);
      // The haunches settle while the hands still bear weight. Draw in first one hand,
      // then the other. Settle the cheek after the wrists stop, tail tip last.
      const sleep=nest?ease((sleepAge-.92)/.50):0;
      const tuck=(last,start,duration,k,release)=>follow(last,ease((sleepAge-start)/duration),nest?k:release);
      this.hips=tuck(this.hips,.29,.53,.067,.113);
      this.paws=tuck(this.paws,.58,.55,.075,.073);
      this.chin=tuck(this.chin,.86,.72,.078,.055);
      this.wrap=tuck(this.wrap,.68,1.10,.099,.110);
      this.fold=follow(this.fold,low,nest?.072:.083);
      this.doze=follow(this.doze,sleep,sleep>this.doze?.12:.063);
      if(this.wakePose&&!nest&&!hissing){
        const v=now-this.returnAt;
        if(v<334){
          const lift=(part,a,b)=>this.wakePose[part]*(1-ease((v-a)/(b-a)));
          this.doze=lift('doze',0,119);
          this.chin=lift('chin',0,147);
          this.wrap=lift('wrap',21,256);
          this.paws=lift('paws',43,212);
          this.hips=lift('hips',83,249);
          this.fold=lift('fold',85,334);
        }else this.wakePose=null;
      }
      const fold=this.fold,doze=this.doze;
      const hiss=windowed(.413,.544,.862,1.13,hissAge)+.78*windowed(1.16,1.29,1.52,1.79,hissAge);
      const rate=calm?38:21,e=Math.exp(-rate*dt);
      const leash=Math.max(1,Math.hypot(this.x-tx,this.y-ty)/(214*s));
      const dx=(this.x-tx)/leash,dy=(this.y-ty)/leash;
      const ax=this.vx+rate*dx,ay=this.vy+rate*dy;
      this.x=tx+(dx+dt*ax)*e;this.y=ty+(dy+dt*ay)*e;
      this.vx=(this.vx-dt*rate*ax)*e;this.vy=(this.vy-dt*rate*ay)*e;
      const mx=Math.min(this.width/2,57*s),my=Math.min(this.height/2,(nest?56:67-11*fold)*s);
      this.x=sat(this.x,mx,this.width-mx);this.y=sat(this.y,my,this.height-my);
      const {vx,vy}=this.motion.velocity(this,now);
      const gait=this.steps.advance(vx,vy,dt);
      this.clock+=dt;
      const t=this.clock,ms=(now-this.origin)%7620;
      const short=now<this.shortEnd;
      const age=(now-this.hopAt)/1000;
      const jumping=age<.764;
      const hit=this.motion.update(this,dt,now,!hissing&&!jumping&&!short&&fold<.06&&(!nest||sleepAge<-.18),calm);
      const strike=hit.amount,leadSide=hit.side*(1-hit.pair);
      const active=!this.motion.stroke&&!nest&&!hissing&&!jumping&&(short||now<this.stop||(this.loop&&!calm));
      this.grasp=follow(this.grasp,Number(!!this.carry),.075);
      // When coming out of a cheer keep its last gesture until the wrists have dropped.
      const looping=this.loop&&!calm&&!this.motion.stroke;
      const linger=!looping&&this.quick>.55&&now-this.shortEnd<226&&now>=this.stop&&!nest&&!hissing&&!jumping;
      const returnBlend=looping?ease((this.shortEnd-now)/164):1;
      const cheer=(short||linger)?returnBlend:0;
      this.quick=follow(this.quick,cheer,short?.037:.062);
      const finish=looping?1:ease(((short?this.shortEnd:this.stop)-now)/(short?143:168));
      const begin=short?this.shortStart:Math.max(this.since,this.origin);
      // Ease out of the hanging arm pose without slowing a switch between two dances.
      const entering=ease((now-begin)/(short?95:116));
      const danceWeight=(active?finish:0)*(1-this.grasp)*(1-gait.step*(short?.24:now-this.since<500?.6:1));
      const target=danceWeight>this.raise?mix(this.raise,danceWeight,entering):danceWeight;
      this.raise=follow(this.raise,target,this.raise<target?.041:.056);
      const q=this.quick,w=this.raise,g=this.grasp;
      const long=track(A,7620,ms),brief=track(B,500,now-this.shortStart+this.cheerPhase);
      const c=long.map((v,j)=>mix(v,brief[j],q));
      if(this.from&&now-this.since<142)for(let i=1;i<c.length;i++)c[i]=mix(this.from[i],c[i],ease((now-this.since)/142));
      this.channels=c;
      // A quick squeeze and a slightly slower opening. The cheeks keep their colour for a beat.
      const squeeze=windowed(2306,2380,4646,4741,ms);
      const joy=windowed(2309,2405,4658,4758,ms);
      const energy=sat(.49+.47*c[16]);
      const sinceCheer=now-this.shortStart;
      const grin=mix(this.cheerSmile||0,1,ease((sinceCheer-11)/99));
      const squint=mix(this.cheerLids||0,1,ease(sinceCheer/85));
      const hold=short?returnBlend:linger?1:0;
      const release=short?1:ease((now-this.releaseAt)/132);
      const joyGoal=mix(this.relaxSmile||0,mix(joy,grin,hold),release)*ease(w*1.33);
      const lidGoal=mix(this.relaxLids||0,mix(squeeze,squint,hold),release)*ease(w*1.48);
      this.joy=follow(this.joy,joyGoal,joyGoal>this.joy?.014:.023);
      this.lids=follow(this.lids,lidGoal,lidGoal<this.lids?.020:.012);
      const laugh=this.joy;
      const blink=u=>ease((u+.078)/.071)*(1-ease((u-.006)/.094));
      const flight=sat((age-.123)/.397);
      const jump=4*flight*(1-flight);
      const charge=windowed(0,.098,.102,.153,age);
      const land=windowed(.499,.563,.577,.727,age);
      const squat=.041*charge+.053*land-.009*windowed(.60,.715,.745,.85,age);
      const spring=windowed(.078,.274,.338,.578,age);
      const hopSide=this.hopDir;
      const pat=blink((now-this.pat)/1000-.13);
      const blinkDance=Math.max(.93*blink((ms-1105)/1000),.84*blink((ms-6040)/1000))*w*(1-q);
      const shut=Math.max(this.lids,blinkDance,blink((t+1.03)%3.83-.48)*(1-w)*(1-hiss),.94*land,doze,
        .48*windowed(.40,.56,.63,.80,sleepAge));
      const step=gait.step*(1-strike*.87)*(1-.92*jump)*(1-fold),run=gait.run;
      this.turn=follow(this.turn,gait.dir*step*(.76+.24*run),.070);
      this.nod=follow(this.nod,sat(vy/550,-1,1),.088);
      const drift=this.turn,idle=(1-w)*(1-step)*(1-fold);
      const lookX=sat((this.px-this.x)/(s*98),-1,1),lookY=sat((this.py-this.y)/(s*101),-1,1);
      const weight=c[15],accent=c[16],velocity=c[19];
      const roll=-strike*leadSide*(.075+.073*hit.tap)+motion*(-c[1]*rad*w+.014*idle*Math.sin(2.36*t)+.036*gait.shift-.058*drift+.016*pat+.124*hopSide*spring);
      const yaw=hit.lead*(1-strike)+.25*leadSide*strike+motion*(.085*drift+.095*lookX*idle+(.0036*c[2]-.0047*c[4]-.028*velocity)*w+.056*gait.body);
      const pitch=strike*(.104+.092*hit.tap-.09*hit.load)+motion*(.09*this.nod+.055*lookY*idle-(.0026*c[3]+.020*accent)*w+.023*pat+.052*g+.125*(land+charge)-.092*spring);
      const flex=(.009+.008*run)*step;
      // Shoulder bounce, hip shift and head roll each reach their limits on a different frame.
      const bounce=-strike*(.007+.023*hit.tap)+motion*((.00116*c[3]+.0062*accent-.010)*w-.0035*idle*Math.sin(2.61*t)+gait.bob*(.009+.009*run)-flex-squat);
      const swing=leadSide*strike*.012+motion*((.018*weight+.0011*c[4]-.003)*w+gait.shift*.018-.0023*idle*Math.sin(2.1*t)+.014*spring*hopSide);
      const hx=motion*w*(.00089*c[2]+.0065*weight+.0083)+.018*drift+.36*swing*(1-w);
      const hy=bounce+.0025*Math.sin(3.1*t)*(1-w)-.008*step-w*motion*(.0061*accent+.00035*c[3]);
      const twist=leadSide*strike*.068+motion*(.064*drift+.055*lookX*idle+(.0091*c[4]+.071*velocity-.032)*w+.092*gait.body);
      const lean=-leadSide*strike*.080+motion*((-.005*c[1]+.055*weight-.029*velocity)*w-.083*drift-.037*gait.shift+.046*spring*hopSide);
      const wind=-motion*.089*Math.tanh(vx/284);
      const lift=motion*(.103*jump)*(1-fold);
      const base=motion*(.001*(c[9]+c[10])+.0013*c[17])*w;
      const targets=[wind+base*.80,wind*.81+base*.73,wind*1.08+base*.74,wind*.39+base*.47];
      const freq=[16.4,19.7,23.8,29.5];
      for(let i=0;i<4;i++){
        const k=freq[i],a=targets[i]+motion*(.005*Math.sin(t*3.6+i*.8)*(1-w)+.011*Math.sin(gait.phase+i*.64)*step);
        this.vel[i]+=dt*((a-this.free[i])*k*k-1.24*k*this.vel[i]);
        this.free[i]+=dt*this.vel[i];
      }
      const arm=(side,foot)=>{
        const n=side<0?5:6;
        const lateral=mix(side*.109,c[n+2]*.001163,motion);
        const height=mix(-.172,-c[n]*.001163,motion);
        return [lateral,height,foot.drive*(1-w)*(1-g)*(1-jump)*motion,motion*Math.sin(3.7*t+side*.6)*.023];
      };
      const leg=(p,side)=>{
        const forward=motion*p.disp*(1-jump);
        const back=side===hopSide;
        const springStep=motion*strike*(hit.load+.50*hit.rebound);
        const pushing=side===leadSide;
        const toe=motion*p.roll+(back?.44:.26)*jump+(pushing?.13:.31)*springStep;
        const heel=motion*p.lift+(back?.079:.028)*jump+(pushing?.011:.038)*springStep;
        const off=ease((-side*weight-.05)/.90)*w*motion*(1-gait.step);
        const tap=off*(.15+.15*energy);
        const plant=.070*Math.sin(tap)-.054*(1-Math.cos(tap));
        return [forward+(pushing?.031:-.052)*springStep+.054*Math.sin(tap)+.070*(1-Math.cos(tap)),heel+plant,toe+tap,p.knee*motion+.54*off+.62*springStep];
      };
      const smile=Math.max(laugh,ease(jump),g*.16,strike*(.10+.38*hit.tap+.16*hit.pair));
      const effort=motion*w;
      const eyes=Math.max(smile,this.lids);
      const cheeks=Math.max(eyes,windowed(2200,2420,4690,4970,ms)*w*(1-q),.19*blinkDance);
      const glance=((.0036*weight+.0027*velocity)*effort+.007*leadSide*strike)*(1-shut);
      const pose={
        root:{yaw:twist+hit.yaw},hit,heading:[hit.yaw,hit.rate,hit.load,hit.tap],
        touch:[strike,hit.side,hit.pair,hit.rebound],
        aim:[hit.aimX/95.1059,.562-hit.aimY/95.1059,0,0],t,air:hissAge,jump,lift,roll,smile,shut,raise:w,quick:q,step,fold,doze,hiss,
        body:[swing,bounce,lean,twist],head:[roll,yaw,pitch,shut],
        beat:[effort*weight,effort*accent,c[20]*effort,c[21]*effort],
        locks:[effort*c[17]*.01,effort*c[18]*.01,effort*velocity,effort],
        face:[energy,cheeks,effort,effort*(.48*velocity+.52*weight)],
        look:[hx,hy,smile,glance],
        trim:[motion*w*c[11]*.00114,motion*w*c[12]*.00114,c[13]*.000582,c[14]*.000580],
        hair:this.free.slice(),fly:[w*c[9]*.00109*motion,w*c[10]*.00109*motion,
          motion*(-.038*this.nod+.058*Math.sin((flight-.60)*Math.PI)*jump-.025*land+.018*charge+.009*velocity*w),wind],
        cue:[t,lift,w,g],detail:[motion,run*step,jump,doze],
        stride:[step,0,gait.shift,gait.body],spring:[charge,spring,land,hopSide],
        tuck:[this.hips,this.paws,this.chin,this.wrap],cat:[fold,doze,hiss,this.denDir],armL:arm(-1,gait.R),armR:arm(1,gait.L),legL:leg(gait.L,-1),legR:leg(gait.R,1)
      };
      pose.tail=this.tail.step(dt,pose);
      const state=strike>.02?(hit.drag?'guide':hit.pair>.5?'catch':'swat'):this.carry?'push':jumping?'jump':hissing?'hiss':doze>.98?'sleep':fold>.14?'curl':q>.2?'laugh':step>.16?(run>.38?'run':'walk'):w>.1?'dance':'idle';
      const hotspot={x:this.x+this.side*-20*s,y:this.y+(11-lift*94)*s};
      return {x:this.x+hit.dx*s,y:this.y+hit.dy*s,scale:s,state,pose,hotspot};
    }
  }
  window.LucilleController=LucilleController;
})();
