// One CSS pixel is one unit in the transport's local plane. Pose Z is
// projected about the tape, so moving the camera never changes drop bounds.
export const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
export const ease=t=>{ t=clamp(t); return t*t*(3-2*t); };
export const mix=(a,b,t)=>a+(b-a)*t;
export const pose=(x,y,z,rx,ry,rz,s)=>({x,y,z,rx,ry,rz,s});
export function between(a,b,t){
  const result={};
  for(const k in a)result[k]=mix(a[k],b[k],t);
  return result;
}

// Semi-implicit damped springs. Split slow frames into small steps and use
// angular velocity in radians/second, independent of the monitor refresh rate.
export class Inertia {
  constructor(initial){this.reset(initial);}
  reset(initial){
    this.position={...initial};
    this.velocity={};
    for(const k in initial)this.velocity[k]=0;
  }
  advance(goal,dt,frequency,ratio){
    const n=Math.max(1,Math.ceil(dt*240)),h=dt/n;
    let remaining=0;
    for(const k in goal){
      let v=this.velocity[k],p=this.position[k];
      const f=k==='ry'||k==='rz'||k==='rx'?frequency*.72:frequency;
      for(let i=0;i<n;i++){
        v+=(f*f*(goal[k]-p)-2*ratio*f*v)*h;
        p+=v*h;
      }
      const precision=k==='s'?0.0001:.035;
      if(Math.abs(p-goal[k])<precision && Math.abs(v)<f*precision){
        p=goal[k];v=0;
      }else remaining++;
      this.velocity[k]=v;this.position[k]=p;
    }
    return remaining;
  }
}

export function dimensions(width,height,tape){
  const stacked=width<height*1.5;
  const size=stacked?Math.min(width*.76,height*.588):Math.min(width*.459,height*1.125,tape*1.32);
  const x=stacked?0:Math.min(size*.594,width*.49-size*.5);
  const y=stacked?height*.241:height*.018;
  const w=stacked?Math.min(tape*.88,height*.474):Math.min(tape,width*.398);
  const homeX=stacked?0:-x*.91,homeY=stacked?-height*.256:-height*.035;
  const stored=pose(0,-.09615*tape,0,-21,37,-90,.77);
  const bay=pose(x,y-size*.021,0,-4.5,0,0,size*.747/tape);
  const bench=pose(homeX,homeY,tape*.125,-18,24,-7,w/tape);
  const gate=pose(x,y-size*.135,tape*.15,-15,0,0,bay.s*1.01);
  return {width,height,tape,stacked,size,x,y,bench,bay,stored,gate,
    detent:clamp(tape*.18,36,63),lens:Math.max(750,tape*3.8)};
}

// Retaining lip resists the last few millimetres. A lateral pull also
// releases the catch, but only after the shell has moved along its guides.
export function railTravel(dx,dy,detent){
  const pull=Math.max(-dy,Math.abs(dx)*.75,-dy*.8+Math.abs(dx)*.35);
  const amount=clamp(pull/detent);
  return {broken:amount>=1,progress:.50*amount*(.94+.12*Math.sin(Math.PI*amount))};
}
export function field(g,x,y){
  const dx=(x-g.bay.x)/g.size,dy=(y-g.bay.y)/g.size;
  const d=Math.hypot(dx/.435,dy/.296);
  return {strength:ease((1.58-d)/1.03),inside:d<.91,catchable:Math.abs(dx)<.436&&Math.abs(dy)<.30};
}
export function inHand(g,point,pressure){
  const {tape,width,height}=g;
  const vx=clamp(point.vx/tape,-3,3),vy=clamp(point.vy/tape,-3,3);
  const reach=clamp((point.x-g.x)/width*2,-1,1);
  const depth=clamp(-point.y/height,-.5,.5);
  const scale=g.bench.s*(.95+depth*.09);
  const moving=pose(
    point.x-point.ox,point.y-point.oy,
    tape*(.16+depth*.15+.013*Math.abs(vy)),
    -15+vy*4-depth*11, -reach*32-vx*6, vx*3.6+vy*1.6+reach*4,scale);
  return between(moving,g.gate,pressure*.96);
}
export function transform(p,lens,y0=0){
  return 'translate3d('+p.x+'px,'+(p.y-y0)+'px,0) perspective('+lens+'px) translateZ('+p.z+'px) '+
    'rotateX('+p.rx+'deg) rotateY('+p.ry+'deg) rotateZ('+p.rz+'deg) scale3d('+p.s+','+p.s+','+p.s+')';
}


// Project the eight corners with the same Z/Y/X rotation order and lens as
// the painted shell. The constraint is on the solid, not its centre point.
export function contain(g,p){
  const r=Math.PI/180;
  const ax=Math.sin(p.rx*r),bx=Math.cos(p.rx*r);
  const ay=Math.sin(p.ry*r),by=Math.cos(p.ry*r);
  const az=Math.sin(p.rz*r),bz=Math.cos(p.rz*r);
  const a=g.tape*p.s*.5;
  let l=0,t=0,b=0,rgt=0;
  for(let i=0;i<8;i++){
    const x=(i&1?a:-a),y=.641*(i&2?a:-a),z=.095*(i&4?a:-a);
    const x1=x*bz-y*az,y1=x*az+y*bz;
    const z2=z*by-x1*ay,x2=x1*by+z*ay;
    const lens=g.lens/(g.lens-p.z-y1*ax-z2*bx);
    const u=x2*lens,v=(y1*bx-z2*ax)*lens;
    l=Math.min(l,u);rgt=Math.max(rgt,u);t=Math.min(t,v);b=Math.max(b,v);
  }
  const hw=g.width*.5-7,hh=g.height*.5-7;
  return {...p,x:clamp(p.x,-hw-l,hw-rgt),y:clamp(p.y,-hh-t,hh-b)};
}
