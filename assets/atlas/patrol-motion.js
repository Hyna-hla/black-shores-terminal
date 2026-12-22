// Field actions use the same 60 Hz clock as collision. The drawing rig solves
// upper/lower limbs after applying these tracks. Positions are in rig units.
import P from './patrol.cjs';

const pi=Math.PI,sin=Math.sin,cos=Math.cos;
export const sat=v=>Math.min(1,Math.max(0,v));
export function ease(x){const t=sat(x);return t*t*(3-2*t);}
const mix=(x,y,t)=>x+(y-x)*t;
const angle=(a,b,t)=>a+((b-a+900)%360-180)*t;
const peak=(x,a,b,c)=>ease((x-a)/(b-a))*(1-ease((x-b)/(c-b)));

// Each stroke has a gather, a contact silhouette and an overshoot.
// torso, head, off shoulder/elbow, lead shoulder/elbow, hips X/Y,
// forward step, back heel, wrist, clearance above the floor
const cuts=[
 [[-13, 8,139,151, 47,-58,-18,24,-19, 0,-32,0],
  [ 21,-15,155,167, 17, -4, 47,13, 53,24, 18,0],
  [ 24,-14,148,152, 53, 31, 49,25, 53,13, 31,0]],
 [[  9,-3,136,162, 64, 49,  5,38, 12, 0, 23,0],
  [ -6, 8, 88, 24,  2,-66, 24, 0, 22,29,-31,25],
  [-11, 4,125,151,-22,-91, 13, 1, 19,36,-22,15]],
 [[-18,12,143,152, 39,-76,-20,34,-18, 0,-30,0],
  [ 25,-17,172,176,  4, 11, 45,11, 51,49, 13,47],
  [ 22,-10,160,187, 52, 38, 35,42, 49, 9, 35,0]]
];
const tracks=[
 cuts[0],
 // Flying sword: lead with the wrist, then extend and draw the hand back.
 [[-14,9,136,156, 54,-60,-15,14,-16, 0,-32,0],
  [ 20,-15,147,183, -5, -8, 44,14, 43,33,-14,0],
  [ 13,-12,152,169,  5,  7, 43,17, 43,19,  4,0]],
 // Hammer: lift the whole centre, plant both soles, absorb the bounce.
 [[-20,12, 73,-26,-34,-92,-23, 2,  5,14,-34,38],
  [ 29,-18, 66, 16, 41, 46, 44,44, 54,12, 25,0],
  [ 27,-10, 72, 24, 45, 59, 41,56, 54, 4,  8,0]],
 // Bow: draw hand to cheek, release, absorb recoil.
 [[ -9,7, 142,-38,  4,-12,-21,22, 25, 0, 4,0],
  [-13,8, 167,164, -1, -8,-25,16, 33, 4, 0,0],
  [ -8,3, 151,144,  4, -1,-16,10, 33, 7, 6,0]],
 // Thunder: two-hand seal above the shoulder, downward point.
 [[ -6,4, 104,-31,-38,-92, -9, 0,-12,21,-22,24],
  [ 14,-8,133, 89, 18, 20, 25,25, 28, 3, 14,0],
  [ 15,-6,129,117, 36, 42, 26,33, 28, 2, 30,0]],
 // Ring: compress into the spin then open both arms in flight.
 [[12,-9, 62,-18,105,159, -7,38,  3, 0,13,0],
  [-8, 7,179,171, -8, -4, 10, 0, 36,21,-9,56],
  [10,-4,154,134, 24, 29, 21,31, 39, 3,19,9]]
];
const gather=[4,4,5,5,5,3];
function between(a,b,t){return a.map((v,i)=>i>=2&&i<=5?angle(v,b[i],t):mix(v,b[i],t));}
export function stroke(m,sub=0){
  const age=m.age+sub,k=m.k;
  const [wind,hit,over]=k===0?cuts[(m.beat-1)%3]:tracks[k];
  const at=m.delay,back=k===2?4:2.5;
  const contact=ease((age-gather[k])/(at-gather[k]));
  const recoil=ease((age-at)/back);
  const pose=age<=at?between(wind,hit,contact):between(hit,over,recoil);
  const weight=ease(age/gather[k])*(1-ease((age-at-back)/(m.life-at-back)));
  return {pose,weight,contact,recoil};
}
function apply(p,v,w){
  if(w<=0)return;
  const [tilt,head,l,f,r,g,x,y,step,heel,wrist,air]=v;
  p.tilt=mix(p.tilt,tilt,w);p.head=mix(p.head,head,w);
  p.arm=[l,f,r,g].map((value,i)=>angle(p.arm[i],value,w));
  p.wrist[1]=angle(p.wrist[1],wrist,w);
  p.x=mix(p.x,500+x,w);p.y=mix(p.y,668+y-air,w);p.air=mix(p.air,-air,w);
  p.feet[0]=mix(p.feet[0],-step*.28,w);p.feet[1]=mix(p.feet[1],-heel,w);
  p.feet[2]=mix(p.feet[2],step,w);p.feet[3]=mix(p.feet[3],-air*.26,w);
  p.toe[0]=mix(p.toe[0],-heel*.47,w);p.toe[1]=mix(p.toe[1],air*.15,w);
  p.lag=mix(p.lag,-tilt*.48,w);p.fringe=mix(p.fringe,-tilt*.085,w);
  p.look=mix(p.look,5,w);p.lid=Math.max(p.lid,w*.88);
  if(w>.25)p.near=true;
}
const evade=[30,-20,160,190,108,11,22,21,39,61,19,12];
const backstep=[-22,18,110,67,24,-13,-16,17,-11,33,22,21];
const burst=[-8,3,167,195,-21,-39,4,3,51,14,-18,36];
const counter=[26,-15,167,191,1,-8,53,17,63,47,8,12];
const flinch=[-23,17,128,82,84,-18,-47,28,-17,20,-12,8];
export function poseFor(h,m,sub=0){
  return p=>{
    const weight=h.glide;
    p.sheathed=!!(weight||m||h.hurt||h.recall||h.dash||h.perfect);
    if(weight||m||h.hurt||h.recall||h.dash||h.perfect)delete p.bat;
    if(weight){
      const phase=h.stride+sub*.22,step=sin(phase),rise=cos(phase);
      p.y+=weight*(6-13*Math.abs(rise));p.tilt+=10*weight;p.head-=6*weight;
      p.lag-=weight*(6+3*rise);p.curl-=weight*(7+7*rise);
      for(let i=0;i<2;i++){
        const side=i?-1:1;
        p.feet[2*i]+=side*step*47*weight;
        p.feet[2*i+1]-=Math.max(0,side*rise)*45*weight;
        p.toe[i]+=side*step*16*weight;
        p.arm[2*i]=angle(p.arm[2*i],(i?66:112)-side*step*36,weight);
        p.arm[2*i+1]=angle(p.arm[2*i+1],(i?-1:125)-side*step*30,weight);
      }
    }
    if(m){
      const {pose,weight:w}=stroke(m,sub);
      apply(p,pose,w);
      const age=m.age+sub-m.delay;
      if(age>0)p.curl+=sin(age*.70)*16*Math.exp(-age*.21);
    }
    if(h.recall){
      const t=22-h.recall+sub;
      apply(p,burst,peak(t,-3,3,22));p.curl+=11*sin(t*.43);
    }
    if(h.dash){
      const t=12-h.dash+sub;
      apply(p,cos((h.evadeDir-1)*pi/8)*h.face<-.2?backstep:evade,peak(t,-2,3,12));
    }
    if(h.perfect)apply(p,counter,peak(18-h.perfect+sub,-2,4,18));
    if(h.hurt){
      const w=peak(14-h.hurt+sub,-2,3,14);
      apply(p,flinch,w);p.lid*=1-w;
    }
  };
}

