// Field actions use the same 60 Hz clock as collision. The drawing rig solves
// upper/lower limbs after applying these tracks. Positions are in rig units.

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
 // Forward lunge, lead arm fully extended.
 [[-14,9,136,156, 54,-60,-15,14,-16, 0,-32,0],
  [ 20,-15,147,183, -5, -8, 44,14, 43,33,-14,0],
  [ 13,-12,152,169,  5,  7, 43,17, 43,19,  4,0]],
 // Greatsword: high guard then a heavy planted finish.
 [[-20,12, 73,-26,-34,-92,-23, 2,  5,14,-34,38],
  [ 29,-18, 66, 16, 41, 46, 44,44, 54,12, 25,0],
  [ 27,-10, 72, 24, 45, 59, 41,56, 54, 4,  8,0]],
 // Short reverse grip. Crouch low and rise out of the cut.
 [[  6, 5,127, 96, 90,153, -9,48,-17,13, 28,0],
  [ 18,-9,166,147, 18,-30, 36,41, 60,10,-19,0],
  [ 11,-8,148,157,  4,-32, 28,21, 47, 9,-38,0]],
 // Longsword rising diagonal.
 [[-10, 6,145,151, 74, 37, -9,37,  1,0,23,0],
  [  5, 2, 88, 24, 14,-19, 24, 0, 22,29,-31,13],
  [ -8, 4,125,151, -2,-40, 13, 1, 19,36,-22,13]],
 // Circular cut.
 [[12,-9, 62,-18,105,159, -7,38,  3, 0,13,0],
  [-8, 7,179,171, -8, -4, 10, 0, 36,21,-9,56],
  [10,-4,154,134, 24, 29, 21,31, 39, 3,19,9]],
 // Two-handed passing step.
 [[-24,18,85,  3,-56,-104,-29,8,-37,0,-27,0],
  [ 27,-21,48,  0, 22,  14, 58,27,71,39,19,16],
  [ 29,-16,53, 13, 46,  44, 62,55,63,22,36,0]],
 // Pivot on the rear foot.
 [[ 13,-9,107,135, 83, 46,  8,44, 20,0,26,0],
  [ -9,12,159, 98, 12, -6,  8, 1, 23,8,-32,8],
  [-16,12,167,124,  7,-29,-11, 4, 18,4,-41,0]],
 // Hook the wrist back into the ribs.
 [[ -9,8, 60,-24, -9,-32, -9, 2,  7,30, 21,18],
  [  9,-6,110,151, 20, 15, 28,22, 40, 8, 42,0],
  [ -7,7, 86,-11, 74,-15, -8,24, 10, 2, 40,0]],
 // Broad sweep with the off arm spread.
 [[ 10,-4, 68, 31, 76,162,-15,25,-26,16,-21,0],
  [ 10,-9,166,184,  4, -2, 26,17, 52, 8, 14,0],
  [ 18,-6,124,169, 37, 43, 31,34, 38, 6, 22,0]],
 // A short leap under a high guard.
 [[-25,20,124, 63,-66,-92,-18,12,-10, 0,-21,54],
  [ 23,-15,132,170, 33, 29, 31,32, 36,32,22,4],
  [ 30,-15,100,155, 52, 53, 48,55, 45,10,32,0]],
 // Deflect and riposte, keep the back heel planted.
 [[-20, 9,116, 12, 34,-72,-29,24, 17, 0,-32,0],
  [  4,-6,135,149,-10,  9, 28,13, 42, 0, 14,0],
  [ -4, 5,111,133, -4,-19, 19, 8, 26, 2,-12,0]]
];
const gather=[4,4,5,3,5,3,5,4,4,3,5,4];
function between(a,b,t){return a.map((v,i)=>i>=2&&i<=5?angle(v,b[i],t):mix(v,b[i],t));}
export function stroke(m,sub=0){
  const age=m.age+sub,k=m.k;
  const [wind,hit,over]=k===0?cuts[(m.beat-1)%3]:tracks[k];
  const at=m.delay,back=k===2||k===10?4:2.5;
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
