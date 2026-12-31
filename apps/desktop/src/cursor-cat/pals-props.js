'use strict';
// Props are drawn in local screen units, over the projected rig. A moving
// grip follows both paw joints; the fan, floor and its remote stay planted.
(() => {
  const {sin,cos,PI}=Math,ink='#432a44',cream='#fff9f5',ice='#cce7f3';
  function oval(c,x,y,rx,ry,fill,line=ink,w=1.3){
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,PI*2);paint(c,fill,line,w);
  }
  function paint(c,fill,line,w){
    if(fill){c.fillStyle=fill;c.fill()}
    if(line){c.strokeStyle=line;c.lineWidth=w;c.stroke()}
  }
  function path(c,d,fill,line=ink,w=1.3){
    const p=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(line){c.strokeStyle=line;c.lineWidth=w;c.stroke(p)}
  }
  function local(c,x,y,size,fn,rot=0){
    if(!(size>.008))return;
    c.save();c.translate(x,y);c.scale(size,size);c.rotate(rot);fn();c.restore();
  }
  function glint(c,x,y,s){
    local(c,x,y,s,()=>path(c,'M0 -5 Q.6 -.7 4 0 Q.6 .5 0 5 Q-.6 .6 -4 0 Q-.5 -.7 0 -5','#ffe485','#fff7de',.9));
  }
  function heart(c,x,y,s){
    local(c,x,y,s,()=>path(c,'M0 4C-11 -2 -3 -8 0 -4C4 -8 10 -2 0 4','#ff8ca6','#fff8ef',1.15),-.18);
  }
  function fan(c,u,t,calm){
    local(c,-67,49,u,()=>{
      oval(c,0,2,20,5,'#2b25432b',null);
      oval(c,-1,0,17.5,4.3,'#a6b4cc');
      oval(c,-1,-2,17,3.45,cream,ink,1.2);
      path(c,'M-5 -32L-6 -4Q-4 -1 1 -3L2 -32Z',ice);
      oval(c,8,-2,2.4,1.1,'#f2999e',ink,.75);
      path(c,'M-6 -63Q-24 -64 -24 -43Q-23 -21 -7 -21L2 -21L2 -63Z',cream);
      path(c,'M-19 -54Q-25 -41 -17 -32',null,'#a8b7d1',2);
      oval(c,1,-42,15.2,22,'#8594b1');
      c.save();c.translate(1,-42);c.scale(.66,1);
      c.save();c.rotate(t*(calm?2:16));
      for(let i=0;i<4;i++){
        c.rotate(PI*.5);path(c,'M-2 -2Q-14 -14 -4 -18Q6 -20 5 -13L2 -1Z','#d7effb','#677997',.8);
      }
      c.restore();
      for(let i=0;i<14;i++){c.rotate(PI/7);path(c,'M0 0L0 -21',null,ink,.94)}
      oval(c,0,0,15,15,null,ink,1);oval(c,0,0,20,20,null,cream,1.45);
      oval(c,0,0,5.1,5.1,cream);oval(c,-1,-1,1.9,1.9,ice,null);
      c.restore();
      if(!calm)for(let i=0;i<3;i++){
        const v=(t*1.65+i*.35)%1;
        c.save();c.translate(16+v*20,-55+i*11);c.globalAlpha*=sin(v*PI)*.84;
        path(c,'M0 0Q8 -4 16 -1T25 -3',null,'#e0faff',1.45);c.restore();
      }
      local(c,26,1,.88,()=>{
        path(c,'M-12 -5H7L13 -1V5H-11Z',ice);path(c,'M-12 -5H7L13 1H-7Z',cream);
        for(let i=0;i<4;i++)oval(c,i*4-6,-2.7,1.15,.72,i?'#9da8ba':'#ee8298',null);
      },.18);
    });
  }
  function seal(c,x,y,u,t){
    local(c,x,y,u,()=>{
      path(c,'M10 0Q17 -8 18 -3Q18 0 14 2Q19 5 14 6L9 4Z',cream);
      path(c,'M-13 1Q-9 -9 -2 -9Q9 -10 13 2Q15 6 10 6L7 4Q-3 7 -9 4Q-17 7 -13 1Z',cream);
      oval(c,-6,-2,1.07,1.39,ink,null);oval(c,3.3,-2,1.07,1.39,ink,null);
      oval(c,-9,.1,1.55,.83,'#ffc2c9',null);oval(c,6,.1,1.55,.83,'#ffc2c9',null);
      path(c,'M-4 0Q-3 2 -1.4 .3Q0 2 1 0M-2 -1H-1',null,ink,1);
    },.068*sin(t*7));
  }
  function gamepad(c,f,t,calm){
    const [x1,y1]=f.point('PawR',-.246,.294,.16);
    const [x2,y2]=f.point('PawL',.228,.294,.16);
    // The casing is rigid. Fade it in only once both grips meet a paw,
    // including on atlas frames where the wrist positions are quantized.
    const distance=Math.hypot(x2-x1,y2-y1);
    const u=Math.min(1,Math.max(0,(36-distance)/6),f.fx.pad*1.24);
    if(u<=0)return;
    const grip=u*u*(3-2*u),angle=Math.atan2(y2-y1,x2-x1);
    local(c,(x1+x2)/2,(y1+y2)/2-.5,1.06,()=>{
      c.globalAlpha*=grip;
      oval(c,0,4,12,5,'#5d344635',null);
      path(c,'M-14 5Q-14 -3 -10 -6Q-8 -8 -4 -6L4 -6Q10 -8 12 -3L14 5Q14 10 10 8L5 4H-5L-10 8Q-14 10 -14 5Z','#64557c',ink,1.55);
      path(c,'M-12 2Q-11 -6 -7 -5H7Q11 -5 12 2L7 1Q0 4 -7 1Z','#9b93b2',null);
      path(c,'M-9 -5Q-7 -6 -4 -5H5Q7 -6 9 -5',null,'#ded4e5',.81);
      path(c,'M-10 -1H-4M-7 -4V2',null,'#302741',1.9);
      for(let i=0;i<4;i++){
        const phase=i*PI/2;
        oval(c,7.3+2.47*cos(phase),-1+2.3*sin(phase),1.06,1.06,
          !calm&&sin(t*23+i)> .66?'#fff9ae':['#ff93a4','#8debcc','#83defd','#ffe099'][i],ink,.52);
      }
      oval(c,-1,1.6,1.13,.49,'#c3fbff',null);
      oval(c,1.9,1.6,1.13,.49,'#fce3be',null);
      for(const side of [-1,1]){
        const tap=calm?0:Math.max(0,sin(t*23+side*1.56));
        c.save();c.scale(side,1);c.translate(13.4-tap,1.1-.72*tap);
        path(c,'M2 -3Q-1 -4 -2.8 -1.3Q-4 1.3 -1.7 2.4Q.7 3.6 2.8 1.6','#fff8fa','#83536a',.82);
        path(c,'M-2.1 1Q-.5 2.6 1.2 1.9',null,'#ffd2dc',.93);
        c.restore();
      }
    },angle*.72);
  }
  function pat(c,x,y,u,t){
    local(c,x,y-18*(1-u)+1.5*sin(t*19),u,()=>{
      path(c,'M-14 -13Q-17 -22 -10 -24Q-2 -26 4 -19L5 -9Z','#859bc7');
      path(c,'M-13 -13Q-7 -17 2 -11L5 -7L-10 -6Z',ice);
      path(c,'M-9 0Q-14 -2 -10 -8Q-8 -11 -4 -9Q1 -12 5 -8Q12 -8 11 -2Q11 2 6 1L4 0Q0 3 -2 1L-3 0Q-6 2 -9 0Z',cream);
      path(c,'M-3 0L-3 -2M4 0L4 -2',null,ink,.9);
    },-.08);
  }
  function spirit(c,x,y,u,t){
    local(c,x,y,u,()=>{
      c.globalAlpha*=.83;
      path(c,'M-13 3Q-15 -8 -7 -10Q-5 -15 -2 -11Q3 -12 6 -10Q10 -14 11 -6Q16 0 10 5Q8 7 13 10Q6 14 2 10Q-11 14 -13 3Z',
        '#f4fbff','#c2d8ee',1.25);
      oval(c,-4,-2,1.25,1.6,'#566687',null);oval(c,5,-2,1.25,1.6,'#566687',null);
      oval(c,1,2,4.2,2.9,'#ffbbca','#b17b99',.76);
      for(const x of [-.5,2.5])oval(c,x,2,.57,1.07,ink,null);
      oval(c,-1,-14,6.5,1.6,null,'#ffe4a1',1.33);
    },.13*sin(t*6));
  }
  function behind(c,f,v){
    const {fx,ground}=f;
    c.lineJoin=c.lineCap='round';
    const air=fx.air||0,pig=f.size>108;
    const shadow=c.createRadialGradient(0,0,0,0,0,1);
    shadow.addColorStop(0,'#2a1e38a3');shadow.addColorStop(.66,'#31234245');shadow.addColorStop(1,'#31234200');
    function patch(x,y,w,h,alpha){
      if(alpha<.015)return;
      c.save();c.translate(x,y);c.scale(w,h);
      c.fillStyle=shadow;c.globalAlpha*=alpha*f.opacity;
      c.fillRect(-1,-1,2,2);c.restore();
    }
    const spread=(pig?47:32)*(1-.23*air+.12*fx.land);
    patch(0,ground+1,spread,(pig?8:6.6)-air*1.8,.65-.40*air);
    for(const [x,y,pressure] of f.feet){
      patch(x,y+1,pig?12:11,3.1,pressure*(1-air)*.93);
    }
    if(fx.roll)patch(0,ground+2,35,4.5,fx.roll*(1-air)*.76);
    if(fx.fan)fan(c,fx.fan,v.time,v.calm);
    if(fx.land)for(const s of [-1,1])local(c,s*34,ground-6,fx.land,()=>{
      c.scale(s,1);path(c,'M0 -3L8 -9M4 1L14 0',null,'#ffe9bb',2.3);
    });
  }
  function front(c,f,v){
    const {fx}=f,t=v.time;
    c.lineCap=c.lineJoin='round';
    if(fx.plus){
      const k=v.hit.side>0?'L':'R',point=f.point('Fore'+k,k==='L'?.198:-.198,.026,.234);
      if(v.hit.pair>.5)point[0]=0;
      const p=fx.plusPhase;
      local(c,point[0],point[1]+6-12*p,fx.plus*(.9+.12*sin(p*PI)),()=>{
        oval(c,0,0,10.5,10.5,'#fcfffff2','#2882b4',1.7);
        path(c,'M-7 0H-1M-4 -3V3M2 -2L5 -4V4',null,'#267db1',1.9);
        glint(c,9,-8,.8);
      });
    }
    if(fx.poke){
      const [x,y]=f.point('Body',-.32,.433,-.125);
      local(c,x-15*(1-fx.stab),y,fx.poke,()=>{
        const len=17-13*fx.stab;
        c.translate(-len,0);
        path(c,'M0 -2.3H-13Q-16 0 -13 2.3H0Z','#a36148',ink,1.6);
        oval(c,-8,0,.9,.9,'#ffe0a4',null);
        c.scale(len/17,1);path(c,'M0 -3L17 -1Q13 3 0 3Z','#f4f8ff',ink,1.35);
        path(c,'M1 1H10',null,'#a2bac9',.88);
      });
      if(fx.stab>.83)glint(c,x-1,y,1.26);
    }
    if(fx.spirit)spirit(c,15+8*sin(t*4.1),-23-28*fx.drift,fx.spirit,t);
    if(fx.hungry){
      local(c,0,-53,fx.hungry,()=>{
        c.font='bold 12px "Microsoft YaHei UI", sans-serif';c.textAlign='center';
        c.fillStyle=ink;c.lineWidth=3.5;c.strokeStyle=cream;
        c.strokeText('好饿啊…',0,4);c.fillText('好饿啊…',0,4);
      });
    }
    if(fx.pad)gamepad(c,f,t,v.calm);
    if(fx.pat||fx.fan){
      const [x,y]=f.point('Head',-.009,1.047,.014);
      if(fx.pat)pat(c,x,y+2,fx.pat,t);
      if(fx.fan)seal(c,x,y-2+.82*sin(t*7),fx.fan,t);
    }
    if(fx.heart)heart(c,32,-50-6*fx.heart,fx.heart*1.33);
    if(fx.rub>.02){
      // Anchor the hearts to the crown in both the live and the baked pose.
      const pig=f.size>108;
      const [x,y]=pig?f.point('Head',0,.75,.13):f.point('Head',-.009,1.01,.04);
      const side=v.side;
      heart(c,x+side*33,y-11+2*sin(t*5),fx.rub*1.46);
      heart(c,x+side*45,y-3+2*sin(t*5-.8),fx.rub*.79);
    }
    if(fx.air&&f.size<108){glint(c,-35,-37,fx.air);glint(c,43,-12,.79*fx.air)}
  }
  window.PalProps={behind,front};
})();
