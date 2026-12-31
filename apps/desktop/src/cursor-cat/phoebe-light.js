'use strict';

// All coordinates below are in the character's 100% display space. Projected
// hand and hairpin positions come from the same frame as the skinned body.
(() => {
  const tau=Math.PI*2;
  const mix=(a,b,k)=>a+(b-a)*k;
  const sat=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{x=sat(x);return x*x*(3-2*x)};
  const env=(t,a,b,c,d)=>ease((t-a)/(b-a))*(1-ease((t-c)/(d-c)));
  const pt=(x,y)=>({x,y});
  const lerp=(a,b,u)=>pt(mix(a.x,b.x,u),mix(a.y,b.y,u));
  const curve=(a,b,c,t)=>lerp(lerp(a,b,t),lerp(b,c,t),t);
  const pivot=(anchors,key,x,y)=>{
    const a=anchors?.[key];
    return a?pt(a.x*103,a.y*103):pt(x,y);
  };
  function star(ctx,x,y,r,alpha,angle=0,gem=false,cool=false){
    if(alpha<=.01||r<.25)return;
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha*=sat(alpha);
    const amber=cool?'#8cecff':'#ffcf63',edge=cool?'#386798':'#986235';
    if(gem){
      const haze=ctx.createRadialGradient(0,0,0,0,0,r*2.1);
      haze.addColorStop(0,'rgba(255,255,224,.90)');haze.addColorStop(.35,'rgba(255,213,112,.47)');
      haze.addColorStop(1,'rgba(255,201,79,0)');
      ctx.fillStyle=haze;ctx.fillRect(-r*2.1,-r*2.1,r*4.2,r*4.2);
    }
    ctx.lineJoin='round';ctx.beginPath();
    for(let i=0;i<4;i++){
      ctx.rotate(tau/4);
      if(i===0)ctx.moveTo(0,-r);
      ctx.quadraticCurveTo(.13*r,-.14*r,r,0);
    }
    ctx.closePath();
    ctx.lineWidth=gem?1.9:1.15;ctx.strokeStyle=edge;ctx.stroke();
    ctx.lineWidth=gem?1.05:.62;ctx.strokeStyle='#fffada';ctx.stroke();
    ctx.fillStyle=amber;ctx.fill();
    if(gem){
      ctx.beginPath();
      ctx.moveTo(0,-.84*r);ctx.lineTo(.15*r,-.12*r);ctx.lineTo(.76*r,0);
      ctx.lineTo(.12*r,.085*r);ctx.lineTo(0,.80*r);ctx.lineTo(-.09*r,.12*r);
      ctx.lineTo(-.66*r,0);ctx.lineTo(-.11*r,-.08*r);ctx.closePath();
      ctx.fillStyle='#fffde6';ctx.fill();
      ctx.rotate(Math.PI/4);ctx.fillStyle='#59bae6';ctx.fillRect(-r*.14,-r*.14,r*.28,r*.28);
    }else{ctx.fillStyle='#fffef1';ctx.beginPath();ctx.arc(0,0,r*.25,0,tau);ctx.fill()}
    ctx.restore();
  }
  function heart(c,x,y,r,a,angle){
    if(a<.01)return;
    c.save();c.translate(x,y);c.rotate(angle);c.scale(r,r);c.globalAlpha*=sat(a);
    c.beginPath();c.moveTo(0,.84);c.bezierCurveTo(-.21,.61,-1.07,.14,-.92,-.42);
    c.bezierCurveTo(-.78,-.98,-.20,-.91,0,-.49);
    c.bezierCurveTo(.20,-.91,.78,-.98,.92,-.42);c.bezierCurveTo(1.07,.14,.21,.61,0,.84);
    c.lineJoin='round';c.closePath();c.strokeStyle='#923f58';c.lineWidth=.39;c.stroke();
    c.strokeStyle='#fff6e7';c.lineWidth=.21;c.stroke();c.fillStyle='#ff8d98';c.fill();
    c.fillStyle='#ffeae6';c.beginPath();c.ellipse(-.48,-.38,.18,.11,-.61,0,tau);c.fill();
    c.restore();
  }
  function ground(c,p,anchors){
    const {clip,time:t,hit:h}=p.pose;
    const sit=clip==='Sit'?env(t,0,.54,5.10,5.6):0;
    const loft=clip==='Wish'?env(t,.84,1,1.04,1.24):clip==='BubblePop'?env(t,.14,.28,.36,.53):0;
    const w=23+sit*9-loft*4;
    c.save();c.translate(0,59.4);c.scale(w,4.6);
    const shade=c.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,'rgba(36,24,64,.34)');shade.addColorStop(.55,'rgba(38,30,62,.19)');shade.addColorStop(1,'rgba(41,28,63,0)');
    c.globalAlpha*=1-loft*.42;c.fillStyle=shade;c.fillRect(-1,-1,2,2);c.restore();
    if(anchors?.feet&&sit<1&&loft<1)for(const q of anchors.feet){
      if(q.pressure<=.01)continue;
      c.save();c.translate(q.x*103,q.y*103+1.1);c.scale(9,2.6);
      c.globalAlpha*=q.pressure*(1-sit)*(1-loft);
      c.fillStyle=shade;c.fillRect(-1,-1,2,2);c.restore();
    }
    if(clip!=='Wish'||h.calm)return;
    const a=env(t,.21,.63,1.33,1.86);
    if(a<.01)return;
    c.save();c.translate(0,58);c.globalAlpha*=a;c.lineWidth=1.1;
    for(let k=0;k<2;k++){
      c.strokeStyle=k?'#ffe69d':'#68dfff';
      const r=(27+k*8)*(.78+.24*ease((t-.3)/.63));
      c.beginPath();c.ellipse(0,0,r,r*.178,0,t*2.9+k*Math.PI,t*2.9+k*Math.PI+4.6);c.stroke();
      for(let j=0;j<3;j++){
        const angle=t*2.9+tau*j/3+k;
        star(c,Math.cos(angle)*r,Math.sin(angle)*r*.178,1.5+k*.8,.94,t,false,!k);
      }
    }
    c.restore();
  }
  // The star, its trail and the light on the dress share one trajectory.
  function pathAt(u,hand,clip){
    if(u<.79)return hand;
    if(u<1.17)return curve(lerp(hand,pt(-1,15),ease((u-.79)/.10)),pt(44,17),pt(54,-6),sat((u-.79)/.38));
    if(u<1.72)return curve(pt(54,-6),pt(69,-39),pt(42,-52),sat((u-1.17)/.55));
    return curve(pt(42,-52),pt(19,-58),clip,ease((u-1.72)/.48));
  }
  function emission(clip,t,h,anchors){
    if(!h||h.calm||h.paper)return;
    if(clip==='Wish'){
      const hand=lerp(pivot(anchors,'left',-4,18),pivot(anchors,'right',4,18),.5);
      const pin=pivot(anchors,'clip',19,-24);
      return {...pathAt(t,hand,pin),power:env(t,.18,.53,2.1,2.59)*(.52+.42*env(t,.67,.87,1.18,1.88))};
    }
    if(clip==='Bubble'&&h.game?.ball)return {...h.game.ball,cool:true,power:.46*env(t,.76,1.43,3.20,4.58)};
    if(clip==='BubblePop'&&h.game?.burst)return {...h.game.burst,cool:true,power:.7*env(t,0,.044,.109,.36)};
  }
  function wish(c,t,hand,clip,calm){
    const a=env(t,.18,.49,2.12,2.59);
    if(a<.01)return;
    const path=u=>pathAt(u,hand,clip);
    const focus=calm?(t<.83?hand:clip):path(t);
    const r=(5.3+2.1*env(t,.39,.65,1.85,2.25)+4.3*env(t,.78,1.03,1.84,2.21)+.61*Math.sin(t*9.6))*(.58+.42*a);
    if(!calm){
      const tail=env(t,.78,.98,2.13,2.40);
      if(tail>.01){
        c.save();c.lineCap='round';
        for(let k=0;k<2;k++){
          c.beginPath();
          for(let i=0;i<=22;i++){
            const u=i/22,pt=path(t-(1-u)*.255);
            const x=pt.x+k*3*Math.sin(u*4),y=pt.y+k*3.5*(1-u);
            if(i===0)c.moveTo(x,y);else c.lineTo(x,y);
          }
          c.globalAlpha=a*tail*(k?.85:.57);c.lineWidth=k?.95:2.05;
          c.strokeStyle=k?'#8cecff':'#ffdb76';c.stroke();
        }
        c.restore();
        for(let j=1;j<=6;j++){
          const q=path(t-.044*j),u=j/6;
          star(c,q.x+Math.sin(j*8.1)*u*10,q.y+Math.cos(j*2.8)*u*9,3.4-u*2,a*tail*(1-u*.72),j+t*1.8,false,j%2===0);
        }
      }
      const burst=env(t,.67,.92,1.04,1.63);
      if(burst>.01)for(let j=0;j<8;j++){
        const angle=tau*j/8+.35,dist=12+38*ease((t-.68)/.94);
        const x=Math.cos(angle)*dist,y=14+Math.sin(angle)*dist*.72+(t-.91)*6;
        if(Math.abs(x)>21||y>11)star(c,x,y,2.5+(j%2),burst*.96,angle+t,false,j%3===0);
      }
      if(t>.93&&t<2.09){
        c.save();c.translate(focus.x,focus.y);c.rotate(t*2.1);
        c.globalAlpha*=env(t,.93,1.16,1.78,2.09)*.96;
        c.strokeStyle='#ffe3a6';c.lineWidth=.93;
        for(let i=0;i<4;i++){c.beginPath();c.arc(0,0,r*1.18,i*1.57+.18,i*1.57+1.03);c.stroke()}
        c.restore();
      }
    }
    star(c,focus.x,focus.y,calm?5:r,a,calm?0:.37*Math.sin(5*t)+.91*ease((t-.87)/.93),true);
    if(!calm&&t>2.08)for(let k=0;k<4;k++){
      const u=sat((t-2.08)/.53),angle=tau*k/4+.57;
      star(c,clip.x+Math.cos(angle)*(5+u*12),clip.y+Math.sin(angle)*(5+u*12),2.6,Math.sin(Math.PI*u),angle,false,k%2===0);
    }
  }
  function front(c,p,anchors){
    const {clip,time:t,hit:h}=p.pose;
    if(h.paper)return;
    const pin=pivot(anchors,'clip',19,-24);
    if(clip==='Wish'){
      const grip=lerp(pivot(anchors,'left',-4,18),pivot(anchors,'right',4,18),.5);
      wish(c,t,grip,pin,h.calm);return;
    }
    if(h.quiet||h.calm)return;
    if(h.pat>.025){
      const u=h.patAge/1000,a=h.pat;
      for(let k=0;k<2;k++){
        const v=(u+k*.5)%1,side=k?1:-1;
        heart(c,side*(42+v*6)+3*Math.sin(5*v+k),-28-23*v,4.6+1.4*Math.sin(v*3.14),a*env(v,0,.16,.67,1),side*.23);
      }
      star(c,pin.x,pin.y,3+1.7*Math.sin(7*u),a,u*.83);
      return;
    }
    if(h.fly){
      const {u,side,x,y}=h.fly;
      const origin=pt(x-side*8,y-6);
      // Travel outside the face from the slack thread to the hat.
      const peak=pt(side*58,-56),crest=pt(side*24,-60);
      const arc=t=>t<.55?curve(origin,peak,crest,t/.55):curve(crest,pt(25,-58),pin,(t-.55)/.45);
      const a=env(u,0,.12,.78,1);
      for(let j=3;j>=0;j--){
        const q=arc(sat(u-.046*j));
        star(c,q.x,q.y,5.2-j,a*(1-.21*j),u*1.2,j===0,j%2===1);
      }
    }
    if(clip!=='Idle'&&!h.exiting||h.amount<.012||!(h.touchAge>=0))return;
    const age=h.touchAge,side=h.side;
    const left=pivot(anchors,'left',-34,h.paired?16:4),right=pivot(anchors,'right',34,h.paired?16:4);
    const hand=h.paired?lerp(left,right,.5):side<0?left:right;
    if(h.paired){
      const a=env(age,48,141,306,465);
      const lift=ease((age-208)/249);
      star(c,hand.x+8*lift,hand.y-4-6*lift,5.6+1.8*Math.sin(age*.013),a,.38*Math.sin(age*.014),true);
      for(const s of [-1,1])star(c,hand.x+s*(9+lift*9),hand.y-5-lift*14,2.6,a*.94,s*age*.004,false,s<0);
    }else if(h.wink){
      const a=env(age,64,140,207,334);
      star(c,hand.x+side*6,hand.y-7-5*ease((age-131)/205),4.25,a,.24,false,true);
    }
    if(!h.drag||age<130)return;
    const a=ease((age-130)/120)*h.amount*(h.held?1:1-ease(h.letGo/192));
    if(a<.025)return;
    const to=pt(clampLength((h.x-p.x)/p.scale),clampLength((h.y-p.y)/p.scale));
    const mid=lerp(hand,to,.45);mid.y-=13+2*Math.cos(h.clock*6);
    c.save();c.globalAlpha*=a*.83;c.lineWidth=1.3;c.strokeStyle='#fada88';
    c.beginPath();c.moveTo(hand.x,hand.y);c.quadraticCurveTo(mid.x,mid.y,to.x,to.y);c.stroke();c.restore();
    const bead=curve(hand,mid,to,.5+.16*Math.sin(h.clock*5));
    star(c,bead.x,bead.y,4.2,a,h.clock*.68,true,true);
  }
  const clampLength=v=>Math.min(102,Math.max(-102,v));
  window.PhoebeLight={ground,front,emission};
})();