// Use the supplied layered portrait when there is no full-body atlas.
export async function spirit(api,id){
  let pack;
  try{pack=await api.getModel?.(id);}catch{ /* Older hosts may only have a portrait. */ }
  const raw=pack?.layers;
  const layers=raw?.hair&&raw?.face ? raw : {flat:await api.getPortrait(id)};
  const front=pack?.rig?.ahoge?.behindHair;
  const order=layers===raw?['backExtra','back','face','eyes',...(front?['ahoge']:[]),'hair','frontExtra',...(!front?['ahoge']:[])]:['flat'];
  const plates=await Promise.all(order.filter(k=>layers[k]).map(async k=>{
    const img=new Image();img.src=layers[k];await img.decode();return {img,k};
  }));
  if(!plates.length)throw Error('找不到当前桌宠的形象');
  return function draw(c,x,y,u,h,m,t,end,sub){
    const a=m?stroke(m,sub):null;
    const bob=sin(t*4)*.044,step=h.glide*sin(h.stride)*.03;
    const tilt=(a?a.pose[0]*a.weight*.008:0)+(h.dash?.25:0)-h.hurt*.018;
    const yaw=h.face*(h.glide*.03+(a?a.weight*.042:0));
    const lift=end?end*(h.hp?-.16:.27):bob+step-(a?a.pose[11]*a.weight*.0015:0);
    const sz=u*1.1;
    c.save();c.translate(x+yaw*u,y-u*.58+lift*u);c.rotate(h.face*tilt+end*(h.hp?0:-.57));
    for(const {img,k} of plates){
      c.save();
      if(k==='ahoge'){
        const [px,py]=pack.rig?.ahoge?.pivot||[.5,.25];
        const X=(px-.5)*sz,Y=(py-.5)*sz;
        c.translate(X,Y);c.rotate(.065*sin(6*t)-tilt*h.face*.5);c.translate(-X,-Y);
      }
      const dx=k==='eyes'?yaw*.32:k==='back'||k==='backExtra'?-yaw*.26:0;
      if(k==='eyes'&&t%4<.095){
        const cy=((pack.rig?.eyes?.at?.[2]??.58)-.5)*sz;
        c.translate(0,cy);c.scale(1,.18);c.translate(0,-cy);
      }
      c.drawImage(img,sz*(dx-.5),-sz*.5,sz,sz);c.restore();
    }
    c.restore();
    return {rightHand:[x+h.face*.29*u,y-.35*u]};
  };
}
