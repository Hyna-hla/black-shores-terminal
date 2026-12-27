'use strict';

// A front panel and two sleeve spines. The skeleton supplies anchors and
// collision envelopes only. Positions are integrated in character space.
(() => {
  const W=11,H=11, N=W*H, rings=9, pitch=1/240;
  const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
  const width=[17.5,25.6,27,27.3,27.8,27.55,29.8,30.7,31.1,34.8,36.1];
  const rest=new Float32Array(3*N);
  const mass=new Float32Array(N), links=[];
  for (let r=0;r<H;r++) for(let j=0;j<W;j++) {
    const i=r*W+j, u=(j-5)/5, v=r/10, a=u*1.24;
    rest[3*i]=width[r]*Math.sin(a)/Math.sin(1.24);
    const drape=v*v*(1.22*Math.cos(5*u+.48)+.82*Math.cos(9*u-.51));
    rest[3*i+1]=98+74.5*v+1.1*(1-v)*u*u-1.9*v*u*u+drape;
    rest[3*i+2]=(16+4.5*Math.sin(v*2.6)+1.5*v)*Math.cos(a)+drape*1.54;
    mass[i]=r===0 ? 0 : Math.min(1,.24+.2*r);
    const edge=(b,k)=>{
      const l=Math.hypot(rest[3*i]-rest[3*b],rest[3*i+1]-rest[3*b+1],rest[3*i+2]-rest[3*b+2]);
      if (mass[i]+mass[b]>0) links.push(3*i,3*b,l,k*mass[i]/(mass[i]+mass[b]),k*mass[b]/(mass[i]+mass[b]));
    };
    if (j) edge(i-1,.86);
    if (r) edge(i-W,.91);
    if (j && r) edge(i-W-1,.46);
    if (j<W-1 && r) edge(i-W+1,.46);
    if (j>1) edge(i-2,.31);
    if (r>1) edge(i-2*W,.39);
  }
  const bonds=Float32Array.from(links);
  function relax(x,reverse) {
    let n=reverse?bonds.length-5:0, jump=reverse?-5:5;
    for(let i=0;i<bonds.length;i+=5,n+=jump) {
      const a=bonds[n], b=bonds[n+1];
      const dx=x[a]-x[b],dy=x[a+1]-x[b+1],dz=x[a+2]-x[b+2];
      const stretch=1-bonds[n+2]/Math.sqrt(dx*dx+dy*dy+dz*dz+.00001);
      const wa=stretch*bonds[n+3], wb=stretch*bonds[n+4];
      x[a]-=wa*dx; x[a+1]-=wa*dy; x[a+2]-=wa*dz;
      x[b]+=wb*dx; x[b+1]+=wb*dy; x[b+2]+=wb*dz;
    }
  }
  class Fabric {
    constructor() {
      const len=3*N+6*rings;
      this.cur=new Float32Array(len);
      this.prev=new Float32Array(len);
      this.dest=new Float32Array(len);
      this.old=new Float32Array(len);
      this.target=new Float32Array(len);
      this.view=new Float32Array(len);
      this.fraction=0;
      this.started=false;
    }

    anchors(p) {
      const out=this.dest;
      const angle=p.body*Math.PI/180, co=Math.cos(angle),si=Math.sin(angle);
      const m=p.rootX, y0=p.roof-p.lift;
      const yL=p.left.shoulder.y, yR=p.right.shoulder.y;
      const tension=arm=>clamp((133-arm.elbow.y)*.032+(141-arm.hand.y)*.010,0,1);
      const leftPull=tension(p.left),rightPull=tension(p.right);
      const front=p.turn*.55+p.lean*.35;
      const weight=clamp(p.body/15,-1,1);
      p.pull=[leftPull,rightPull];
      const vx=p.lean*3.5;
      const seat=p.fish?.sit||0;
      for(let r=0;r<H;r++) {
        const v=r/10;
        const yaw=p.turn*(.43-.22*v), cy=Math.cos(yaw),sy=Math.sin(yaw);
        const follow=1-.48*v;
        for(let j=0;j<W;j++) {
          const k=(r*W+j)*3, u=(j-5)/5;
          const edge=Math.abs(u);
          const tension=u<0?leftPull:rightPull;
          const slack=(tension+.38*u*weight)*edge;
          const lift=slack*(1.3+6.4*v-3.2*v*v);
          const gather=Math.sin((v-.45)*11+u*(1.7+front))*.96;
          // A passing knee pushes its own half of the hem. The opposite
          // edge remains free to trail and settle under the panel constraints.
          const leg=u<0?p.legL:p.legR;
          const contact=(leg.kneeZ+.21*leg.lift+leg.danceKnee)*v*v*v*(4*edge*(1-edge));
          const z=rest[k+2]+seat*v*v*(9-5*edge)+gather*slack*1.8+2.1*edge*v*v*Math.sin(7*u+p.body*.15)+contact*.63;
          const x=rest[k]*cy+(z-7)*sy;
          const raise=(1-v)**3*((yL+yR)*.5-112 + ((yR-yL)*.5-19*si)*u);
          const y=(rest[k+1]-102)*(1-.13*p.rest-.103*seat*v)+raise*edge*.39-lift;
          out[k]=m+x*co+seat*v*v*(u*4+(p.fish?.dir||0)*3)-y*si*follow+vx+u*(slack*1.75+gather*slack*1.42);
          out[k+1]=102+y0+x*si*(1-.14*v)+y*co-contact*.34;
          out[k+2]=z*cy-rest[k]*sy+p.breath*(1-v)*.35;
        }
      }
      for(let side=0;side<2;side++) {
        const {shoulder:a,elbow:b,hand:c,walk}=side?p.right:p.left;
        for(let j=0;j<rings;j++) {
          const k=3*(N+side*rings+j), t=j/(rings-1);
          // Round the elbow over a section of the sleeve rather than pinning
          // a crease to a single point. Layer the cuff in front of the bodice.
          const f=2*t-1, h=Math.sqrt(f*f+.105)/Math.sqrt(1.105);
          const wa=(h-f)*.5, wc=(h+f)*.5, wb=1-h;
          out[k]=a.x*wa+b.x*wb+c.x*wc+vx;
          out[k+1]=a.y*wa+b.y*wb+c.y*wc+y0;
          out[k+2]=13+a.z*wa+b.z*wb+c.z*wc+walk*(2.8+2.6*t);
        }
      }
    }

    integrate(t,p) {
      const q=this.cur, before=this.prev, goal=this.target;
      const h2=pitch*pitch;
      for(let k=0;k<q.length;k++)
        goal[k]=this.old[k]+(this.dest[k]-this.old[k])*t;
      for(let i=0,k=0;k<q.length;i++,k+=3) {
        const row=Math.floor(i/W), onArm=i>=N, j=(i-N)%rings;
        const pinned=onArm ? j===0||j===rings-1 : row===0;
        const v=onArm?0:row/10;
        const pull=onArm ? 2350 : 107+615*(1-v)**2;
        const drag=onArm ? .889 : .938+.024*v;
        for(let axis=0;axis<3;axis++){
          const a=k+axis, value=q[a];
          const vel=(value-before[a])*drag;
          const force=(goal[a]-value)*pull+(axis===1?238:axis===0?-p.lean*365:0);
          before[a]=value;
          q[a]=pinned?goal[a]:value+vel+force*h2;
        }
      }
      relax(q,false);
      relax(q,true);
      // Unilateral support at the body. The lower rows can swing freely
      // beyond the hips, but cannot pass through the legs or ride up the body.
      for(let i=W;i<N;i++) {
        const k=i*3, v=Math.floor(i/W)/10, u=Math.abs(i%W-5)/5;
        // Underarm seams pull up when the corresponding arm rises. Spread
        // this load into the adjacent columns instead of lifting the panel.
        const seam=u*u*u*(.012+.073*Math.sin(Math.PI*v));
        q[k]+=(goal[k]-q[k])*seam;
        q[k+1]+=(goal[k+1]-q[k+1])*seam;
        q[k+2]+=(goal[k+2]-q[k+2])*(.007+seam*.58);
        const limit=1.3+v*11;
        q[k]=clamp(q[k],goal[k]-limit,goal[k]+limit);
        q[k+1]=clamp(q[k+1],goal[k+1]-2.2-v*3,goal[k+1]+2.2+v*2);
        const floor=goal[k+2]-.8-3.2*u-v*v*3.2;
        q[k+2]=clamp(q[k+2],floor,goal[k+2]+3+4*v);
      }
      // Soft attachments to the arm, with neighbouring bands sharing tension.
      for(let side=0;side<2;side++) {
        const start=3*(N+side*rings);
        for(let j=1;j<rings-1;j++)for(let k=start+j*3;k<start+j*3+3;k++) {
          const bend=(q[k-3]+q[k+3]-2*q[k])-(goal[k-3]+goal[k+3]-2*goal[k]);
          const radius=j===1||j===rings-2?1.6:3.1;
          q[k]=clamp(q[k]+.23*bend,goal[k]-radius,goal[k]+radius);
        }
      }
    }

    update(p,dt) {
      this.anchors(p);
      if(!this.started){
        this.prev.set(this.dest);this.cur.set(this.dest);this.old.set(this.dest);
        this.started=true;
      }
      const total=this.fraction+dt/pitch;
      const steps=Math.floor(total+1e-8);
      for(let j=1;j<=steps;j++)this.integrate(Math.min(1,(j-this.fraction)*pitch/dt),p);
      this.fraction=Math.max(0,total-steps);
      this.old.set(this.dest);
      for(let k=0;k<this.view.length;k++) {
        const shift=k%3===0?p.lean*3.5:k%3===1?p.roof-p.lift:0;
        this.view[k]=this.prev[k]+(this.cur[k]-this.prev[k])*this.fraction-shift;
      }
      return this.view;
    }
  }
  Object.assign(Fabric,{W,H,N,rings,rest});
  window.YayaFabric=Fabric;
})();
