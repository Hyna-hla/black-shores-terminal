'use strict';

// Times in this file are clip seconds. Public input uses the scene's
// monotonic millisecond clock and coordinates relative to the planted actor.
(() => {
  const clips = [['Bubble',54,5.4],['BubblePop',16,1.6],['Peek',48,4.8],['PeekFound',18,1.8]];
  const sat=x=>Math.max(0,Math.min(1,x)), mix=(a,b,u)=>a+(b-a)*u;
  const ease=(a,b,x)=>{const k=sat((x-a)/(b-a));return k*k*(3-2*k)};
  const env=(t,a,b,c,d)=>ease(a,b,t)*(1-ease(c,d,t));
  const pt=(x,y)=>({x,y}), between=(a,b,k)=>pt(mix(a.x,b.x,k),mix(a.y,b.y,k));
  const tau=2*Math.PI;
  // Only the free bubble is interactive. It follows the very same curve
  // for drawing and hit testing even if a renderer skips intermediate frames.
  function floating(t){
    const u=sat((t-1.56)/3.40),q=tau*u;
    return {x:28+51*u+4.7*Math.sin(q*1.45),y:-3-67*u+3.2*Math.sin(q*1.9),
      r:14.4+1.1*Math.sin(q*1.8),alpha:1-ease(4.48,4.98,t)};
  }
  function create(action,now){
    if(action!=='peek'&&action!=='bubble')return null;
    const peek=action==='peek',start=now;
    let cancelled=false,won=null,hover=null,manual=null;
    const seconds=at=>Math.max(0,(at-start)*.001);
    function peekSide(t){
      const idle=ease(1.22,1.72,t)-2*ease(2.50,3.28,t)+2*ease(4.12,4.94,t);
      const side=manual?mix(manual.from,manual.to,ease(manual.at,manual.until,t)):idle;
      return side*(1-ease(5.52,6,t));
    }
    function state(at){
      const age=seconds(at);
      if(cancelled)return null;
      let clip,time,phase,joy=0,gaze=pt(0,0),side=0,target=null,ball=null;
      if(won){
        time=Math.max(0,(at-won.at)*.001);
        if(time>=(peek?1.8:1.6))return null;
        clip=peek?'PeekFound':'BubblePop';phase='won';
        side=won.side*(1-ease(0,.17,time));
        joy=peek?env(time,.10,.29,1.31,1.67):env(time,.32,.51,1.19,1.54);
        gaze=between(won.gaze,pt(0,0),ease(0,.45,time));
      }else if(peek){
        if(age>=7.2)return null;
        clip='Peek';side=peekSide(age);
        // 1.2, 2.4 and 3.6 hold the same concealed pose. The glTF and
        // fallback atlas both contain a single reversible left/right pair.
        time=age<1.2?age:age<6?2.4+.6*side:3.6+(age-6);
        phase=age<1.22?'intro':age<5.52?'play':'miss';
        const openness=ease(0,1,Math.abs(side)),sign=Math.sign(side);
        gaze=pt(.76*side,age<.84||age>6.14?-.52:.07);
        if(phase==='play'&&openness>.68)
          target={x:sign*(11+19*openness),y:-5+5*openness,r:10.5};
      }else{
        if(age>=5.4)return null;
        clip='Bubble';time=age;ball=floating(age);
        phase=age<1.60?'intro':age<4.36?'play':'miss';
        const focus=env(age,.34,.84,4.77,5.34);
        gaze=pt(.85*focus-.51*env(age,.05,.24,.43,.69),focus*sat(-ball.y/58)-.56*env(age,.04,.28,.44,.74));
        if(phase==='play')target={x:ball.x,y:ball.y,r:ball.r+1.9};
      }
      return {action,age,clip,time,phase,joy,gaze,side,ball,target,burst:won?.target,
        progress:0};
    }
    const near=(a,b)=>b&&Math.hypot(a.x-b.x,a.y-b.y)<=b.r;
    function win(frame,at){
      won={at,side:frame.side,target:frame.target,gaze:frame.gaze};
      hover=null;
    }
    function sample(at){
      const frame=state(at);
      if(!frame||!hover)return frame;
      if(!near(hover,frame.target)){hover=null;return frame}
      frame.progress=sat((at-hover.at)/(peek?108:55));
      if(frame.progress===1){win(frame,at);return state(at)}
      return frame;
    }
    function pointer(x,y,at,pressed=false){
      const frame=state(at);
      if(!frame||won||!Number.isFinite(x)||!Number.isFinite(y))return false;
      if(near({x,y},frame.target)){
        if(pressed){win(frame,at);return true}
        hover={x,y,at:hover?.at??at};
        // Give the player time to catch the visible eye, even if an
        // automatic turn was about to begin on this frame.
        if(peek)manual={from:frame.side,to:Math.sign(frame.side),at:frame.age,until:frame.age+.13};
        return sample(at)?.phase==='won';
      }
      hover=null;
      if(peek&&frame.age>=1.1&&frame.age<5.52&&Math.abs(x)>7&&Math.abs(x)<112&&Math.abs(y)<79){
        const to=Math.sign(x);
        if(to!==manual?.to)manual={from:frame.side,to,at:frame.age,until:frame.age+.19+.19*Math.abs(to-frame.side)};
      }
      return false;
    }
    return {sample,pointer,cancel(){cancelled=true;hover=null}};
  }

  function anchor(a,key,x,y){
    const p=a?.[key];
    return p&&Number.isFinite(p.x+p.y)?pt(p.x*103,p.y*103):pt(x,y);
  }
  function path(c,points,fill,edge,width=1){
    c.beginPath();c.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
    if(fill){c.closePath();c.fillStyle=fill;c.fill()}
    if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
  }
  function disk(c,x,y,r,fill,edge,width=1){
    c.beginPath();c.arc(x,y,r,0,tau);
    if(fill){c.fillStyle=fill;c.fill()}
    if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
  }
  function glint(c,x,y,r,angle=0){
    c.save();c.translate(x,y);c.rotate(angle);
    const points=[[0,-r],[.22*r,-.22*r],[.84*r,0],[.22*r,.22*r],[0,r],[-.22*r,.22*r],[-.84*r,0],[-.22*r,-.22*r]];
    path(c,points,'#ffed98','#a16941',1.25);
    path(c,points,'#fffbea','#ffda77',.65);c.restore();
  }
  function shine(c,x,y,r,t){
    c.save();c.translate(x,y);
    const skin=c.createRadialGradient(0,0,0,0,0,r);
    skin.addColorStop(0,'rgba(208,250,255,.12)');skin.addColorStop(.64,'rgba(129,214,247,.18)');
    skin.addColorStop(.88,'rgba(188,232,255,.49)');skin.addColorStop(1,'rgba(255,225,247,.85)');
    const film=c.createLinearGradient(-r*.5,-r,r*.5,r);
    ['#fffde3','#7df4ff','#a297f5','#ffbee3','#fff8bc'].forEach((col,i)=>film.addColorStop(i*.25,col));
    const w=Math.min(1.8,.145*r);
    disk(c,0,0,r,skin,'rgba(59,93,141,.78)',w+.9);
    disk(c,0,0,r,null,film,w);
    c.rotate(.16*Math.sin(t*4.2));
    c.beginPath();c.arc(0,0,.74*r,3.59,4.41);c.lineWidth=Math.max(.8,.159*r);c.strokeStyle='rgba(255,255,255,.97)';c.stroke();
    disk(c,.06*r,-.76*r,.075*r,'white');
    c.beginPath();c.arc(0,0,.78*r,.28,1.71);c.strokeStyle='#fff6dc';c.lineWidth=.080*r;c.stroke();
    c.beginPath();c.arc(0,0,.64*r,.59,1.35);c.strokeStyle='#ffdeed';c.lineWidth=.059*r;c.stroke();
    c.restore();
  }
  function wand(c,hand,ring,a){
    c.save();c.globalAlpha*=a;
    const dx=ring.x-hand.x,dy=ring.y-hand.y,len=Math.hypot(dx,dy)||1;
    const tip=[ring.x-3.75*dx/len,ring.y-3.75*dy/len];
    const grip=[hand.x-2.2*dx/len,hand.y-2.2*dy/len];
    path(c,[grip,tip],null,'#704342',2.9);
    path(c,[grip,tip],null,'#ffe5a0',1.5);
    path(c,[grip,[hand.x+dx*.24,hand.y+dy*.24]],null,'#184466',2.35);
    disk(c,ring.x,ring.y,4.2,'rgba(134,235,248,.27)','#76514a',2.45);
    disk(c,ring.x,ring.y,4.2,null,'#ffe097',1.36);
    disk(c,ring.x-2.68,ring.y-2.92,.99,'#fffbe5');
    disk(c,grip[0],grip[1],1.58,'#75e8ea','#976745',.85);c.restore();
  }
  function flask(c,hand,a){
    c.save();c.translate(hand.x,hand.y);c.scale(a,a);c.globalAlpha*=a;
    const glass=c.createLinearGradient(-6,0,6,0);
    ['#327eae','#c9fbff','#5ad4dd','#4071a5'].forEach((col,i)=>glass.addColorStop(i/3,col));
    c.beginPath();c.moveTo(-2.8,-7);c.lineTo(-2.8,-5.5);c.bezierCurveTo(-7,-3.6,-7,4.6,-3,5.1);
    c.lineTo(3,5.1);c.bezierCurveTo(7,4.6,7,-3.6,2.8,-5.5);c.lineTo(2.8,-7);c.closePath();
    c.fillStyle=glass;c.fill();c.strokeStyle='#3f526f';c.lineWidth=1.1;c.stroke();
    path(c,[[-3.75,-6.7],[3.75,-6.7]],null,'#825446',3);
    path(c,[[-3.5,-6.8],[3.5,-6.8]],null,'#ffe4a0',1.6);
    disk(c,-3.35,-2.35,.94,'#fff');glint(c,.45,.44,2.97);c.restore();
  }
  function spray(c,f,calm){
    const t=f.time,b=f.burst;
    if(!b||t>.80)return;
    const v=sat(t/.72),n=calm?6:13;
    c.save();c.translate(b.x,b.y);
    if(t<.18){
      c.save();c.globalAlpha*=1-ease(.025,.18,t);
      disk(c,0,0,b.r*(.83+.46*ease(0,.18,t)),null,'#d2ffff',1.67);
      c.restore();
    }
    for(let i=0;i<n;i++){
      const q=i*tau/n+.29,dist=b.r*.70+(calm?8:13+i%4*3)*(1-(1-v)**3);
      const x=dist*Math.cos(q),y=dist*Math.sin(q)+12*v*v;
      c.save();c.globalAlpha*=1-ease(.21+.09*(i%4),.96,v);
      if(i%3===0)glint(c,x,y,3.7*(1-v*.57),2*v+q);
      else disk(c,x,y,(1.3+.46*(i%4))*(1-.55*v),i%2?'#abfaff':'#ffdcf4','#fffdf5',.83);
      c.restore();
    }
    c.restore();
  }
  function drawBubble(c,f,a,calm){
    const t=f.time,pop=f.phase==='won',left=anchor(a,'left',-15,20),right=anchor(a,'right',22,15);
    const show=pop?1-ease(.015,.23,t):env(t,.03,.29,4.66,5.18);
    if(show>.01){
      const mouth=anchor(a,'mouth',6,0),lip=pt(mouth.x+5.78,mouth.y-.36);
      const dip=pop?0:env(t,.02,.29,.37,.73),blow=pop?0:env(t,.34,.77,1.56,2.05);
      const angle=pop?.64:.64+.27*env(t,3.61,4.21,4.58,5.2)*Math.sin((t-4.04)*12);
      const ring=between(between(pt(right.x+12*Math.sin(angle),right.y-12*Math.cos(angle)),pt(left.x,left.y-6.7),dip),lip,blow);
      wand(c,right,ring,show);flask(c,left,show);
      if(!pop&&t>.90&&t<1.56){
        const grow=ease(.90,1.56,t),r=1.6+12.80*grow;
        const center=between(pt(ring.x+r*.57,ring.y),pt(28,-3),grow);
        c.save();c.globalAlpha*=ease(.9,1.01,t);
        shine(c,center.x,center.y,r,t);c.restore();
      }
    }
    if(pop){spray(c,f,calm);return}
    const b=f.ball;
    if(t<1.56||!b||b.alpha<.01)return;
    c.save();c.globalAlpha*=b.alpha;
    shine(c,b.x,b.y,b.r,t);
    if(!calm)glint(c,b.x+b.r*.75,b.y-b.r*.70,2.75+.6*Math.sin(6*t),.24);
    c.restore();
  }

  // Each cover pivots around the shared spine. Its headband, paper block
  // and foil tooling are in cover space so they turn with the binding.
  function cover(c,sign,width,height,open){
    if(width<.25)return;
    c.save();c.scale(sign*width/21,height/32);c.transform(1,-.096*open,0,1,0,0);
    path(c,[[0,-14],[3,-17],[19,-17],[21,-15],[21,14],[19,15],[0,15]],'#fff0ce','#53394c',1.38);
    path(c,[[0,-14],[3,-15.7],[18,-15.7]],null,'#c1955d',.52);
    const cloth=c.createLinearGradient(0,0,21,2);
    cloth.addColorStop(0,'#153152');cloth.addColorStop(.16,'#24616c');
    cloth.addColorStop(.55,'#267779');cloth.addColorStop(1,'#114663');
    path(c,[[0,-14],[20,-14],[21,-13],[21,15],[20,16],[0,16]],cloth,'#17304a',1.27);
    path(c,[[2,-12],[19,-12],[19,14],[2,14],[2,-12]],null,'#ffc985',.76);
    for(const flip of [-1,1]){
      c.save();c.translate(0,1);c.scale(1,flip);
      path(c,[[20,15],[15,15],[20,10]],'#e4aa5b','#ffe7b1',.47);
      path(c,[[4,8],[4,11],[7.3,11]],null,'#e6bd7e',.74);
      disk(c,10.7,10.6,.82,'#ffdc8f');c.restore();
    }
    c.save();c.translate(10.65,1);
    disk(c,0,0,6.15,'#163c59','#e8b673',.76);
    disk(c,0,0,4.72,null,'#82ccc1',.5);
    c.rotate(.7854);path(c,[[0,-4.8],[4.8,0],[0,4.8],[-4.8,0]],'#539b98','#f3dea2',.55);
    c.rotate(-.7854);glint(c,0,0,6.9);disk(c,0,0,1.43,'#48acb2','#fff3c2',.57);
    c.restore();c.restore();
  }
  function paperBird(c,x,y,size,side,flap){
    c.save();c.translate(x,y);c.scale(side*size,size);c.rotate(-.18);
    path(c,[[-1.08,.25],[-.42,.05],[.68,-.08],[1,-.46],[1.44,-.21],[.95,-.17],[.32,.51]],'#fff7de','#935f45',.13);
    path(c,[[-.30,.28],[-.83,-.32-flap],[.60,.08]],'#ffdb93','#ad7447',.11);
    path(c,[[-.30,.28],[-.51,-.08-flap*.68],[.18,.19]],'#fff5cc');
    c.restore();
  }
  function drawBook(c,f,a,calm){
    const t=f.time,won=f.phase==='won',l=anchor(a,'left',-22,3),r=anchor(a,'right',22,3);
    const show=won?1-ease(1.25,1.70,t):env(t,.07,.34,4.28,4.68);
    const up=won?1-ease(.01,.285,t):env(t,.46,1.04,3.65,4.12);
    const open=won?1-ease(.022,.266,t):env(t,.21,.49,4.1,4.43);
    const grip=won?ease(.095,.31,t):0;
    const center=between(between(l,r,.5),pt(l.x+6.15,l.y-.88),grip);
    const half=mix(10.1,Math.max(16.7,Math.min(22,Math.abs(r.x-l.x)*.481)),open);
    const height=24+8.9*up;
    const angle=(r.y-l.y)/Math.max(30,r.x-l.x)*(1-grip)-.12*grip+.045*f.side;
    if(show>.005){
      c.save();c.translate(center.x-1.55*f.side,center.y+.45-4.25*up);
      c.rotate(angle);c.scale(show,show);c.globalAlpha*=show;
      const w1=half*(2-open),w2=half*open;
      c.translate((w1-w2)*.5,0);
      const ribbon=1.7*Math.sin(5*f.age)*(calm?.28:1)+2.9*f.side;
      path(c,[[-5,height*.42],[-1.6,height*.41],[-1.3+ribbon,height*.5+7],[-3.2+ribbon,height*.5+5.5],[-5+ribbon,height*.5+7]],'#d84754','#6a394a',.82);
      cover(c,-1,w1,height,open);cover(c,1,w2,height,open);
      path(c,[[0,-height*.445],[0,height*.491]],null,'#172b48',2.32);
      path(c,[[-.35,-height*.441],[-.35,height*.483]],null,'#d29b57',.72);
      for(const y of [-.36,-.29,.33,.40])
        path(c,[[-1.38,y*height],[1.06,y*height]],null,'#ffdb9a',.86);
      c.restore();
    }
    if(f.target){
      const dir=Math.sign(f.side),p=anchor(a,dir>0?'eyeRight':'eyeLeft',f.target.x,f.target.y);
      glint(c,p.x+dir*10.4,p.y-4.9,calm?2.5:3.14+.51*Math.sin(7*f.age),.15*dir);
      if(!calm)disk(c,p.x+dir*12.2,p.y+1.4,1.01,'#ffdd83','#8c6543',.5);
    }
    if(won&&t>.18&&t<1.46){
      const n=calm?1:3;
      for(let i=0;i<n;i++){
        const u=sat((t-.18-.13*i)/(.97-.055*i)),dir=i===1?-1:1;
        if(u===0||u===1)continue;
        const x=dir*(16+(45-i*8)*(1-(1-u)**2));
        const y=14-53*u-15*Math.sin(Math.PI*u)+i*4;
        c.save();c.globalAlpha*=env(u,0,.14,.57,1);
        paperBird(c,x,y,5.4-i*.68,dir,.65+.52*Math.sin(17*u+i));
        glint(c,x-dir*11,y+6,2.2,.4);c.restore();
      }
    }
  }

  function draw(ctx,frame,anchors,calm=false){
    if(!frame)return;
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    if(frame.action==='bubble')drawBubble(ctx,frame,anchors,calm);
    if(frame.action==='peek')drawBook(ctx,frame,anchors,calm);
    if(frame.target&&frame.progress>0){
      const {x,y,r}=frame.target;
      ctx.beginPath();ctx.arc(x,y,r+1.2,-tau/4,tau*(frame.progress-.25));
      ctx.strokeStyle='#825239';ctx.lineWidth=2.55;ctx.stroke();
      ctx.strokeStyle='#fff3aa';ctx.lineWidth=1.4;ctx.stroke();
    }
    ctx.restore();
  }
  window.PhoebeGames=Object.freeze({create,clips,draw});
})();
