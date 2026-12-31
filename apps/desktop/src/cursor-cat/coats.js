'use strict';

// CatRig clips this pass to its solved silhouette. Keep its own markings,
// eyes and rim above the light, including during a roll or a reach.
(() => {
  const sat=t=>Math.max(0,Math.min(1,t));
  const ease=t=>{t=sat(t);return t*t*(3-2*t)};
  const colors={
    black:{top:'#302e40',mid:'#15151f',low:'#090a11',soft:'#484659',paw:'#303042',shade:'#040309',ear:'#9c7382'},
    orange:{top:'#ffb555',mid:'#f29339',low:'#d36624',soft:'#ffdf98',paw:'#ffcf80',shade:'#a74117',ear:'#db644a'}
  };
  CatRig.ANIMALS.cat.paint=(c,rig,pose,tools,{coat})=>{
    const dark=coat===CatRig.COATS.black,tone=dark?colors.black:colors.orange;
    const {project,SKULL,depthAt,DIM}=tools;
    const head=project(rig.head),chest=project(rig.chest),hip=project(rig.pelvis);
    const base=c.createLinearGradient(chest.x-8,Math.min(chest.y,hip.y)-17,chest.x+10,Math.max(chest.y,hip.y)+20);
    base.addColorStop(0,tone.top);base.addColorStop(.45,tone.mid);base.addColorStop(1,tone.low);
    c.fillStyle=base;c.fillRect(-122,-145,244,235);
    const glow=(x,y,r,color,alpha)=>{
      const light=c.createRadialGradient(x,y,0,x,y,r);
      light.addColorStop(0,color);light.addColorStop(1,color+'00');
      c.save();c.fillStyle=light;c.globalAlpha*=alpha;
      c.fillRect(x-r,y-r,r*2,r*2);c.restore();
    };
    glow(hip.x-5,hip.y-9,19,tone.soft,.39);
    glow(chest.x-3,chest.y+2,18,tone.soft,.49);
    for(const leg of [rig.legBL,rig.legBR,rig.legFL,rig.legFR]){
      const foot=project(leg.foot);
      if(foot.depth<depthAt(foot.x,foot.y,0)-8)continue;
      glow(foot.x-1,foot.y-1.8,10,tone.paw,.47);
    }
    // Define each visible foreleg with the lit side of a tapered stroke.
    // Fade it out when the cat rolls, presents its back or hides a paw.
    const facing=ease((chest.depth-hip.depth+2)/13)*ease((hip.y-head.y-2)/17);
    if(facing>.005)for(const leg of [rig.legFR,rig.legFL]){
      const a=project(leg.hip),b=project(leg.knee),p=project(tools.lerpV(leg.paw,leg.toe,.51));
      if(p.depth<depthAt(p.x,p.y,0)-8)continue;
      c.save();c.globalAlpha*=facing;c.lineCap='round';
      const limb=c.createLinearGradient(a.x,a.y,p.x,p.y+3);
      limb.addColorStop(0,tone.mid+'00');limb.addColorStop(.45,tone.mid);
      limb.addColorStop(.88,dark?'#2c2c39':'#f9a34e');limb.addColorStop(1,tone.paw);
      const edge=c.createLinearGradient(a.x,a.y,p.x,p.y+3);
      edge.addColorStop(0,tone.shade+'00');edge.addColorStop(.44,tone.shade+(dark?'bb':'66'));
      edge.addColorStop(1,tone.shade+'95');
      c.strokeStyle=edge;c.lineWidth=11.1;
      c.beginPath();c.moveTo(a.x,a.y+3);c.quadraticCurveTo(b.x+.7,b.y,p.x+.6,p.y+.5);c.stroke();
      c.strokeStyle=limb;c.lineWidth=10.3;
      c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo(b.x,b.y,p.x,p.y);c.stroke();
      c.strokeStyle=tone.shade+'96';c.lineWidth=.76;
      for(const k of [-2,.7]){
        c.beginPath();c.moveTo(p.x+k,p.y+4.4);c.quadraticCurveTo(p.x+k-.48,p.y+3,p.x+k,p.y+2.5);c.stroke();
      }
      c.restore();
    }
    // A low head passes behind the hips when the cat rolls over. Never
    // stamp its light on the back, or shade a raised paw as a cheek.
    if(depthAt(head.x,head.y,1<<SKULL)>head.depth+15)return;
    glow(head.x+2,head.y+14,22,tone.shade,.69);
    const light=c.createLinearGradient(head.x-4,head.y-18,head.x+3,head.y+18);
    light.addColorStop(0,tone.top+'00');light.addColorStop(.19,tone.top+'aa');
    light.addColorStop(.57,tone.mid);light.addColorStop(1,tone.low);
    c.beginPath();tools.lump(c,rig,0,0,0,...DIM.skull);
    c.fillStyle=light;c.fill();
    for(const ear of [rig.earL,rig.earR]){
      const p=project(ear.tip),b=project(ear.base);
      if(p.depth<depthAt(p.x,p.y,0)-5)continue;
      glow(p.x-1,p.y+2,11,tone.soft,.48);
      const width=ease((rig.headAxes.z.z-.14)/.54)*ease((b.y-p.y-8)/8);
      if(width<.02)continue;
      const x=p.x+(b.x-p.x)*.31,y=p.y+(b.y-p.y)*.31;
      c.save();c.translate(x,y);c.rotate(Math.atan2(p.x-b.x,b.y-p.y));
      c.scale(width,Math.hypot(p.x-b.x,p.y-b.y)/20);
      const earLight=c.createLinearGradient(0,0,0,10);
      earLight.addColorStop(0,tone.ear+'dc');earLight.addColorStop(1,tone.ear+'00');
      c.beginPath();c.moveTo(-4,11);c.quadraticCurveTo(0,-11,4,11);
      c.fillStyle=earLight;c.fill();c.restore();
    }
  };

  // The ears pick up a sound before the eyes and chin turn towards it.
  // Use only the spare movement in idle clips, leaving the paws to CatRig.
  window.catListen=(p,coat,state,clock,weight)=>{
    if(weight<.001||!colors[coat])return;
    const orange=coat==='orange',asleep=state==='sleep';
    const cycle=orange?6.85:8.32,beat=clock+(orange?1.34:.71);
    const t=beat%cycle,side=(Math.floor(beat/cycle)%2?1:-1)*(orange?-1:1);
    const pulse=(at,up,stay,down)=>ease((t-at)/up)*(1-ease((t-at-up-stay)/down));
    const flick=pulse(.32,.098,.026,.195)+.57*pulse(.61,.075,.012,.144);
    const ear=side>0?p.earL:p.earR;
    ear.pitch-=flick*weight*(asleep?.19:.34);
    ear.splay+=flick*weight*.23;
    if(asleep||state==='knead')return;
    const listen=pulse(.47,.31,.46,.59)*weight;
    p.eyes.lookX+=.59*side*weight*pulse(.405,.11,.7,.34);
    p.head.yaw+=side*(orange?.16:.22)*listen;
    p.head.roll-=side*(orange?.14:.085)*listen;
    p.head.pitch-=.074*listen;
    p.head.y+=1.3*listen;
    p.chest.y+=.51*weight*pulse(.59,.34,.35,.57);
    p.tail.curlSide-=side*weight*.28*pulse(.81,.38,.11,.66);
  };
})();
