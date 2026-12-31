'use strict';

// Foreground props use the same grip coordinates as the 3D mesh.
(() => {
  const pi = Math.PI, rad = pi/180;
  const mix = (a,b,t) => a+(b-a)*t;
  const sat = n => Math.max(0,Math.min(n,1));
  const iris = '#402131';
  const paths = new Map(), gradients = new Map();
  const layers = [];
  let c;
  // Rasterise the small vector props separately. First-use GPU compilation
  // of clip paths and gradient strokes can otherwise stall the moving mesh.
  function beginProps(back,dir) {
    const host=c, m=c.getTransform();
    const scale=Math.min(3,Math.max(1,Math.ceil(Math.hypot(m.a,m.b))));
    const x=back?(dir<0?-250:-72):(dir<0?-265:-130), y=back?157:-65;
    const w=back?322:395,h=back?76:298;
    const index=back?0:1;
    const ctx=layers[index]??=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    if(ctx.canvas.width!==w*scale){
      ctx.canvas.width=w*scale;
      ctx.canvas.height=h*scale;
    }
    c=ctx;
    c.setTransform(scale,0,0,scale,-x*scale,-y*scale);
    c.clearRect(x,y,w,h);
    c.lineCap=c.lineJoin='round';
    return ()=>{
      c=host;
      c.drawImage(ctx.canvas,x,y,w,h);
    };
  }
  function path(d) {
    if (!paths.has(d)) paths.set(d,new Path2D(d));
    return paths.get(d);
  }
  function paint(p, color, stroke, line = 1.75) {
    if (color) { c.fillStyle = color; c.fill(p); }
    if (stroke && line > 0) { c.strokeStyle = stroke; c.lineWidth = line; c.stroke(p); }
  }
  function shape(d,...args) { paint(path(d),...args); }
  function line(d,color,width) { shape(d,null,color,width); }
  function oval(x,y,rx,ry,color,stroke,width,rotation = 0) {
    const p = new Path2D();
    p.ellipse(x,y,rx,ry,rotation,0,pi*2);
    paint(p,color,stroke,width);
  }
  function grad(top,bottom,...colors) {
    const id = top + '/' + bottom + colors.join('');
    if (gradients.has(id)) return gradients.get(id);
    const g = c.createLinearGradient(0,top,0,bottom);
    colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color));
    gradients.set(id,g);
    return g;
  }
  function at(x,y,angle = 0,sx = 1,sy = 1) {
    c.save();
    c.translate(x,y);
    if (angle) c.rotate(angle*rad);
    if (sx!==1 || sy!==1) c.scale(sx,sy);
  }
  function end() { c.restore(); }
  function star(x,y,r,color = '#fff2b8') {
    if (r < .2) return;
    at(x,y,0,r/10,r/10);
    shape('M0 -13 Q1 -2 10 0 Q1 2 0 13 Q-1 2 -10 0 Q-1 -2 0 -13Z',color);
    end();
  }

  const glass = 'M-16 1 L-13 29 Q-13 32 -9 32 H9 Q13 32 13 29 L16 1Z';
  function milkTea(p,y,mouth) {
    if(p.grip<.01) return;
    at((p.left.hand.x+p.right.hand.x)*.5,y,p.cupAngle,.89+.11*p.grip,.89+.11*p.grip);
    c.globalAlpha = p.grip;
    const pipe = new Path2D();
    pipe.moveTo(0,4);
    pipe.lineTo(mix(3,mouth.x,p.sip),mix(-15,mouth.y-y,p.sip));
    paint(pipe,null,'#724456',4.3);
    paint(pipe,null,'#ffc89c',2.15);
    shape(glass,'#fff5df',iris,2.6);
    at(0,0);
    c.clip(path(glass));
    c.translate(0,2+17*(1-p.level));
    shape('M-17 1 Q-7 4 0 2 Q7 -1 17 1 L17 35 L-17 35Z',grad(0,29,'#f5c38e','#db9965','#b46342'));
    line('M-14 3 Q1 6 15 2','#ffe8ba',1.9);
    end();
    for(const [x,b] of [[-9,24],[-4,27],[2,24],[8,27],[7,20],[-4,20]]) {
      oval(x,b,2.8,2.8,'#482331');
      oval(x-1,b-1,.78,.52,'#b46b57');
    }
    line('M-12 5 L-11 15 M-10 17 L-10 19','#fff5dd',1.8);
    shape('M-18 -2 Q-18 -4 0 -4 Q18 -4 18 -2 L18 2 Q0 5 -18 2Z','#fff4da','#643745',2);
    line('M-11 0 L11 0','#e2a767',1.4);
    for(const side of [-1,1]) {at(side*16,13);oval(0,0,5.35,5.45,'#ffe1d5','#ab7180',1.22);end();}
    end();
  }
  function accents(p) {
    if(p.fish && p.fish.reelUp>.03){
      const f=p.fish;
      const blink=sat(f.reelUp*1.3)*f.rod;
      star(-f.dir*64,13,7.7*blink);
      star(-f.dir*75,25,4.5*blink,'#fff8d7');
    }
    if(p.sip>.05) {
      star(37,117,5*p.sip*(.9+.18*Math.sin(p.t*10)));
      star(-37,107,4*p.sip,'#fff6ce');
    }
    if(p.rest>.25) {
      for(const offset of [0,.5]) {
        const phase = (p.t*.54+offset)%1;
        const s = (.65+phase*.55)*p.rest;
        at(59+phase*15,47-phase*31,phase*22-7,s,s);
        c.globalAlpha = Math.sin(pi*phase)*p.rest;
        line('M-5 -5 H5 L-5 5 H5','#644868',5.8);
        line('M-5 -5 H5 L-5 5 H5','#fff5fb',3.4);
        end();
      }
    }
  }

  // A shallow pool and a stone seat are painted under the actor. Everything
  // stays in the small cursor canvas, including a cast to either screen side.
  function ring(x,y,r,a) {
    if(a<.001)return;
    at(x,y,0,1,.22);
    c.globalAlpha*=a;
    oval(0,0,r,r,null,'#e8fbff',2.35);
    end();
  }
  const water='M42 199 C53 187 74 188 88 184 Q104 180 128 183 C171 176 226 187 227 195 Q248 199 240 207 Q235 213 209 215 C190 224 149 221 125 223 Q100 217 86 220 Q59 221 53 212 Q37 208 42 199Z';
  function shore(f) {
    if(!f || f.rock<.001)return;
    const {dir,t,rock}=f;
    at(0,207,0,dir,1);
    c.globalAlpha*=rock;
    c.translate(0,-207);
    at(39,206,0,1,.57+.43*rock);
    c.translate(-39,-206);
    shape(water,grad(179,223,'#4987abdf','#4daec4e6','#82e2e0eb','#76acdaec'),'#504e79',2);
    at(0,0);
    c.clip(path(water));
    shape('M40 195 Q86 184 116 190 Q163 184 197 192 Q172 191 163 194 Q210 188 240 202 Q216 198 191 202 Q169 198 142 203 Q88 197 56 206Z','#2663946b');
    shape('M46 209 Q64 219 97 216 L87 214 Q119 221 146 217 L137 220 Q170 216 181 217 L209 211 Q194 218 243 205 L221 228 L46 225Z','#cef7f6c4');
    const wob=Math.sin(t*3.15);
    at(3*wob,0);
    line('M86 189 Q111 185 123 188 M159 188 L182 190 M141 216 Q153 217 163 215 M201 211 L211 210 M72 206 Q89 210 108 208 M206 198 Q221 197 235 202','#d9ffffc9',1.55);
    end();
    if(t<5.94){
      const approach=sat((t-1.75)/3.32);
      at(mix(81,160,approach)+wob*4,203+Math.sin(t*2)*4,0,-1,.51);
      shape('M-16 0 Q-12 -12 3 -7 L17 -12 L14 -1 L17 10 L3 6 Q-12 12 -16 0Z','#24528388');
      end();
    }
    end();
    line('M54 193 Q71 186 88 187 Q112 180 127 184 M135 183 Q185 180 211 190 M238 201 Q243 206 227 211 Q200 214 183 219 M172 219 Q121 225 90 218','#e5fcff',1.65);
    for(const [u,v,size] of [[218,192,.82],[92,216,.68],[104,213,.4]]) {
      at(u,v+.7*wob,0,size,size);
      oval(0,3,17,6,'#27567f65');
      shape('M-16 0 Q-10 -11 11 -6 Q16 -4 16 0 L4 1 L15 4 Q9 11 -10 7 Q-18 6 -16 0Z',grad(-7,8,'#b9edb0','#54b199'),'#396b75',1.75);
      line('M-12 -2 Q-9 -5 -3 -5','#e9ffd5',1.5);
      end();
    }
    at(216,191+.7*wob,0,.9,.9);
    shape('M-1 3 Q-12 3 -11 -8 L-5 -6 Q-7 -9 0 -15 Q4 -12 5 -6 L11 -9 Q10 2 -1 3Z',grad(-12,3,'#fff9ea','#fab7d4','#e67898'),'#855c7a',1.35);
    line('M-5 -6 Q-4 -2 0 1 L5 -5','#fff1d2',1.3);
    end();
    for(const atTime of [1.75,4.8,5.19,5.81,7.86]){
      const time=t-atTime;
      if(time>0 && time<.79)ring(167,203,4+time*48,.84*(1-time/.79));
    }
    if(t>1.75&&t<5.62) {
      const u=((t-1.75)*1.36)%1;
      ring(167,203,5+u*22,.52*(1-u));
    }
    for(const [x,y,phase] of [[119,195,1.6],[185,213,.4],[67,208,.95],[202,186,2.3]]){
      star(x,y,3.4*Math.max(0,Math.sin(t*3.4+phase*4)), '#ebfffd');
    }
    end();
    at(0,208,0,1,rock);
    oval(0,1,62,6,'#36284536');
    shape('M-51 -8 Q-53 -24 -39 -30 Q-28 -36 -8 -33 L28 -32 Q42 -30 45 -17 Q55 -10 50 -1 Q39 5 12 4 L-37 4 Q-54 2 -51 -8Z',grad(-34,4,'#b2bfd3','#777da1','#565476'),'#52425e',1.86);
    shape('M-50 -11 Q-41 -31 -23 -30 L29 -28 L42 -19 Q27 -24 1 -18 Q-17 -23 -28 -15 L-35 -7Z','#c6d6e1');
    line('M-47 -15 Q-44 -22 -36 -25 L-25 -26 M34 -24 L41 -18','#eef6ea',2);
    shape('M-49 -8 L-41 -16 L-32 -13 L-25 -23 Q-15 -20 -28 -10 L-36 -5Z','#83b4a1','#597a83',1.3);
    for(const [x,y,a] of [[-51,-4,-39],[-46,-3,10],[53,-2,37]]){
      at(x,y,a);shape('M0 0 Q-7 -12 0 -20 Q6 -14 0 0Z','#7fceb0','#4b7180',1.35);end();
    }
    end();end();
  }
  function splash(x,y,time) {
    if(time<0||time>.5)return;
    at(x,y);
    c.globalAlpha*=1-sat((time-.19)/.29);
    for(let j=0;j<8;j++){
      const vx=(j%2?1:-1)*(30+12*j);
      const h=18+11*Math.sin(5*j),u=time/.47;
      const dy=4*h*u*(1-u);
      if(dy>0)oval(vx*time,-dy,1.4+1.2*(j%3===2),3.3,'#e3ffff','#71bfdc',.95,Math.sign(vx)*.54);
    }
    end();
  }
  function catchFish(x,y,angle,t) {
    at(x,y,angle);
    at(1,23,17*Math.sin(t*14));
    shape('M-3 -3 C-3 4 -15 3 -12 13 Q-4 15 1 9 Q8 16 13 13 C13 7 6 5 3 -3Z',grad(-4,15,'#d85d47','#fca04e','#ffdd9a'),'#79455c',1.65);
    line('M-7 11 L-1 6 M7 10 L3 5','#ffeaad',1.25);
    end();
    shape('M-5 3 Q-12 9 -10 16 Q-6 23 0 26 Q11 22 12 11 Q12 5 4 1 Q-1 -1 -5 3Z',grad(0,25,'#ffe2a4','#ff9b52','#ef695a'),'#743751',1.8);
    shape('M-7 6 Q-16 16 -2 23 L3 24 Q-3 19 -1 11Z','#fff0d2');
    shape('M4 12 Q10 11 15 16 Q10 22 6 18Z','#ffc069','#aa5156',1.2);
    oval(-2,7,3.2,3.6,'#45293f','#fff5ed',1.3);
    oval(-2.9,6,1.05,1.05,'white');
    line('M5 5 L8 7 M-5 15 L-3 18','#ffedac',1.65);
    end();
  }
  function fishingRod(p){
    const f=p.fish;
    if(!f || f.rod<.001)return;
    const {t,dir,rod,angle,nibble,reelUp}=f;
    const {x,y}=f.anchor;
    const lift=sat((t-5.73)/.66);
    const launch=sat((t-1.164)/.586);
    const release=sat((t-7.23)/.63);
    const tension=Math.sin(lift*pi);
    const bend=6.1+reelUp*7+17*tension+f.recoil*6+4*nibble+4*Math.sin(launch*pi);
    const sy=Math.sin(rad*angle),sx=Math.cos(rad*angle);
    const tipX=x+sx*132-sy*bend, tipY=y+sy*132+sx*bend;
    at(0,0,0,dir,1);c.globalAlpha*=rod;
    at(x,y,angle);
    const bamboo=new Path2D();
    const butt=-55;
    bamboo.moveTo(butt,0);bamboo.lineTo(0,0);bamboo.quadraticCurveTo(70,-bend*.36,132,bend);
    paint(bamboo,null,'#3e304e',4.65);paint(bamboo,null,'#f7c184',2.55);
    const wrap=new Path2D();
    wrap.moveTo(butt+1,0);wrap.lineTo(7,0);
    paint(wrap,null,'#4a3953',7.5);paint(wrap,null,'#7a5873',4.5);
    for (const s of [butt+2,butt+6,-11,-7,6]){
      at(s,0);line('M0 -2.4 L0 2.4','#ffd395',1.45);end();
    }
    for(let j=0;j<6;j++){
      const u=.076+.175*j, a=1-u;
      at(140*u*a+132*u*u,(u*u-.72*u*a)*bend,Math.atan2((3.44*u-.72)*bend,140-16*u)/rad);
      line('M0 -2 L0 2','#5b4257',4.2);line('M0 -2 L0 2','#fff3c5',1.6);
      end();
    }
    oval(14,6,6.4,6.4,'#97b2d9','#45314a',1.8);
    at(14,6,reelUp*425);
    oval(0,0,4.1,4.1,'#4e6484','#fff0be',1.2);
    line('M0 0 L7 4','#fde6a8',2.3);
    oval(7,4,2.4,2.4,'#624961');
    end();
    oval(132,bend,2.5,2.5,'#ffc672','#51334a',1.4);
    end();
    // Anchor the flight in screen space once the bobber leaves the pole.
    const landed=launch*launch*(3-2*launch), hooked=lift*lift*(3-2*lift);
    const bobX=167+Math.sin(t*4.8)*2.3;
    const bobY=199+Math.sin(t*5.5)*1.35+5.6*nibble;
    const holdX=tipX+5+8*Math.sin(t*5.4)+f.recoil*10;
    const holdY=tipY+72+3.1*Math.sin(t*6.7)+f.recoil*5;
    let bx=mix(tipX+5,bobX,landed)+66*launch*(1-launch);
    let by=mix(tipY+35,bobY,landed)-4*24*launch*(1-launch);
    bx=mix(bx,holdX,hooked);by=mix(by,holdY,hooked);
    const slack=6+Math.sin(t*2.7)*3+16*Math.sin(launch*pi)-reelUp*5-3*tension;
    const wire=new Path2D();
    wire.moveTo(tipX,tipY);wire.quadraticCurveTo((tipX+bx)*.5+slack,(tipY+by)*.5+slack,bx,by);
    paint(wire,null,'#41476996',2.12);paint(wire,null,'#edfbff',1.09);
    at(bx,by,Math.sin(7*t)*7+10*nibble);
    line('M0 -10 L0 3','#55334a',2.2);
    oval(0,-2,4.9,6.6,'#fff6d8','#653c55',1.37);
    shape('M-4.5 -2 Q0 -3 4.5 -2 C4 6 -5 5 -4.5 -2Z','#ff6661');
    oval(-1.35,-5,1.4,1.7,'white');
    end();
    if(t>5.73 && release<1){
      const fy=mix(by+4,205,release)-46*Math.sin(release*pi);
      const fx=mix(bx,167,release)+20*Math.sin(release*pi);
      at(0,0);
      const mask=new Path2D();
      mask.rect(-20,-80,284,284);c.clip(mask);
      c.globalAlpha*=sat(lift*12)*sat((1-release)*6);
      catchFish(fx,fy,14*Math.sin(t*8)-27*Math.sin(lift*pi)+release*136,t);
      end();
      const flash=sat((t-6.16)*5)*(1-sat((t-7.12)*5));
      star(fx+21,fy,7*flash,'#fff6b7');star(fx-23,fy+21,4*flash,'#ffe4a6');
    }
    for(const time of [1.75,5.81,7.86])splash(167,203,t-time);
    end();
  }
  window.drawYaya = (ctx,{ x,y,scale,pose:p },actor,now) => {
    c=ctx;
    at(x,y,0,scale*.516,scale*.516);
    c.translate(0,-100);
    c.lineCap=c.lineJoin='round';
    at((p.dance[8]+p.dance[10])*.5*p.dancing,208.3,0,1-p.jump*.27,.123);
    const shade = c.createRadialGradient(0,0,0,0,0,49);
    shade.addColorStop(0,'#341a407a'); shade.addColorStop(1,'#30002100');
    c.globalAlpha*=1-p.jump*.61;
    oval(0,0,49,49,shade);
    end();
    if(p.dancing<.99&&p.jump<.99&&!p.fish?.sit) {
      for(const sign of [-1,1]){
        const step=sign<0?p.legL:p.legR;
        at((sign*(12+7*p.rest)+step.x)*Math.cos(p.heading)+step.z*Math.sin(p.heading),209,0,.34,.077);
        c.globalAlpha*=sat(1-step.lift/7)*(1-p.jump)*(1-p.dancing);
        oval(0,0,48,48,shade);end();
      }
    }
    if(p.dancing>.01) {
      for(const i of [8,10]){
        const off=Math.max(p.dance[9],p.dance[11])-p.dance[i+1];
        at(p.dance[i],207,0,.37,.045);
        c.globalAlpha*=p.dancing*sat(1-off/7)*(1-p.jump);
        oval(0,0,48,48,shade);end();
      }
    }
    if(p.fish?.rock>=.001){
      const paintShore=beginProps(true,p.fish.dir);
      shore(p.fish);
      paintShore();
    }
    const {rootX,roof,teaY}=p;
    at(0,-p.lift);
    const drawn=window.paintYayaMesh(c,p,actor,now);
    if(drawn && (p.fish?.rod>=.001 || p.grip>=.01 || p.rest>.25 || p.sip>.05)) {
      const paintProps=beginProps(false,p.fish?.dir);
      fishingRod(p);
      if(p.fish?.rod>.01) {
        const f=p.fish;
        at(0,0,0,f.dir,1);c.globalAlpha*=f.rod;
        at(f.anchor.x,f.anchor.y,f.angle);
        for(const x of [0,-f.length])oval(x,0,4.8,4.3,'#ffe1d5','#ab7180',1.06);
        end();end();
      }
      at(0,roof);
      milkTea(p,teaY,{x:rootX+p.turn*18,y:89+p.nod*.3});
      end();accents(p);
      paintProps();
    }
    end();end();c=null;
  };
})();
