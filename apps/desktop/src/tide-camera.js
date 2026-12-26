'use strict';
window.TideCamera=(()=>{
  const lerp=(a,b,t)=>a+(b-a)*t;
  const clamp=u=>Math.max(0,Math.min(1,u));
  const smooth=u=>{const x=clamp(u);return x*x*(3-2*x)};
  const TAU=2*Math.PI;
  // Back-facing idle rig. Anchors track each sheet's crown and collar in the 80px frame.
  // Keep original headdress, skirt, weapon hand and legs. Strands and the mantle move independently.
  const fittings={
    shorekeeper:[43,45,13,25,'22386c 455f9d 769cde accaff e7f6ff'],
    aemeath:[46,46,12,21,'5f254d a34075 e96da1 ff97bf ffdee9'],
    qingxiao:[42,44,12,25,'192858 2b4785 4a78ac 76bbe2 c0ecff'],
    lily:[45,43,11,18,'462356 714180 ac76c3 d7a6ec fbe3ff'],
    denia:[42,45,12,21,'56203c 993e68 dc6a99 f79db7 ffdae2'],
    'rover-female':[43,44,12,13,'151426 202135 35374c 50506a 9390a3'],
    'rover-male':[43,46,12,11,'121020 222237 3a394d 57556a 847d92'],
    cartethyia:[42,42,13,28,'5b3636 97634d c6906d f1c697 fff2da'],
    iuno:[43,46,12,15,'121231 1b2456 33448f 5670c5 95baff'],
    mornye:[45,46,11,13,'45355d 836da1 b59cd4 d3c3ed fff2ff'],
    sigrika:[41,44,11,13,'601d2c a53b20 e35c28 f7963d ffe3a0'],
    hutao:[43,46,12,25,'221223 361e2b 522c40 763a50 b3656b'],
    si:[43,45,11,18,'2a3536 586055 95a991 d2ddba feffe9'],
    sakiko:[43,42,12,20,'333964 5d6da2 8496c5 b7c9ed e5f1ff'],
    mutsumi:[43,43,11,16,'303236 636a63 959a8c c3c5ae f4f2dc'],
    'silver-wolf':[44,46,10,12,'242340 4e4672 8a7ea9 b0a4cf e7dbff'],
    feiying:[43,46,11,15,'762442 b73a68 f06d99 f897ba ffe2ee'],
    shu:[43,45,12,20,'5b3140 934e47 cd885b eeb789 fff6d8'],
    surtr:[43,45,12,24,'320d29 630e32 9e1938 cd324a ff7b6c'],
    morpheus:[42,45,11,17,'593a33 956057 c98c7d f3c7aa fff8e1'],
    cinderella:[43,45,12,13,'1d2052 424983 7184ce 9eb6ee dde9ff'],
    elyms:[43,46,12,23,'4d3473 8860b3 bca3e0 e4d0f5 ffffff'],
    lacrimosa:[43,45,12,19,'1e1228 392038 58344d 7f5265 caa6b9'],
    aya:[42,45,12,12,'173056 446994 7fafd7 a0dbfa f0f8ff'],
    lucielle:[42,45,11,23,'643634 a8654d d39571 f5ceac fff5df'],
    anna:[43,45,11,19,'532232 904a40 cf7952 f6b687 ffe7c8']
  };
  function sheet(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
  function shoulder(ac,hero,phase,skin){
    const c=sheet(132,100),g=c.getContext('2d');
    if(!ac)return c;
    const [cx,cy,r,len,p]=fittings[hero.id]||fittings.shorekeeper;
    const [ink,dark,base,light,shine]=p.split(' ').map(x=>'#'+x);
    const wind=Math.sin(phase*TAU/8);
    g.translate(28,0);
    ac.draw(g,0,0,{x:40,y:84,height:72,facing:1,weaponSkin:skin,effects:false});
    const poly=(color,coords)=>{
      // Pixel-centre scan conversion avoids filtered seams at high magnification.
      const ys=coords.filter((_,i)=>i%2);
      g.fillStyle=color;
      for(let y=Math.ceil(Math.min(...ys));y<=Math.max(...ys);y++){
        const nodes=[];
        for(let i=0,j=coords.length-2;i<coords.length;j=i,i+=2){
          const a=coords[i+1],b=coords[j+1];
          if((a<=y&&b>y)||(a>y&&b<=y))nodes.push(lerp(coords[i],coords[j],(y-a)/(b-a)));
        }
        nodes.sort((a,b)=>a-b);
        for(let i=1;i<nodes.length;i+=2)g.fillRect(Math.round(nodes[i-1]),y,Math.max(1,Math.round(nodes[i])-Math.round(nodes[i-1])),1);
      }
    };
    const hx=cx-3,dy=cy+8,lx=cx-(len>20?32:23)+wind*3;
    const long=len>20, scarf=['swift','concert'].includes(hero.cls);
    // Ribbon, coat lining and plated back.
    poly('#151831',[hx-6,dy,hx+7,dy-2,45,63,49,70,37,72,26,70,lx-2,76,lx+9,66,29,59]);
    poly(dark,[hx-6,dy,hx+5,dy,43,63,47,69,34,70,27,68,lx+2,74,30,60]);
    poly(base,[hx-3,dy+2,36,63,lx+1,74,lx+14,64]);
    poly(light,[hx+3,dy,43,57,38,65,26,69,34,62]);
    poly('#fff0b9',[41,63,46,68,45,69,40,65,32,69,26,69]);
    if(scarf){
      poly(ink,[38,55,26,56,18,51,9,52+wind*3,17,54,28,62,36,61]);
      poly(hero.col,[37,56,27,57,18,52,11,52+wind*3,27,60,34,60]);
      poly(shine,[33,57,26,58,18,53,29,58]);
    }else if(!long){
      poly(ink,[36,55,45,55,42,67,37,69,31,65,29,57]);
      poly(dark,[35,56,43,56,41,67,37,68,32,65]);
      poly(hero.col,[35,60,40,58,36,64,32,60]);
    }
    poly('#141930',[46,59,48,56,55,61,54,65,51,65]);
    poly(hero.col,[47,59,49,58,54,62,52,63]);
    if(skin!=='none'){
      const edge=({gothic_katana:'#f4cc8c',shore_cyan:'#71fcff',inari_crimson:'#ff677b',lily_rapier:'#e4d9ff'})[skin]||hero.col;
      const start=54,dy=64;
      g.save();g.translate(start,dy);
      poly('#101b35',[-5,2,2,-4,9,-2,22,0,29,5,12,5,3,3,-3,5]);
      poly('#385279',[3,-2,23,1,28,4,6,3]);
      poly(edge,[5,1,26,3,28,4,4,3]);
      poly('#fff6d7',[6,0,21,1,25,3,7,2]);
      poly('#f9cc81',[4,-5,7,-3,4,1,6,7,2,5,1,-2]);
      poly('#152547',[0,-2,4,0,3,3,-1,2]);poly(edge,[2,-1,4,1,2,3,0,1]);
      g.restore();
    }
    g.save();g.translate(cx,cy);
    // Crown and locks at a three-quarter angle, pulled to the near shoulder.
    const wave=Math.round(wind*(long?2:1));
    const crop=['rover-male','rover-female','cinderella','sigrika','silver-wolf','aya'].includes(hero.id);
    const twin=['aemeath','denia','iuno','hutao','anna','lucielle'].includes(hero.id);
    poly(ink,[-r-3,-4,-r+3,-11,3,-11,r-2,-8,r+1,-4,r,4,r-3,8,5,10,0,14,-r,12,-r-3,6]);
    poly(dark,[-r-2,-4,-r+3,-10,4,-10,r-2,-7,r,-2,r-1,5,r-4,8,1,12,-r,10]);
    poly(base,[-r-2,-4,-r+2,-10,3,-10,r-3,-7,r-1,-2,r-3,3,5,9,0,6,-8,8,-r-1,4]);
    const lock=(x,y,w,drop,k,col,glint)=>{
      const dx=x+k+wave,bot=y+drop;
      poly(ink,[x-w,y,x+w,y,x+w-1,y+5,dx+w+1,bot-4,dx,bot,dx+1,bot-3,dx-w+1,bot-5,x-w,y+5]);
      poly(col,[x-w+1,y-1,x+w-1,y-1,x+w-2,y+5,dx+w,bot-4,dx+1,bot-1,dx-w+2,bot-5,x-w+1,y+4]);
      poly(glint,[x-w+1,y-1,x+1,y-2,x,y+4,dx-1,bot-4,x-w+1,y+4]);
    };
    if(twin){
      lock(-r,0,4,len+3,-6,dark,base);lock(-r,1,4,len-3,-3,base,light);
      lock(-6,1,5,14,-5,base,light);lock(1,0,6,15,-3,dark,base);
      lock(7,0,5,11,0,base,light);lock(r-2,0,4,len+1,3,dark,base);lock(r-1,0,3,len-2,2,base,light);
      for(const xx of [-r+1,r-1]){
        poly(ink,[xx-4,2,xx+4,1,xx+2,6,xx-2,6]);
        poly(hero.col,[xx-3,3,xx+3,2,xx+1,5,xx-3,4]);
      }
    }else if(crop){
      for(let j=0;j<6;j++){
        lock(-r+1+4*j,-1,4,10+(j%3)*2,j-5,j%2?dark:base,j%2?base:light);
      }
    }else{
      lock(-r+2,0,4,len-3,-6,dark,base);
      lock(-6,1,5,len+1,-6,base,light);
      lock(0,0,5,len-1,-5,dark,base);
      lock(6,-1,5,Math.max(11,len*.85),-3,base,light);
      lock(r-2,-3,3,13,-1,dark,base);
    }
    poly(base,[-r-1,-5,-r+3,-10,4,-10,r-2,-6,r-1,-2,9,3,5,4,2,2,-3,6,-7,4,-10,5,-r,1]);
    poly(light,[-r-1,-5,-8,-10,4,-10,r-3,-7,10,-3,7,-1,5,-5,4,0,0,2,0,-3,-6,1,-10,2,-8,-4,-r-1,-1]);
    poly(shine,[-10,-6,-6,-9,2,-10,7,-8,6,-6,3,-7,-1,-5,1,-8,-5,-5,-5,-7]);
    poly(light,[10,-6,r,-3,r-1,3,10,6,11,1]);
    poly(dark,[-11,-1,-8,1,-11,5,-12,10,-13,4]);
    poly(light,[-6,0,-3,-1,-5,4,-10,9,-8,5]);
    poly(shine,[-6,2,-5,2,-7,5,-8,5]);
    poly(base,[8,-6,10,-2,8,4,8,0,5,3]);
    poly(dark,[4,-2,5,2,0,8,2,3]);
    poly(shine,[5,-6,9,-5,9,-4,7,-4]);
    // Thread the parting into the original crown, keeping hats and ears outside the silhouette.
    if(!['hutao','anna','cinderella'].includes(hero.id)){
      poly(base,[-10,-8,-7,-13,-3,-14,-5,-10,2,-14,3,-11,7,-13,10,-6]);
      poly(light,[-10,-8,-6,-13,-6,-9,1,-13,2,-9,6,-12,8,-7,6,-9,4,-6,0,-7,-5,-6]);
      poly(shine,[-7,-7,-4,-9,1,-10,-1,-8,3,-8,-2,-6,-3,-7]);
      poly(base,[-8,-9,-6,-11,-8,-6,-13,-2,-12,-5]);
    }
    if(hero.id==='shorekeeper'){
      poly('#35477a',[-13,2,-14,-5,-9,-9,-3,-10,-8,-8,-12,-4]);
      poly(shine,[-14,-1,-14,-5,-9,-10,-3,-10,-8,-8,-12,-4]);
      poly(shine,[-11,5,-7,7,-4,4,-6,8,-11,7]);
    }
    // A tide emblem holds the back ribbon below the hairline.
    if(len>14&&!twin){
      const pin=-6+wave;
      poly(ink,[pin-8,8,pin,11,pin+8,7,pin+5,14,pin,15,pin-5,14]);
      poly(hero.col,[pin-6,9,pin,12,pin+6,9,pin+4,13,pin-1,14,pin-4,13]);
      poly('#fff2ba',[pin,9,pin+2,12,pin,16,pin-2,12]);
    }
    g.restore();return c;
  }
  function create(cv,o){
    const ctx=cv.getContext('2d',{alpha:false}),poses=new Map();
    let cinema;
    let W=0,H=0,dpr=1,pan=0;
    const back=(unit,t)=>{
      const phase=Math.floor(t*5)%8,key=unit.slot*8+phase;
      if(!poses.has(key))poses.set(key,shoulder(o.actors.get(unit.hero.id),unit.hero,phase,o.skin));
      return poses.get(key);
    };
    const resize=()=>{
      W=cv.clientWidth;H=cv.clientHeight;dpr=Math.min(devicePixelRatio||1,2);
      if(!W||!H)return;
      cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
    };
    function ring(x,y,r,t,tint,gold=false){
      ctx.save();ctx.translate(x,y);ctx.scale(1,.21);
      ctx.rotate(t*.22);ctx.strokeStyle=tint;ctx.fillStyle=tint+'21';ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.fill();ctx.stroke();
      ctx.setLineDash(gold?[r*.42,r*.105]:[r*.1,r*.05]);ctx.lineWidth=5;
      ctx.beginPath();ctx.arc(0,0,r*.935,0,TAU);ctx.stroke();
      ctx.restore();
    }
    function field(t,dolly,shake){
      ctx.save();
      const dx=W*(-.053-pan*.044-dolly*.05),dy=-H*(.078+.055*dolly);
      ctx.translate(dx+shake,dy);
      o.land(ctx,W*(1.115+.045*dolly),H*(1.09+.08*dolly),2,1,t);
      ctx.restore();
      const shade=ctx.createLinearGradient(0,0,0,H);
      shade.addColorStop(0,'#081c3540');shade.addColorStop(.5,'#175e860a');shade.addColorStop(.9,'#06122985');shade.addColorStop(1,'#05111ef0');
      ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
      // A foreshortened tide dial surrounds the encounter.
      ctx.save();ctx.translate(W*(.58-.022*pan),H*.74);ctx.scale(1,.235);
      ctx.lineWidth=1.4;ctx.strokeStyle='#84c5dd47';
      for(const u of [.414,.42,.455,.495]){
        ctx.beginPath();ctx.arc(0,0,W*u,0,TAU);ctx.stroke();
      }
      ctx.rotate(t*.018);
      for(let n=0;n<90;n++){
        ctx.rotate(TAU/90);ctx.fillStyle=n%5?'#a7eaf554':'#ffe4a678';ctx.fillRect(.46*W,0,(n%5?.009:.029)*W,3);
      }
      ctx.restore();
    }
    function spark(x,y,r,k,col,t){
      ctx.save();ctx.translate(x,y);ctx.globalCompositeOperation='lighter';
      ctx.globalAlpha=1-k;ctx.rotate(-.58);
      const light=ctx.createRadialGradient(0,0,0,0,0,r);
      light.addColorStop(0,'white');light.addColorStop(.22,col+'b8');light.addColorStop(1,col+'00');
      ctx.fillStyle=light;ctx.fillRect(-r,-r,2*r,2*r);
      for(let i=0;i<16;i++){
        ctx.rotate(2.397);const dx=Math.pow(k,.68)*r*(.5+i*.11);
        ctx.fillStyle=i%2?col:'#fff8df';ctx.fillRect(dx,0,r*(i%4===1?.31:.09),2+i%3);
      }
      ctx.scale(1,.08+k*.12);ctx.rotate(t*.012);
      ctx.fillStyle=light;ctx.fillRect(-r*2,-r,r*4,r*2);
      ctx.restore();
    }
    function render(s,focus,a,t,dt,markers,dirty){
      if(!W||!H)return;
      const still=o.reduce(),u=a?a.u:0,src=a?.from,friend=src?.ally;
      const wind=a?clamp(u/a.contact):0,after=a?clamp((u-a.contact)/(1-a.contact)):0;
      const peak=still?0:smooth(wind*1.35)*(1-smooth(after));
      const dash=still?0:smooth((wind-.34)/.66)*(1-smooth((after-.26)/.74));
      const shake=o.shake()&&!still&&after?Math.sin(after*58)*Math.max(0,.34-after)*14:0;
      const sel=Math.max(s.target,0);
      const moving=Math.abs(sel-1-pan)>.001;
      pan=moving?lerp(pan,sel-1,still?1:1-Math.exp(-dt*8)):sel-1;
      const dolly=peak*(friend?.85:.48);
      field(t,dolly,shake);
      const zoom=1+.19*dolly,cam=pan*.143+peak*(friend?.26:-.35);
      const floor=.393;
      // Perspective projection. World X is scaled with the viewport so every target stays selectable.
      function project(x,z,scale){
        const focal=zoom/z;
        return {x:W*(.5+(x-cam)*focal)+shake,y:H*(floor+.94*focal),h:H*scale*focal,z};
      }
      const enemyCoords=[[-.108,4.36,1.01],[.567,3.59,1.13],[1.47,4.19,1.035]];
      const points=new Map(s.enemies.map((e,i)=>[e,project(...enemyCoords[i])]));
      const hero=friend?src:focus;
      const incoming=a&&!friend;
      const allyView=!incoming?0:still?1:smooth(wind*2.5)*(1-smooth((after-.48)/.52));
      for(const p of s.party){
        const near=p===hero;
        const spot=near?[-.498+.1*pan,2.145,1.153]:[-2.06,2.68,1.1];
        const flank=p.slot===0?[-1.025,2.59,.99]:[-.635,2.18,.99];
        points.set(p,project(...spot.map((v,i)=>lerp(v,flank[i],allyView))));
      }
      const hits=a?.hits||[];
      if(a){
        const p=points.get(src),end=points.get(a.target),r=friend?-.107:.128;
        const q=project(lerp((p.x-shake-W*.5)/W*p.z/zoom+cam,(end.x-shake-W*.5)/W*end.z/zoom+cam+r*end.z,dash),
          lerp(p.z,end.z-.28,dash),friend?1.08:enemyCoords[src.slot][2]);
        q.y-=Math.sin(Math.PI*dash)*H*.075;
        points.set(src,q);
        if(!still&&dash>.15&&dash<.98){
          ctx.save();ctx.globalAlpha=.5*dash;ctx.strokeStyle=friend?src.hero.col:'#ffac79';
          for(let i=0;i<6;i++){
            ctx.lineWidth=i%3+1;
            ctx.beginPath();ctx.moveTo(p.x,p.y-p.h*(.2+i*.079));ctx.lineTo(q.x,q.y-q.h*(.2+i*.08));ctx.stroke();
          }
          ctx.restore();
        }
      }
      for(const v of s.enemies){
        const pt=points.get(v);
        if(v.hp&&v.slot===s.target&&(!a||friend))ring(pt.x,pt.y,pt.h*.46,t,'#ffdf94',true);
        if(!a&&(moving||dirty)){
          const m=markers[v.slot];
          m.style.left=pt.x+'px';m.style.top=(pt.y-pt.h*(v.kind===2?1.145:1.04))+'px';m.style.setProperty('--body',pt.h*1.12+'px');
        }
      }
      for(const [p,d] of [...points.entries()].sort((a,b)=>b[1].z-a[1].z)){
        const hit=hits.some(h=>h.unit===p),attacker=p===src;
        if((!p.hp&&!hit)||d.x<-d.h||p.ally&&p!==hero&&!incoming)continue;
        let {x,y,h}=d;
        ctx.save();
        if(hit){
          if(!p.hp)ctx.globalAlpha=1-smooth(after*1.6);
          if(!still)x+=Math.sin(after*Math.PI)*h*(p.ally?-.07:.06);
        }
        if(p.ally){
          ring(x,y,h*.235,t,p.shield?'#ffdd91':'#a5eeff');
          if(attacker&&u>.02||allyView>.28){
            const actor=o.actors.get(p.hero.id);
            const pose=!attacker?0:a.burst?3:a.cmd==='q'?1:2;
            const motion=actor?.motions?.[pose];
            const contact=motion?.contact||.46, dur=motion?.duration||1;
            const at=attacker?lerp(0,contact,wind)+after*(dur-contact):t;
            actor?.draw(ctx,pose,at,{x,y,height:h,facing:1,weaponSkin:o.skin,effects:!still});
          }else{
            const im=back(p,t),size=h/72;
            ctx.imageSmoothingEnabled=false;
            ctx.drawImage(im,x-68*size,y-84*size+Math.sin(2*t)*size*.55,im.width*size,im.height*size);
          }
        }else{
          o.enemy(ctx,{x,y,h,kind:p.kind,seed:p.uid,face:-1,broken:p.broken,hurt:hit?Math.max(0,1-after*2.2):0,
            wind:attacker?1-wind:p.charged?.57+.16*Math.sin(t*3):0,swing:attacker?Math.sin(Math.PI*.55*(wind+after)):0},t);
        }
        ctx.restore();
      }
      if(a&&a.burst&&!still&&u<.54){
        const actor=o.actors.get(src.hero.id);
        if(actor){
          ctx.save();ctx.globalAlpha=smooth(u*14)*(1-smooth((u-.42)/.12));
          if(!cinema||cinema.width!==cv.width||cinema.height!==cv.height)cinema=sheet(cv.width,cv.height);
          actor.scene(cinema.getContext('2d'),3,(actor.motions[3]?.duration||4)*u/.62);
          ctx.drawImage(cinema,0,0,W,H);
          ctx.restore();
        }
      }
      for(const hit of hits){
        const {x,y,h}=points.get(hit.unit);
        const col=hit.unit.ally?'#ffa891':hit.broke?'#ffdf85':src.hero.col;
        const k=still?.35:after;
        if(!still)spark(x,y-h*.49,h*.57,after,col,t);
        ctx.save();ctx.translate(x,y-h*.79-H*(.035+.065*k));ctx.globalAlpha=1-smooth((after-.72)/.28);
        ctx.textAlign='center';ctx.lineWidth=5;ctx.lineJoin='round';ctx.strokeStyle='#081022cf';ctx.fillStyle=col;
        ctx.font='italic 900 '+Math.round(H*(hit.broke?.079:.06))+'px Arial';
        const amount=String(hit.amount);ctx.strokeText(amount,0,0);ctx.fillText(amount,0,0);
        const label=hit.broke?'韧性击破':hit.blocked?'护盾抵消 '+hit.blocked:'';
        if(label){ctx.font='bold 16px "Microsoft YaHei UI"';ctx.strokeText(label,0,-H*.068);ctx.fillText(label,0,-H*.068)}
        ctx.restore();
      }
    }
    resize();
    return {render,resize,dispose(){poses.clear();cinema=null}};
  }
  return {create};
})();
