import {day,marks,voice} from '../atlas/voyage.cjs';

// Self-contained print layout. Only the local portrait and the chosen stamp are used.
// Free text, mood entries and task titles never appear in a shared card.
const palettes=[
  ['#132652','#337baf','#fec59b','#ffdf9c','#264269','#132441'],
  ['#2c205f','#9a699e','#fdafb1','#ffedbd','#50386d','#231d4b'],
  ['#05152e','#245180','#97cfec','#fde39e','#163659','#081836'],
  ['#13405d','#39a0a6','#fde4aa','#fff4b5','#1e717c','#123f51'],
  ['#331d47','#af4861','#ffb172','#ffdc88','#673558','#331e40'],
  ['#0b1d3f','#165278','#87ebe6','#fffbd6','#185377','#0c2745']
];
export async function postcard(canvas,id,name,index,time,portrait){
  const [top,mid,rim,sun,hill,ink]=palettes[index];
  const W=1260,H=906;
  canvas.width=W;canvas.height=H;
  const c=canvas.getContext('2d');
  let seed=index+57;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const box=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
  const disc=(x,y,r,col,stroke=false)=>{
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);
    if(stroke){c.strokeStyle=col;c.stroke();}else{c.fillStyle=col;c.fill();}
  };
  const path=(points,col,fill=false,w=1)=>{
    c.beginPath();for(const p of points)c.lineTo(...p);
    if(fill){c.fillStyle=col;c.fill();}
    else{c.lineWidth=w;c.strokeStyle=col;c.stroke();}
  };
  const grad=(y,h,colors)=>{
    const g=c.createLinearGradient(0,y,0,y+h);colors.forEach((co,i)=>g.addColorStop(i/(colors.length-1),co));return g;
  };
  const txt=(s,x,y,f,col,max=1150)=>{c.font=f;c.fillStyle=col;c.fillText(s,x,y,max);};
  const serif='"STSong","Songti SC","SimSun","Noto Serif CJK SC",serif';
  const paper='#fff3d6';
  box(0,0,W,H,paper);
  c.save();c.beginPath();c.rect(28,28,1204,605);c.clip();
  box(0,0,W,474,grad(0,458,[top,mid,rim]));
  const mx=[450,363,498,411,404,470][index];
  const my=[298,316,258,306,289,271][index];
  const glow=c.createRadialGradient(mx,my,55,mx,my,275);
  glow.addColorStop(0,sun+'8a');glow.addColorStop(1,sun+'00');
  box(0,0,W,470,glow);
  disc(mx,my,78,sun);
  c.lineWidth=1.5;
  for(const r of [87,109,161])disc(mx,my,r,sun+'6f',true);
  for(let i=0;i<145;i++){
    const x=rand()*W,y=rand()*319;
    disc(x,y,rand()*2+0.3,'#fff9d6bb');
    if(i%13===0){
      path([[x,y-10],[x-2,y-2],[x-7,y],[x-2,y+1],[x,y+10],[x+2,y+2],[x+7,y],[x+2,y-2]],paper,true);
    }
  }
  for(let i=0;i<22;i++){
    const x=rand()*W,y=rand()*186+232,w=rand()*335;
    path([[x-w,y],[x-37,y-3],[x,y-8],[x+54,y-2],[x+w*.76,y]],i%2?rim+'61':sun+'52',true);
  }
  for(const [x,y,r] of [[258,256,17],[296,282,11],[234,304,8],[620,198,17],[655,177,9]]){
    c.beginPath();c.moveTo(x-r,y-6);c.quadraticCurveTo(x-4,y-4,x,y);c.quadraticCurveTo(x+4,y-8,x+r,y-9);
    c.lineWidth=3;c.strokeStyle=paper;c.stroke();
  }
  for(let l=0;l<3;l++){
    let pts=[[0,475]];
    for(let x=0;x<1300;x+=17)pts.push([x,394+l*28+17*Math.sin(0.015*x+l)+20*Math.cos(x*.027)+rand()*12-Math.max(0,Math.abs(x-450)-260)*.16]);
    path([...pts,[1300,480]],[hill+'69',hill+'c9',hill][l],true);
  }
  box(0,461,W,185,grad(461,179,[mid,hill,ink]));
  for(let i=0;i<610;i++){
    const x=rand()*W,y=461+rand()*185;
    box(x,y,rand()*73,rand()*2+.4,sun+'46');
  }
  for(let i=0;i<110;i++){
    const y=rand()*174;
    box(mx-8+(rand()-.5)*(60+y*1.42),461+y,rand()*46,rand()*2.5+1,sun+'ac');
  }
  path([[0,431],[73,406],[132,410],[158,393],[233,420],[260,464],[305,481],[380,537],[324,560],[474,648],[0,682]],ink,true);
  for(let i=0;i<320;i++){
    const x=rand()*230;
    box(x,433+rand()*99,2+rand()*4,2,rand()>.7?sun+'cb':hill);
  }
  // Lighthouse and lantern
  path([[121,420],[138,293],[169,293],[186,420]],paper,true);
  path([[152,420],[155,298],[169,298],[186,420]],rim,true);
  for(let y=316;y<407;y+=41)box(145,y,8,18,ink);
  box(128,288,51,9,ink);box(136,252,36,36,sun);
  for(const x of [134,152,170])box(x,252,4,36,ink);
  path([[123,254],[154,231],[185,254]],ink,true);box(152,217,3,28,ink);
  path([[163,265],[565,185],[557,264],[163,277]],paper+'31',true);
  txt('BLACK  SHORES     /     NO. 0'+(index+1),74,98,'600 23px Georgia',paper);
  txt(marks[index][0],70,190,'bold 76px '+serif,paper,435);
  const px=901,py=334;
  c.lineWidth=2;disc(px,py,233,paper+'80',true);disc(px,py,244,paper+'47',true);
  for(let i=0;i<60;i++){
    const a=i*Math.PI/30, r=i%5?237:229;
    path([[px+Math.cos(a)*r,py+Math.sin(a)*r],[px+Math.cos(a)*244,py+Math.sin(a)*244]],paper+'9a',false,2);
  }
  disc(px,py,222,top+'42');disc(px,py,221,paper+'a6',true);
  c.save();c.translate(px,py);c.rotate(-.055);
  if(portrait){
    const img=new Image();
    img.src=portrait;await img.decode();
    const ratio=Math.min(477/img.naturalWidth,461/img.naturalHeight);
    const w=img.naturalWidth*ratio,h=img.naturalHeight*ratio;
    c.shadowColor='#09183780';c.shadowBlur=20;c.shadowOffsetY=16;
    c.drawImage(img,-w/2,-h/2,w,h);
  }else{
    c.textAlign='center';txt(name,0,20,'bold 68px '+serif,paper,390);
  }
  c.restore();
  txt('✦   '+name,74,598,'bold 34px '+serif,paper,488);
  c.restore();
  for(let i=0;i<4200;i++)box(rand()*W,rand()*H,1.5,1.5,'#8e6d4320');
  txt(marks[index][2],65,728,'bold 37px '+serif,ink,906);
  txt(voice(id)[3],65,793,'31px '+serif,hill,906);
  const date=day(time).replaceAll('-','.');
  txt('S H O R E   M A I L       /       '+date,68,859,'bold 22px Georgia',hill);
  c.save();c.translate(1100,765);c.rotate(-.18);c.lineWidth=3;
  const red='#b25645';
  disc(0,0,97,red,true);disc(0,0,87,red,true);c.textAlign='center';
  txt('黑 海 岸',0,-35,'bold 27px '+serif,red);
  txt(date,0,11,'bold 25px Georgia',red);
  txt('✧   ✦   ✧',0,55,'24px Georgia',red);
  for(const y of [-20,24])path([[-94,y],[94,y]],red,false,2.5);
  c.restore();
  canvas.setAttribute('aria-label',name+'的明信片，'+marks[index][0]+'。'+marks[index][2]+voice(id)[3]);
}
