'use strict';

// This cursor lives only inside the playground. Drive the same recognizers as
// the desktop with local coordinates, including the pauses between gestures.
(() => {
  const ease=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
  const mix=(a,b,k)=>a+(b-a)*k;
  const kinds={pig:'摸头',aemeath:'摸头',phoebe:'画圈',yaya:'牵手',lucille:'牵手'};
  class CursorLesson {
    static label(coat){return kinds[coat]||'推球'}
    constructor(coat,w,h,size){
      const s=Math.min(size/100,w/282,h/253);
      const scene=this.scene=new CursorCatScene(w,h,coat,s,false,true);
      this.kind=CursorLesson.label(coat);
      this.age=0;
      this.end=this.kind==='画圈'?4540:this.kind==='摸头'?4320:4050;
      scene.autoFish=scene.loop=scene.phoebeSit=false;
      this.sample(0);
    }
    advance(time){
      // A late frame must not skip the button-down or the turning point.
      const next=this.age+Math.min(80,Math.max(0,time-(this.last??time)));
      this.last=time;
      if(next>=this.end)return false;
      const start=this.age,n=Math.ceil((next-start)*.06-1e-7);
      for(let i=1;i<=n;i++)this.sample(mix(start,next,i/n));
      this.age=next;
      return true;
    }
    sample(t){
      const scene=this.scene,{width:w,height:h,scale:s,coat}=scene;
      let x,y,down=false;
      if(this.kind==='摸头'){
        const pig=coat==='pig';
        const x0=w*.5-(pig?76:63)*s,y0=h*.56-23*s;
        // The first walk, turn to face the pointer and resting pause must
        // all finish before approaching the crown.
        const stroke=t-1700,approach=ease(stroke/310);
        if(stroke>0&&!this.head){
          const c=scene.cat;
          this.head={x:c.x+(pig?18*Math.sin(c.yaw)*s:0),y:c.y-(pig?32:35)*s};
        }
        const sweep=2*Math.PI*3*ease((stroke-310)/1550);
        x=mix(x0,this.head?.x??x0,approach)+s*22*Math.sin(sweep);
        y=mix(y0,this.head?.y??y0,approach);
        this.hint=stroke<0?'先等伙伴站稳':stroke<310?'把指针移到头顶':
          scene.state==='pet'?(pig?'呼噜呼噜…':'再摸摸嘛'):'在头顶左右轻扫';
      }else if(this.kind==='画圈'){
        const r=Math.min(w*.15,h*.18),cx=Math.max(r+12,w*.5-62*s-r),cy=h*.48;
        const angle=2*Math.PI*ease((t-480)/1010);
        this.circle={cx,cy,r,angle,alpha:1-ease((t-1510)/290)};
        x=cx+r*Math.cos(angle);y=cy+r*Math.sin(angle);
        this.hint=scene.state==='wish'?'等星星落回发夹':'松开按键，画一个圆';
      }else{
        const hand=this.kind==='牵手';
        const lead=ease((t-340)/580),drag=ease((t-1640)/1340);
        const x0=hand?w-(158-47*lead)*s:w*.27;
        const y0=hand?h*.32:h*.54;
        x=mix(x0,w*(hand?.23:.75),drag);
        y=mix(y0,h*.57,drag)+(hand?1:-1)*h*.095*Math.sin(2*Math.PI*drag);
        down=t>=1370&&t<3060;
        this.hint=t<1370?(hand?'靠近边缘，伙伴会换边':'把指针停在一侧'):
          t<1640?'按住左键':down?(hand?'拖动，牵着她走':'拖动，推着球走'):'松开左键，恢复跟随';
      }
      const action=down&&!this.down?'left':!down&&this.down?'up':undefined;
      this.x=x;this.y=y;this.down=down;
      scene.input({x,y,action},t);
      scene.step(t);
    }
    draw(ctx){
      const c=this.circle;
      ctx.save();
      if(c?.alpha>0&&c.angle>0){
        ctx.beginPath();ctx.arc(c.cx,c.cy,c.r,0,c.angle);
        ctx.lineWidth=2;ctx.strokeStyle='rgba(255,231,163,'+.85*c.alpha+')';ctx.stroke();
      }
      ctx.translate(this.x,this.y);
      ctx.lineJoin='round';
      if(this.down){
        ctx.beginPath();ctx.arc(0,0,10,0,2*Math.PI);
        ctx.fillStyle='#ffd7804d';ctx.fill();ctx.strokeStyle='#ffdd94';ctx.lineWidth=1.5;ctx.stroke();
      }
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(1.8,18);ctx.lineTo(6.1,13.3);
      ctx.lineTo(9.6,20.7);ctx.lineTo(13,19);ctx.lineTo(9.5,12);ctx.lineTo(16,11.6);ctx.closePath();
      ctx.fillStyle=this.down?'#ffdf8b':'#fff';ctx.strokeStyle='#102b49';ctx.lineWidth=1.6;
      ctx.fill();ctx.stroke();ctx.restore();
    }
  }
  window.CursorLesson=CursorLesson;

  // These marks only guide the hand. The actual rig, including its normal
  // tolerances and cooldowns, decides whether a gesture succeeded.
  class CursorPractice {
    constructor(coat,live){
      this.kind=CursorLesson.label(coat);
      this.live=live;
      this.coat=coat;
      this.drag=this.kind==='牵手'||this.kind==='推球';
      this.done=false;
    }
    hint(scene){
      if(this.done){
        if(this.drag&&scene?.down)return this.kind==='牵手'?'牵住啦，松开左键就好':'松开左键，让毛线球滚出去';
        return {画圈:'画成啦，菲比捧起了星星',摸头:'摸到啦，爱心冒出来了',牵手:'牵手成功，她跟上你啦',推球:'毛线球滚起来啦'}[this.kind];
      }
      if(this.live)return {画圈:'松开鼠标按键，在桌面上画一圈',摸头:'等桌面伙伴站稳，轻扫头顶',牵手:'在空白处按住左键，拖动牵手',推球:'在空白处按住左键，拖动推球'}[this.kind];
      if(this.drag)return scene?.down?'按住左键，继续拖动':'按住左键，沿虚线拖动';
      if(this.kind==='画圈')return '不按鼠标，沿虚线画一圈';
      const c=scene?.cat;
      if(!c||c.born==null||scene.lastTime-(c.activeAt??c.born)<650)return '先等伙伴站稳';
      return c.pet?.entered!=null?'往回扫一遍，轻轻摸摸头':'在金色标记处来回轻扫';
    }
    place(scene){
      if(this.kind!=='画圈'||this.live)return;
      // Keep the guide and the brim in separate halves. Only the gaze
      // follows the user's hand while the real circle recognizer listens.
      const {width:w,height:h,scale:s,cat:c}=scene;
      const r=this.radius=Math.min(49,w*.148,h*.205);
      this.cx=Math.max(r+12,(w-r-64*s-16)/2);
      this.cy=h*.51;
      c.tx=w-this.cx;
      c.ty=this.cy;
    }
    draw(ctx,scene,time){
      if(this.done||this.live)return;
      const {width:w,height:h,cat:c,scale:s}=scene;
      const line=(path,dotted=false,color='#ffe49d')=>{
        ctx.setLineDash(dotted?[4,5]:[]);
        ctx.strokeStyle='#102342bb';ctx.lineWidth=3.6;ctx.stroke(path);
        ctx.strokeStyle=color;ctx.lineWidth=1.7;ctx.stroke(path);
      };
      const ring=(x,y,r)=>{
        const p=new Path2D();
        p.arc(x,y,r,0,Math.PI*2);
        line(p);ctx.fillStyle='#ffdf8940';ctx.fill(p);
      };
      const arrow=(x,y,dir)=>{
        const p=new Path2D();
        p.moveTo(x-5*dir,y-4);p.lineTo(x,y);p.lineTo(x-5*dir,y+4);
        line(p);
      };
      ctx.save();ctx.lineCap=ctx.lineJoin='round';
      const path=new Path2D();
      if(this.kind==='画圈'){
        const {radius:r,cx:x,cy:y}=this;
        path.arc(x,y,r,0,Math.PI*2);line(path,true);
        ring(x+r,y,4);
        const trail=new Path2D();
        let pen=false;
        for(const q of c.gestures.points){
          if(q.now<time-1250||Math.hypot(q.x-x,q.y-y)>r+19){pen=false;continue}
          if(pen)trail.lineTo(q.x,q.y);
          else trail.moveTo(q.x,q.y);
          pen=true;
        }
        line(trail,false,'#9ffff0');
      }else if(this.kind==='摸头'){
        const pig=this.coat==='pig';
        const x=c.x+(pig?18*Math.sin(c.yaw)*s:0),y=c.y-(pig?32:35)*s;
        const r=Math.max(15,24*s);
        path.moveTo(x-r,y);path.quadraticCurveTo(x,y-6,x+r,y);
        line(path,true);arrow(x-r,y,-1);arrow(x+r,y,1);
      }else{
        const y=h*.55,l=w*.22,r=w*.78;
        path.moveTo(l+10,y);path.lineTo(r,y);
        line(path,true);ring(l,y,7);arrow(r,y,1);
      }
      ctx.restore();
    }
  }
  window.CursorPractice=CursorPractice;
})();
