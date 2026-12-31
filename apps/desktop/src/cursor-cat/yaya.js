'use strict';

// The character lives beside the OS cursor. Time in seconds for clips, ms for input.
(() => {
  const { idle, tea_drink: tea, sleep } = YayaTracks;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const { sway, cuddle } = YayaDances;
  const delta=(to,from)=>{const d=to-from;return d-360*Math.floor((d+180)/360);};
  const angleKey=j=>j===5 || j===7;
  const blend=(a,b,t,j)=>angleKey(j)?a+delta(b,a)*t:mix(a,b,t);
  // Keep the beat of each phrase. Bridge the cuts across three source frames
  // so the hands pass through intermediate poses, including on wrap-around.
  const phrases = sway.concat(cuddle);
  const loopKeys = phrases.slice();
  const index = i => (i + phrases.length) % phrases.length;
  for (const cut of [0,sway.length]) {
    const from = phrases[index(cut-3)], to = phrases[cut+1];
    for (let k=1;k<=3;k++) {
      const i=index(cut-3+k);
      loopKeys[i]=phrases[i].map((v,j)=>blend(v,blend(from[j],to[j],smooth(k/4),j),.74,j));
    }
  }
  const ease5=t=>t*t*t*(10+t*(6*t-15));
  // Accents use the source frame clock. The shoulders lift on the pickup,
  // the cheeks settle into the palms, then the feet take the weight again.
  const beat=(frame,at,radius)=>{
    const u=(frame-at)/radius;
    return Math.max(0,1-u*u)**3;
  };
  const hold=(frame,start,end,inTime,outTime)=>
    ease5(clamp((frame-start)/inTime))*ease5(clamp((end-frame)/outTime));
  const cheeks=frame=>hold(frame,65,79,5,6)+hold(frame,146,167,6,4.5);
  function danceDetail(d,frame) {
    const hit=(center,radius)=>beat(frame,center,radius);
    // The lowered hands frame the little side steps. A beat travels from
    // the planted foot through the shoulders and finally reaches the head.
    const right=hit(86.7,5.3), left=hit(94.5,5.5);
    const weight=right-left;
    d[2]+=6.1*weight;
    d[3]-=3.65*weight;
    d[0]+=3.6*(hit(88.1,5.2)-hit(95.9,5));
    d[1]+=.19*(hit(87.6,5.8)-hit(95.1,5.4));
    const narrow=hold(frame,80,118.5,6,5);
    d[8]+=narrow*4.25+right*5; d[10]-=narrow*4.25+left*5;
    d[9]-=8.2*right; d[11]-=8.2*left;
    d[12]+=2.5*hit(84.7,3.8)+3.6*hit(92.5,4.2);
    for(let side=0;side<2;side++){
      const j=side?6:4, flutter=side?left:right;
      const reach=side?right:left;
      d[j]+=flutter*14+reach*4;
      d[j+1]+=flutter*28-reach*14;
      d[13+side]+=flutter*3.5;
    }
    // A small wave with the left edge of the silhouette. The free arm
    // stays tucked, and the hand returns to the original chest-level pose.
    const hello=hold(frame,98.3,115.4,4.8,4.25);
    const wave=hit(104.1,3.1)-hit(107.6,3.4)+.84*hit(111.1,3.25);
    d[4]=mix(d[4],39+4.2*wave,hello);
    d[5]=blend(d[5],160+21*wave,hello,5);
    d[13]=mix(d[13],10+1.7*wave,hello);
    d[1]-=.185*hello;
    d[0]-=hello*(5+.91*wave);
    d[2]+=3.65*hello;
    d[12]-=hello*(2.65+1.38*wave);
    // Fold the free ankle back twice while balancing on the other foot.
    // Keep a slower head counter-motion as the sleeves open and reunite.
    const balance=hold(frame,119,144.5,5.5,7);
    const kick=hit(124.5,4.4)+.86*hit(133,4.75);
    const fold=hit(128.5,4.8)+hit(136.5,4.6);
    d[2]-=balance*6.45;
    d[0]+=fold*3.6-kick*2.8;
    d[1]+=balance*.095+kick*.15;
    d[10]+=kick*5.4-1.3*fold;
    d[11]-=kick*5.1-2.55*fold;
    d[12]+=fold*2.15-kick*2.3;
    d[4]+=balance*8+kick*7.5;
    d[5]+=balance*9+kick*17;
    d[6]+=kick*16.5;
    d[7]+=kick*24;
    d[13]+=2.3*kick; d[14]+=2.7*kick;
  }
  function accent(d,frame) {
    const hit=(at,r)=>beat(frame,at,r);
    const snug=cheeks(frame);
    // Two soft bounces on the original steps. The first motion is a
    // small compression, and the return is less pronounced.
    const step=hit(9,4)+hit(18,4)+hit(37,4)+hit(53,4)+hit(82,4)+hit(99,4)+hit(118,4);
    const rise=hit(12,4)+hit(21,4)+hit(40,4)+hit(56,4)+hit(85,4)+hit(102,4)+hit(121,4);
    const lean=hit(72,6.7)*.88-hit(153,6.6)+hit(161,6.8);
    d[12]+=2*step-1.76*rise+2.3*hit(68,3.6)-2.9*hit(71,4.2)
      +1.86*hit(74,4)+2.4*hit(149,4.5)-2.33*hit(152.5,4.3)-2.2*hit(160.6,4.7);
    d[0]+=lean*6.4+2.2*hit(24,6)-1.7*hit(43,6)+1.45*hit(128,6);
    d[1]+=lean*.08;
    d[2]+=lean*1.62;
    d[3]=mix(d[3],-lean*3.5,snug*.72);
    for(let k=0;k<2;k++){
      const side=k?1:-1, j=k?6:4, w=cheeks(frame-side*.43);
      d[j]=mix(d[j],25+side*lean*4,w);
      d[j+1]=blend(d[j+1],-155+side*lean*5,w,j+1);
      d[13+k]=mix(d[13+k],12.1-1.38*side*lean,w);
    }
    if(frame>80 && frame<146) danceDetail(d,frame);
    // The source crosses its feet in projection. Keep the two feet
    // distinct and retain the height of the lifted leg through the pass.
    const overlap=17.4-(d[10]-d[8]);
    const pad=(overlap+Math.hypot(overlap,1.3))*.25;
    d[8]-=pad; d[10]+=pad;
    d[9]-=4.4*hit(72,5.6)+5.8*hit(161,6);
    d[11]-=5.6*hit(153.4,5.8);
    return d;
  }
  // Cubic B-splines keep velocity and acceleration continuous at the keys.
  function danceFrame(frame) {
    const i = Math.floor(frame), t = frame-i, u = 1-t;
    const a = loopKeys[i], b = loopKeys[index(i+1)];
    const prev = loopKeys[index(i-1)], next = loopKeys[index(i+2)];
    return accent(a.map((v,j)=>{
      const b1=blend(v,b[j],1,j), p0=blend(v,prev[j],1,j), n1=blend(b1,next[j],1,j);
      return (u*u*u*p0+(4-6*t*t+3*t*t*t)*v+(4-6*u*u+3*u*u*u)*b1+t*t*t*n1)/6;
    }),frame);
  }
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  // Cardinal interpolation for the original curved tracks. Clamp to neighbouring
  // values so a flat stretch of tea level cannot overshoot the cup.
  function sample(keys, t) {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; ++i) {
      if (t > keys[i][0]) continue;
      const a = keys[i - 1][1], b = keys[i][1];
      const u = (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
      const v = 1 - u;
      const out = (b - (keys[i - 2]?.[1] ?? a)) * .5;
      const into = ((keys[i + 1]?.[1] ?? b) - a) * .5;
      return clamp(mix(a, b, smooth(u)) + u*v*(v*out - u*into), Math.min(a,b), Math.max(a,b));
    }
    return keys[keys.length - 1][1];
  }

  // One cycle has two footfalls. Keep the same supporting leg through
  // turns, and finish the last step before handing the body back to dance.
  const tau=2*Math.PI;
  class Footsteps {
    phase=0;
    speed=0;
    horizontal=0;
    vertical=0;
    amount=0;
    transfer=0;
    braking=0;
    update(vx,vy,dt) {
      const speed=Math.hypot(vx,vy), last=this.speed;
      const filter=(value,goal,time)=>mix(value,goal,1-Math.exp(-dt/time));
      this.speed=filter(last,Math.min(speed,480),.047);
      if(speed>4) {
        this.horizontal=filter(this.horizontal,vx/speed,.082);
        this.vertical=filter(this.vertical,vy/speed,.082);
      }
      this.braking=filter(this.braking,clamp((last-speed)/140),.066);
      // A little hysteresis prevents mouse sensor noise from restarting a
      // dance on every change of direction, even at very low pointer speed.
      if(speed>=14 || this.speed>=11) this.moving=true;
      if(this.speed<4) this.moving=false;
      const go=Number(this.moving);
      this.amount=filter(this.amount,go,go>this.amount?.058:.102);
      // The supporting leg reacts first. Delay the upper body by a few
      // frames so the head and shoulders can finish a gesture on takeoff.
      this.transfer=filter(this.transfer,this.amount,.048);
      this.run=smooth((this.speed-110)/200);
      // At cursor-warp speeds bound the cadence as well as the step size.
      this.rate=.89+.77*Math.tanh(this.speed/103)+.63*this.run;
      const remaining=.5-this.phase%.5;
      const advance=dt*this.rate;
      if(this.moving) this.phase=(this.phase+advance)%1;
      else if(remaining<.5) this.phase=(this.phase+Math.min(remaining,advance*1.12))%1;
      return this.amount;
    }
    pose(weight) {
      const t=this.phase, a=t*tau, run=this.run;
      const stance=.58-.08*run;
      const reach=Math.min(34+10*run,this.speed/(.516*this.rate));
      const side=this.horizontal, depth=1;
      const stride=weight*(.36+.64*smooth(this.speed/77));
      const step=sign=>{
        const u=(t+(sign>0?.5:0))%1;
        const swing=clamp((u-stance)/(1-stance));
        // Constant backward sole velocity in stance. The swing spline
        // matches both derivatives on landing, with the knee leading the toe.
        const progress=stance*.5-u+ease5(swing);
        const arc=16*swing*swing*(1-swing)*(1-swing);
        const lift=arc*(1.23-.50*swing)*(10.8+5*run)*stride;
        const lead=progress*reach*weight;
        const passing=arc*(.7+.3*Math.cos(Math.PI*swing));
        const drive=-Math.cos(tau*(u+.039+this.rate*.026))*stride;
        return {
          x:sign*(1.8*arc+.9*run)*weight,
          z:lead*depth-arc*stride*(2+run*5),
          lift, drive, roll:arc*(.32-.39*swing)*stride,
          kneeX:passing*sign*stride*1.5,
          kneeZ:passing*stride*(6.7+3.6*run),
        };
      };
      const left=step(-1),right=step(1);
      // At a shallow camera angle the two feet must keep separate outlines.
      // Compress the inward step progressively, leaving the group centre free.
      const gap=left.x-right.x;
      if(gap>4) {
        const correction=.5*(gap-4-4.5*Math.tanh((gap-4)/4.5));
        left.x-=correction; right.x+=correction;
      }
      const support=-Math.sin(a-.14)*stride;
      const bounce=-Math.cos(2*a-.54);
      return {left,right, side, stride, run, weight,
        roll:1.75*support, turn:Math.cos(a-.22)*stride*.091,
        shift:support*(3.7-run*1.7),
        head:1.62*Math.sin(a-.65)*stride,
        bob:(bounce*(1.86+1.55*run)-.43-1.4*this.braking)*stride,
      };
    }
  }

  // Retarget the two sets of hand, elbow, torso and head keys. The prop
  // uses the hand locator; the bobber is released only on the forward stroke.
  function fishingPose(trip,now) {
    const {dir,arrival}=trip;
    const age=(now-arrival)*.001, sinceEnd=(now-trip.home)*.001;
    // Leave her seated between catches. Wrap only when the rod is down.
    const t=trip.repeat && age>=8.22 ? .24+(age-8.22)%7.98 : age;
    const show=1-smooth(sinceEnd/.16);
    const take=(a,b)=>smooth((t-a)/(b-a));
    const sit=(trip.repeat?smooth(age/.48):take(0,.48)*(1-take(8.02,8.64)))*show;
    const rig=dir>0?'_left':'';
    const cast=YayaAngling['fish_cast'+rig],wait=YayaAngling['fish_wait'+rig],reel=YayaAngling['fish_reel'+rig];
    const start=.8, strike=start+cast.duration+wait.duration;
    const winding=t>=start&&t<start+cast.duration, tug=t>=strike&&t<strike+reel.duration;
    const clip=winding?cast:tug?reel:wait, local=t-(winding?start:strike);
    const val=k=>{
      const keys=clip[k];
      if(clip===wait)return sample(keys,0);
      // Ease the sharp three-frame reversal of the original casting keys.
      return (sample(keys,local-.064)+4*sample(keys,local-.032)+6*sample(keys,local)
        +4*sample(keys,local+.032)+sample(keys,local+.064))/16;
    };
    const jerk=(val('grip')-wait.grip[0][1])/42;
    const pull=(val('fore')-wait.fore[0][1])/18;
    const reelUp=take(strike+.12,strike+.71)*(1-take(7.21,7.79));
    const nibble=Math.sin(21*t)*take(4.6,4.91)*(1-take(5.3,5.59));
    const glance=take(4.7,5.12)*(1-take(5.58,6.01));
    // The palms close around one handle. Lift through the forearms before
    // the weight comes off the elbows. The feet and hair settle later.
    const pullTime=Math.max(0,t-strike-.51);
    const recoil=Math.sin(13*pullTime)*Math.exp(-5*pullTime)*reelUp;
    const draw=-jerk*(tug?.23:.69)+reelUp*.59+.16*recoil;
    const focus=take(2.13,3.36)*(1-take(4.04,4.82));
    return {dir,t,show,sit,draw,nibble,reelUp,focus,glance,recoil,
      rock:trip.repeat?smooth((age+.2)/.44)*show:take(-.2,.24)*(1-take(8.33,8.7))*show,
      rod:take(.575,.795)*(1-take(7.72,8.0))*(1-smooth(sinceEnd/.09)),
      swing:(val('upper')-wait.upper[0][1])*.62,
      brace:(val('brace')-wait.brace[0][1])*.15,
      lift:pull*11+reelUp*17,
      body:val('body')*.75-1.8+glance*4.8-reelUp*5+focus*1.8-recoil*1.7,
      turn:dir*(.45+glance*.15-reelUp*.085)+val('turn')*.018,
      tilt:dir*(3.4+glance*6.8-reelUp*9.2+focus*3.5-recoil*3.6)+val('roll')*1.5,
      nod:val('head')+glance*3-reelUp*3+focus*4, hip:-clip.hip*3.2, hair:clip.hair,
      state:t<0?'run':t<1.55?'fish_cast':t<strike?'fish_wait':t<6.28?'fish_reel':'fish_catch'};
  }

  // Gestures keep their original projected pivots. When walking, both
  // segments rotate in a vertical plane along the body's forward axis.
  const rad = Math.PI/180;
  const upper = 20, fore = 21;
  const upperDepth = Math.sqrt(23**2-upper**2), foreDepth = Math.sqrt(23**2-fore**2);
  function hinge(width,depth) {
    return {width,radius:Math.sqrt(23*23-width*width),
      rest:Math.asin(width/23)/rad, depth:Math.asin(depth/23)};
  }
  const upperHinge=hinge(12.9,upperDepth), foreHinge=hinge(4.65,foreDepth);
  function solveSleeves(p,arms,dt) {
    const d=p.dance;
    const gait=p.steps;
    p.rootX = mix(gait.shift + p.lean*4,d[2],p.dancing);
    p.turn = mix(p.yaw+gait.turn,d[1],p.dancing);
    p.body = mix(p.lean*4.2+gait.roll-p.lag*.1,d[3],p.dancing);
    const fish=p.fish;
    if (fish) {
      const {dir,sit}=fish;
      p.turn=mix(p.turn,fish.turn,sit);
      p.body=mix(p.body,dir*fish.body,sit);
      p.rootX=mix(p.rootX,dir*(1.2+fish.body*.55),sit);
    }
    p.teaY = 130-p.cupLift*21;
    const a=p.body*rad;
    const center = p.rootX+Math.sin(p.turn)*6-10*Math.sin(a);
    // Critically damped shoulder drive followed by a lighter forearm with
    // velocity memory. Preserve momentum through a change of gesture.
    const drive=(joint,key,goal,k,damping)=>{
      const vel=key+'Velocity';
      const error=key==='b' ? delta(goal,joint[key]) : goal-joint[key];
      // Limit large angle jumps on input without clamping the motion itself.
      const limited=key==='b'||key==='a' ? 37*Math.tanh(error/37) : error;
      const acceleration=k*k*limited-2*damping*k*joint[vel];
      joint[vel]+=dt*acceleration/(1+dt*k*.58);
      joint[key]+=dt*joint[vel];
    };
    function arm(side) {
      const i=side<0?4:6;
      const s=arms[side<0?0:1];
      const swing = (side>0 ? gait.right : gait.left).drive;
      const seat=fish?.sit||0;
      const grip=fish?.dir===side;
      const reachWidth=(19-seat*(grip?3.6:1.7))*Math.cos(p.turn*.58);
      const sx=center+side*reachWidth*Math.cos(a);
      const shrug=p.lead[side<0?13:14];
      const load=fish ? seat*(grip?-1.2-5.2*fish.draw:2.7+1.9*fish.draw) : 0;
      const sy=103.5+10*Math.cos(a)+load+side*reachWidth*Math.sin(a)-(shrug+.43*shrug*smooth((p.lead[13]+p.lead[14]-7)/6))*p.dancing;
      // The idle, running, tea and jump animations share the same pivots.
      let x=side*(37-p.breath)+gait.shift+p.lean*4;
      let y=145+p.breath;
      x=mix(x,side*53,p.jump); y=mix(y,94+p.spin*side*10,p.jump);
      x=mix(x,side*10,p.rest); y=mix(y,123,p.rest);
      const reach=p.reach*(side===p.hand?1:0);
      x=mix(x,side*55,reach); y=mix(y,133,reach);
      x=mix(x,side*16,p.cup); y=mix(y,p.teaY+13,p.cup);
      const dx=(x-sx)*side, dy=y-sy;
      const span=clamp(Math.hypot(dx,dy),6,upper+fore-.2);
      const aim=Math.atan2(dx,dy);
      const flex=1-2*smooth((p.jump-.26)/.53);
      let u=(aim+flex*Math.acos((span*span+upper*upper-fore*fore)/(2*span*upper)))/rad;
      let v=(aim-flex*Math.acos((span*span+fore*fore-upper*upper)/(2*span*fore)))/rad;
      if(fish && fish.sit>0){
        // A two-point planar IK flips its elbow as the palm passes close to
        // the shoulder. Keep both upper arms hanging near the side seam and
        // rotate from the elbow, with the rear grip tucked against the lap.
        const hold=side===fish.dir;
        const F=fish, r=F.draw, tuck=F.reelUp;
        const breathe=Math.sin(F.t*3.3)*1.7-p.breath;
        // Even the rear wrist stays above the crook of the elbow. The rear
        // palm slides inward as the front shoulder takes the lifting load.
        const upperArm=hold ? 15-9*r+.22*F.swing+2.5*F.glance
          : 17-14*r+.53*F.brace-3*tuck;
        const forearm=hold ? 135+20*r+F.lift*.18-6*F.focus-4*F.nibble+breathe
          : -110+9*r+.31*F.brace-2*tuck-2*F.glance+breathe*.55;
        u=mix(u,upperArm,F.sit);
        v=mix(v,forearm,F.sit);
      }
      if (s.a === undefined) {
        s.a=u; s.b=v; s.aVelocity=s.bVelocity=0;
        s.wrist=v; s.wristVelocity=s.rollVelocity=s.roll=s.cuffVelocity=s.cuff=0;
        s.pitch=0; s.flex=21; s.pitchVelocity=s.flexVelocity=0;
        s.advance=s.advanceVelocity=s.wristPitch=s.wristPitchVelocity=0;
        s.scapula=s.scapulaVelocity=0;
      }
      const stride=smooth(gait.weight)*(1-reach);
      u=mix(u,upperHinge.rest,stride);
      v=mix(v,foreHinge.rest,stride);
      const follow=side<0?1:.96;
      drive(s,'a',mix(u,p.lead[i],p.dancing),32*follow,.98);
      // Keep the chosen arc through ±180° as a gesture takes over.
      const arc=delta(d[i+1],v);
      const turning=p.dancing>.01&&p.dancing<.99;
      s.arc=turning && s.turning ? s.arc+delta(arc,s.arc) : arc;
      s.turning=turning;
      drive(s,'b',v+s.arc*p.dancing-.008*s.aVelocity,25*follow,.94);
      // Opposite arm and foot advance together. The elbow stays soft on
      // the backswing and bends a little more as the hand comes forward.
      // Lateral offsets are constant throughout the arc, even on U-turns.
      drive(s,'advance',stride*(1-p.dancing),29,.99);
      const walk=clamp(s.advance);
      const pace=gait.run;
      // A subtle shoulder lead along Z precedes the arm. Its return stroke
      // loads the elbow, then the relaxed hand settles just after the cuff.
      const effort=(24+8.5*pace)*swing;
      drive(s,'scapula',swing*(1.45+.65*pace),47,.94);
      drive(s,'pitch',1.6+effort*(1-.052*swing),35,.91);
      drive(s,'flex',20+15*pace+4*swing-.024*s.pitchVelocity,26,.88);
      drive(s,'wristPitch',clamp(-.034*(s.pitchVelocity+s.flexVelocity)-swing*4.5,-13,13),24,.81);
      const shoulder={x:sx,y:sy,z:s.scapula*walk};
      const joint=(parent,bone,rot,pitch)=>{
        // Transfer depth separately so an overhead gesture can lower
        // through the side pose without snapping across the shoulder.
        const depth=mix(bone.depth,Math.asin(bone.radius*Math.sin(pitch*rad)/23),walk);
        const axis=Math.atan2(bone.width,bone.radius*Math.cos(pitch*rad));
        const azimuth=rot*rad+(axis-bone.rest*rad)*walk;
        const projection=23*Math.cos(depth);
        return {x:parent.x+side*projection*Math.sin(azimuth),
          y:parent.y+projection*Math.cos(azimuth),z:parent.z+23*Math.sin(depth)};
      };
      const elbow=joint(shoulder,upperHinge,s.a,s.pitch);
      const hand=joint(elbow,foreHinge,s.b,s.pitch+s.flex);
      return {shoulder,elbow,hand,walk,wristPitch:s.wristPitch*walk*rad};
    }
    p.left=arm(-1);p.right=arm(1);
    // Rotate at the joints to keep both cuffs readable in the clasped pose.
    // No translation or scaling of individual hands, even between two keys.
    for (let k=0;k<3;k++) {
      const l=p.left.hand, r=p.right.hand;
      const dy=r.y-l.y, dx=r.x-l.x;
      const free=18.5-dx;
      const pad=(free+Math.hypot(free,1.65))*.25*smooth((27-Math.abs(dy))/17);
      if (pad<.001) break;
      for (const limb of [p.left,p.right]) {
        const {shoulder:q,elbow:e,hand:h}=limb;
        const uy=e.y-q.y, vy=h.y-e.y;
        const change=(limb===p.left?-pad:pad)/(uy*uy+vy*vy+4);
        const rotA=Math.atan2(e.x-q.x,uy)+change*uy;
        const rotB=Math.atan2(h.x-e.x,vy)+change*vy;
        const armLen=Math.hypot(e.x-q.x,uy), foreLen=Math.hypot(h.x-e.x,vy);
        e.x=q.x+armLen*Math.sin(rotA);e.y=q.y+armLen*Math.cos(rotA);
        h.x=e.x+foreLen*Math.sin(rotB);h.y=e.y+foreLen*Math.cos(rotB);
      }
    }
    // The palm turns in depth. Only part of this motion reaches the thumb
    // and opening of the fabric, so the cuff never spins like a wheel.
    for(let j=0;j<2;j++) {
      const s=arms[j], side=j?1:-1, limb=j?p.right:p.left;
      const {hand:h,elbow:e}=limb;
      const dx=side*(h.x-e.x)/fore, dy=(h.y-e.y)/fore;
      const angle=Math.atan2(dx,dy)/rad;
      const restAngle=s.wrist+delta(angle,s.wrist);
      const curl=clamp((124-h.y)/26,0,1);
      const lag=clamp(.029*s.bVelocity,-16,16);
      drive(s,'wrist',restAngle-lag-5*curl,27,.80);
      drive(s,'roll',clamp(.34*dx-.31*dy+.001*s.bVelocity+.19*side*p.turn,-.88,.88),18,.79);
      const goal=-dx*(dy*45+16)-s.roll*8;
      drive(s,'cuff',goal,24,.84);
      const span=38*Math.tanh(delta(s.wrist,angle)/38);
      limb.wristPitch+=p.dancing*clamp(span,-23,23)*rad*.62;
      const closed=fish?.sit||0;
      const natural=angle+span;
      const palm=side===fish?.dir?131+fish.draw*13:-107+5*(fish?.draw||0);
      const twist=(natural+closed*delta(palm,natural))*rad;
      limb.palm={
        dx:side*Math.sin(twist),dy:Math.cos(twist),
        roll:s.roll, cuff:s.cuff*side,
        lift:curl
      };
    }
    if (fish && fish.rod>0) {
      // Reconstruct the rod from the two actual grip points after the arm
      // constraints, including momentum and the offset of the knuckles.
      const point=({hand:h,palm:v})=>({
        x:fish.dir*(h.x+v.dx*(3.65+.78*v.lift)),
        y:p.roof+h.y+v.dy*(3.65+.78*v.lift)
      });
      const primary=point(fish.dir>0?p.right:p.left);
      const second=point(fish.dir>0?p.left:p.right);
      const dx=primary.x-second.x,dy=primary.y-second.y;
      fish.anchor=primary;
      fish.angle=Math.atan2(dy,dx)/rad;
      fish.length=Math.hypot(dx,dy);
    }
  }

  // Each side has three linked sections from the ear to the ends. Side
  // acceleration and head rotation are applied at the root. Gravity and drag
  // bring the free tips back after the head has stopped.
  function hairMotion(state,p,dt) {
    const roll=mix(p.tilt,p.dance[0],p.dancing);
    const angle=roll*rad, center=p.rootX+38*Math.sin(angle)+p.turn*9+p.lean*5;
    const base=p.roof-p.lift-p.breath;
    const inertial=(v,last)=>clamp((v-(last??v))/dt,-220,220);
    const dx=inertial(center,state.x),dy=inertial(base,state.y);
    state.x=center;state.y=base;
    state.vx+=(dx-state.vx)*(1-Math.exp(-dt/.045));
    state.vy+=(dy-state.vy)*(1-Math.exp(-dt/.061));
    for(let j=0;j<2;j++){
      const side=j?1:-1, chain=state.strands[j];
      const breeze=-p.lean*7.8-state.vx*.041+side*state.vy*.021;
      const target=breeze-roll*.68+side*(p.braid*.34-5*p.jump);
      for(let k=0;k<3;k++) {
        const node=chain[k];
        const anchor=k===0?target:chain[k-1].x*.82+target*.18;
        const freq=(j?1:.935)*(k===0?23:k===1?17:13.5);
        const torque=(anchor-node.x)*freq*freq-1.42*freq*node.v;
        node.v+=torque*dt;
        node.x+=node.v*dt;
      }
    }
    p.hair=state.strands;
    p.fringeTilt=clamp(.035*state.vx-.027*roll,-3.4,3.4);
    p.keyLight=clamp(-p.turn*.71+Math.sin(angle)*1.38,-1,1);
    p.toss=clamp(-state.vy*.045,-4.8,5.6);
  }

  class YayaController {
    constructor({x, y, scale}, preview) {
      this.px = x;
      this.py = y;
      this.scale = scale;
      this.preview = preview;
      this.clock = 0;
      this.side = 1;
      this.vx = this.vy = this.gait = 0;
      this.steps = new Footsteps();
      this.motion = new CompanionMotion('yaya');
      this.look = this.lean = this.lag = this.lagVelocity = this.rest = this.reach = 0;
      this.action = '';
      this.spin = 1;
      this.carry = false;
      this.touched = 0;
      this.danceStart = null;
      this.danceEnd = -Infinity;
      this.danceAmount = 0;
      this.blush = 0;
      this.cheekAt = -Infinity;
      this.arms = [{},{}];
      this.fabric = new YayaFabric();
      this.hair = {vx:0,vy:0,strands:Array.from({length:2},()=>Array.from({length:3},()=>({x:0,v:0})))};
      this.trail = this.tipSpeed = 0;
      this.cup = 0;
      this.teaStart = -Infinity;
      this.teaStop = Infinity;
      this.jumpStart = -Infinity;
      this.nextFish = 0;
      this.trip = null;
    }
    setBounds(width, height) {
      this.width = width;
      this.height = height;
      this.aim();
      if (this.x === undefined) { this.x = this.tx; this.y = this.ty; }
      const q=this.trip;
      if(q&&(this.preview||this.pinDir)){
        // Keep the pole, seat and bobber on the same cast when the canvas
        // changes size. Moving only the target makes the seated rig run.
        const {x,y}=this.fishSpot(this.workArea,q.dir);
        const dx=x-q.x,dy=y-q.y;
        this.x+=dx;this.y+=dy;
        q.fromX+=dx;q.fromY+=dy;q.x=x;q.y=y;
      }
    }
    setScale(s) { this.scale = s; this.aim(); }
    aim(now,passive) { this.motion.aimBeside(this,now,passive); }
    pointerMove(x, y, now, passive=false) {
      const trip=this.trip;
      if (trip && Math.hypot(x-trip.px,y-trip.py)>10) this.comeBack(now);
      if (this.action && Math.hypot(x-this.ax,y-this.ay) > 38*this.scale) this.cancel(now);
      this.px = x;
      this.py = y;
      this.touched = now;
      this.aim(now,passive);
    }
    play(action, now) {
      this.motion.clear();
      this.comeBack(now);
      this.touched = now;
      if (action === 'tea') {
        if (now-this.teaStart < 2800 && now < this.teaStop) return;
        this.teaStart = now;
        this.teaStop = Infinity;
      } else {
        this.teaStop = Math.min(now,this.teaStop);
        if (action === 'jump') { this.jumpStart = now; return; }
        const offset = action === 'cuddle' ? sway.length : 0;
        const frame = this.frameAt(now);
        const same = (frame >= sway.length) === (offset !== 0);
        if (!same || !(this.loop || this.danceEnd > now) || this.danceStart === null
            || (offset && now-this.cheekAt>940)) {
          if(this.dance) this.transition={from:this.dance.slice(),when:now};
          this.cheekAt=offset ? now : -Infinity;
          this.danceStart = now-offset*100;
          this.danceEnd = now+(offset ? cuddle.length*100+460 : sway.length*100);
        }
      }
      this.ax = this.px;
      this.ay = this.py;
      this.action = action;
    }
    frameAt(now) {
      // Only a requested cuddle lingers. Ease in and out of the hold,
      // then continue the source clock without skipping the next step.
      const pause=Number.isFinite(this.cheekAt) ? 460*ease5(clamp((now-this.cheekAt)/940)) : 0;
      return Math.max(0,now-(this.danceStart ?? now)-pause) / 100 % loopKeys.length;
    }
    press(button, x, y, now) {
      if(button==='left'||button==='both'){
        this.comeBack(now);
        this.cancel(now); this.touched=now; this.jumpStart=-Infinity;
        this.motion.press(this,button,x,y,now);
      }else if(button==='right')this.play('tea',now);
    }
    fishSpot(area,dir) {
      const w=this.width,h=this.height,s=this.scale;
      const a=area||{x:0,y:0,width:w,height:h};
      const pad=this.preview?Math.max(61*s,(w-94*s)/2):68*s+12;
      const x=dir>0?a.x+pad:a.x+a.width-pad;
      const y=Math.min(h-74*s,a.y+a.height-76*s-(this.preview?0:9));
      return {x,y};
    }
    goFish(now,area,manual=false) {
      if (this.carry || (this.trip && this.trip.home>now)) return;
      const a=area||{x:0,width:this.width},s=this.scale;
      const dir=this.pinDir || (this.x<=a.x+a.width*.5?1:-1);
      const {x,y}=this.fishSpot(area,dir);
      const distance=Math.hypot(x-this.x,y-this.y);
      const span=clamp(410+distance*1.43,520,Math.max(3150,distance/(1.13*s)));
      this.cancel(now);
      this.touched=now;
      this.trip={x,y,dir,px:this.px,py:this.py,fromX:this.x,fromY:this.y,
        manual,start:now,arrival:now+span,home:now+span+8740,duration:span};
      this.nextFish=now+span+74800;
    }
    comeBack(now) {
      const q=this.trip;
      if(!q || q.home<=now) return;
      q.home=now;q.repeat=false;
      q.x=this.x;q.y=this.y;
      q.duration=clamp(235+Math.hypot(this.x-this.tx,this.y-this.ty)*.56,280,1080);
      this.nextFish=now+22000;
    }
    excursion(now) {
      const q=this.trip;
      if (!q) return null;
      if(!q.manual&&!this.autoFish) this.comeBack(now);
      const back=now>=q.home;
      const duration=q.duration;
      if(back && now>=q.home+duration){
        this.trip=null;
        this.touched=now;
        return null;
      }
      const progress=smooth((now-(back?q.home:q.start))/duration);
      const x=back?mix(q.x,this.tx,progress):mix(q.fromX,q.x,progress);
      const y=back?mix(q.y,this.ty,progress):mix(q.fromY,q.y,progress);
      const fish=fishingPose(q,now);
      return {x,y,fish,active:!back,back};
    }
    scroll(_, delta, now) {
      this.touched = now;
      // Coalesce wheel packets, including high-resolution touchpad events.
      if (now-this.jumpStart < 630) return;
      this.spin = delta < 0 ? -1 : 1;
      this.play('jump', now);
    }
    cancel(now) {
      this.teaStop = Math.min(now,this.teaStop);
      this.danceEnd = Math.min(now,this.danceEnd);
      this.action = '';
    }
    grab() { this.carry = true; this.cancel(this.touched); return true; }
    drop() { this.carry = false; }
    update(dt, now) {
      const s = this.scale, calm = !!reduced?.matches;
      if (!this.trip && this.autoFish && !this.carry && now-this.touched>=22000 && now>=this.nextFish)
        this.goFish(now,this.workArea);
      const trip=this.excursion(now), fish=trip?.fish;
      const tx=trip?.x??this.tx,ty=trip?.y??this.ty;
      const follow = (value, goal, time) => mix(value, goal, 1 - Math.exp(-dt/time));
      this.motion.chase(this,dt,now,tx,ty,calm,!!trip);
      const {vx,vy}=this.motion.velocity(this,now);
      const speed = Math.hypot(vx,vy);
      this.gait = this.steps.update(vx,vy,dt);
      this.clock += dt;
      if (this.danceStart === null) this.danceStart = now;
      if (this.wasLoop && !this.loop) { this.danceEnd=-Infinity; this.touched=now; }
      const pause = (now - this.touched)/1000;
      this.wasLoop=this.loop;
      const performing = !this.motion.stroke && ((this.loop&&!calm) || now < this.danceEnd);
      const resting = !trip && !performing && !this.carry && pause > 6.5 && now-this.danceEnd > 650;
      this.rest = follow(this.rest, Number(resting), resting ? .34 : .082);
      this.reach = follow(this.reach, Number(this.carry), this.carry ? .073 : .105);

      const t = Math.max(0,(now-this.jumpStart)/1000);
      const release = 1-smooth((now-this.teaStop)/185);
      const teaTime = Math.max(0,(now-this.teaStart)/800);
      this.cup = follow(this.cup, release*sample(tea.visible,teaTime),.024);
      const cup = this.cup;
      const drink = teaTime < tea.duration ? release : 0;
      const sip = drink*smooth((teaTime-1.12)/.39)*(1-smooth((teaTime-3.18)/.34));
      const frame = this.frameAt(now);
      const goal = danceFrame((frame+.16)%loopKeys.length);
      const lead = danceFrame((frame+.74)%loopKeys.length);
      if(this.transition){
        const {from,when}=this.transition, f=smooth((now-when)/310);
        for(let j=0;j<goal.length;j++){
          lead[j]=blend(from[j],lead[j],f,j);
          goal[j]=blend(from[j],goal[j],f,j);
        }
        if(f>=1)this.transition=null;
      }
      if (!this.dance) this.dance = goal;
      else for (let j=0; j<goal.length; j++) this.dance[j]=angleKey(j)?goal[j]:follow(this.dance[j],goal[j],.038);
      const dance = this.dance;
      const hop = t<.63 ? 1 : 0;
      const amount = performing && !trip?.active && !this.carry && !hop && !drink ? 1 : 0;
      this.danceAmount = follow(this.danceAmount,amount,amount ? .126 : .098);
      const dancing = smooth(this.danceAmount)*(1-smooth(this.steps.transfer/.94));
      const cuddleWeight=cheeks(frame);
      const glow=cuddleWeight+.38*beat(frame,25,6)+.63*hold(frame,99,115,5,5)+.43*beat(frame,137,7);
      this.blush=follow(this.blush,glow*dancing,glow>this.blush?.124:.25);
      const flight=clamp((t-.108)/.38);
      const jump = hop*4*flight*(1-flight);
      const bend = hop*(Math.sin(Math.PI*clamp(t/.128))**2 + .88*Math.sin(Math.PI*clamp((t-.467)/.154))**2);
      const weight = calm ? .22 : 1;
      const hit = this.motion.update(this,dt,now,!drink&&!hop&&!(fish?.sit>.01),calm);
      const strike=hit.amount, leadSide=hit.side*(1-hit.pair);
      const steps = this.steps.pose(this.gait*(1-strike*(hit.paper?.16:.85))*(1-this.rest)*(1-cup*.8)*(1-jump)*(1-(fish?.sit||0))*weight);
      if(hit.liftFoot){
        const lead=hit.liftFoot<0?steps.left:steps.right,other=hit.liftFoot<0?steps.right:steps.left;
        const lift=Math.abs(hit.liftFoot)*(1-dancing)*(1-this.rest);
        if(!other.lift){
          lead.lift+=8.7*lift;lead.kneeZ+=5*lift;lead.z-=5.4*lift;lead.roll+=.22*lift;
        }
        steps.shift-=2.48*hit.transfer;
        steps.roll+=1.64*hit.transfer;
        steps.bob-=1.5*lift;
      }
      const lean=Math.tanh(vx/300)-.32*this.steps.braking*steps.side;
      this.lean = follow(this.lean,lean*weight,.075);
      this.look = follow(this.look,mix(this.preview ? 0 : -.16*this.side,steps.side*(.9+.38*steps.run),this.gait),.058);
      // A damped pendulum gives the braids and loose lock their own follow-through.
      const lagGoal = this.lean*11 + this.spin*jump*6*weight - dance[0]*.64*dancing*weight
        + 6.3*Math.tanh(hit.rate/10)*weight*(1-drink)*(1-dancing);
      this.lagVelocity += ((lagGoal-this.lag)*100 - this.lagVelocity*10)*dt;
      this.lag += this.lagVelocity*dt;
      const tipTarget=clamp(-this.lagVelocity*.129+this.lean*3+clamp(this.vx/s/90,-2,2),-9,9);
      this.tipSpeed+=((tipTarget-this.trail)*82-this.tipSpeed*9.6)*dt;
      this.trail+=this.tipSpeed*dt;

      const i = (this.clock*idle.duration/4.2)%idle.duration, rest = this.rest;
      const breath = mix(sample(idle.breath,i)*8, sample(sleep.breath,this.clock%sleep.duration)-9,rest);
      const yaw = (this.look*.10*(1-drink)*(1-rest)+hit.lead)*(1-strike)+.29*leadSide*strike;
      // Squat through the knees. Moving the entire character down before
      // takeoff would send both soles through the shadow on landing.
      const lift = jump*28.5*weight;
      const tilt = (sample(idle.tilt,i)-1)*(1-this.gait)+steps.head+this.lean*3.7
        + sample(tea.tilt,teaTime)*drink - jump*4 + rest*13;
      if (!this.carry || !this.hand) this.hand = this.preview ? (this.px < this.width/2 ? 1 : -1) : -this.side;
      const hand = this.hand;
      const pose = {
        t: this.clock, hit, heading:hit.yaw, lift, bend: bend*weight, rest, lean:this.lean, lag:this.lag, breath, yaw, tilt:tilt+leadSide*strike*(3.4+5*hit.tap),
        nod: strike*(4.8+3*hit.tap-2*hit.load)+sample(tea.nod,teaTime)*drink-.54*steps.bob+1.9*this.steps.vertical*steps.stride
          +dancing*(1.7*this.blush-1.64*beat(frame,71,3.9)+1.4*beat(frame,74.5,3.8)),
        blush:Math.max(this.blush,.44*strike+.36*hit.tap)*weight,
        forelock: sample(idle.forelock,i)*2 + sample(tea.forelock,teaTime)*drink*1.7,
        braid: sample(idle.braid,i)*1.8, back: sample(idle.back,i)*2,
        dance, dancing:dancing*(calm ? .4 : 1), jump:jump*(calm ? .4 : 1), spin:this.spin, reach:this.reach, hand,
        steps, legL:steps.left, legR:steps.right,
        cup, sip, level:sample(tea.sip,teaTime), cupLift:smooth((sample(tea.cup,teaTime)+9.65)/3.48),
        cupAngle:sample(tea.angle,teaTime),
      };
      pose.lead=lead;
      pose.trail=this.trail;
      // The shins and the cloth simulation share the same bent knee.
      // Keep the support foot at floor level during every change of lead.
      const rise=dance[9]-dance[11];
      for (let j=0;j<2;j++){
        const leg=j?pose.legR:pose.legL;
        const up=Math.max(0,j?rise:-rise);
        const lift=up*pose.dancing;
        leg.danceKnee=8.1*Math.tanh(lift/12);
        leg.danceHeel=.29*Math.tanh(lift/11);
      }
      pose.roof=21*rest-steps.bob*(1-pose.dancing)+dance[12]*pose.dancing+7*pose.bend;
      for(const leg of [pose.legL,pose.legR])leg.kneeZ+=6.4*pose.bend;
      if(fish && fish.show>0){
        pose.fish=fish;
        pose.tilt=mix(pose.tilt,fish.tilt,fish.sit);
        pose.roof=mix(pose.roof,fish.hip,fish.sit);
        pose.nod=mix(pose.nod,fish.nod,fish.sit);
      }
      const stepArc=strike*(hit.load+.52*hit.rebound)*weight;
      const support=hit.side<0?pose.legL:pose.legR;
      const trailing=hit.side<0?pose.legR:pose.legL;
      trailing.lift+=6.5*stepArc;
      trailing.z-=7.2*stepArc;trailing.roll+=.34*stepArc;
      support.x+=hit.side*stepArc*3.1;
      support.kneeZ+=2.4*hit.tap;
      pose.roof+=strike*(1.7+3.4*hit.tap);
      solveSleeves(pose,this.arms,dt);
      if(strike>0)this.reachFor(pose);
      // The visible cup follows the actual two-hand grip, not the timer.
      // Let go as soon as either sleeve opens for the next interaction.
      const L=pose.left.hand,R=pose.right.hand;
      const error=Math.max(Math.abs(L.x+16),Math.abs(R.x-16),Math.abs(L.y-R.y),Math.abs(hit.yaw)*32);
      pose.grip=smooth((12-error)/9)*cup;
      pose.teaY=(L.y+R.y)*.5-13;
      pose.sip*=pose.grip;
      hairMotion(this.hair,pose,dt);
      pose.surface=this.fabric.update(pose,dt);
      const state = strike>.02 ? (hit.drag?'guide':hit.pair>.5?'catch':'touch') : this.carry ? 'push' : trip?.active ? fish.state : drink ? 'tea' : hop ? 'jump'
        : dancing > .5 ? (frame<sway.length?'sway':'cuddle')
        : resting ? (rest > .93 ? 'sleep' : 'sit')
        : this.gait > .1 ? (speed>215 ? 'run' : 'walk') : 'idle';
      const wrist = (hand===1?pose.right:pose.left).hand;
      const hotspot = { x: this.x+(wrist.x*.516+hand*21)*s,
        y:this.y+(wrist.y-100+pose.roof-lift)*.516*s };
      return { x:this.x+hit.dx*s, y:this.y+hit.dy*s, scale:s, state, pose, hotspot };
    }
    reachFor(p) {
      const h=p.hit;
      for(const side of [-1,1]){
        const limb=side<0?p.left:p.right;
        const active=side===h.side?1:h.pair;
        const f=h.amount;
        const a=limb.shoulder,b=limb.elbow,c=limb.hand;
        // Fit the palm to the target in the local plane, then triangulate
        // two 23-unit links with the elbow pointing down and slightly out.
        const x=clamp(h.aimX/.516*side,34,59);
        const tx=mix(38+5*h.load,mix(x,12.5,h.pair),active);
        const ty=mix(135-7*h.load,clamp(100+h.aimY/.516-p.roof,94,155)-23*h.load-8*h.rebound,active);
        const tz=mix(19,19+14*h.pair+9*h.load,active);
        let dx=mix(c.x,tx*side,f)-a.x,dy=mix(c.y,ty,f)-a.y,dz=mix(c.z,tz,f)-a.z;
        const len=Math.hypot(dx,dy,dz)||1;
        const r=Math.min(1,45.7/len);
        dx*=r;dy*=r;dz*=r;
        const poleX=side*(.31+.49*h.pair),poleY=1,poleZ=-.28;
        const span=dx*dx+dy*dy+dz*dz;
        const offset=Math.sqrt(Math.max(0,529-span*.25));
        const ux=mix(b.x-a.x-dx*.5,poleX*offset,f);
        const uy=mix(b.y-a.y-dy*.5,poleY*offset,f);
        const uz=mix(b.z-a.z-dz*.5,poleZ*offset,f);
        const proj=(dx*ux+dy*uy+dz*uz)/Math.max(span,.001);
        const px=ux-dx*proj,py=uy-dy*proj,pz=uz-dz*proj;
        const m=offset/Math.max(.00001,Math.hypot(px,py,pz));
        Object.assign(b,{x:a.x+dx*.5+px*m,y:a.y+dy*.5+py*m,z:a.z+dz*.5+pz*m});
        Object.assign(c,{x:a.x+dx,y:a.y+dy,z:a.z+dz});
        limb.wristPitch=mix(limb.wristPitch,-.32*h.tap,f);
      }
    }
  }

  window.YayaController = YayaController;
})();
