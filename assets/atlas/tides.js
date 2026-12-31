import {buildSea, islands, islandOf, clamp, seq} from './islands.js';
import {halls} from './pavilions.js';


export function installTides({root, desktop, settingsAPI, instruments}) {
  const $=id=>root.getElementById(id);
  const field=$('sea'), map=$('tab-map');
  const {motion}=instruments;
  const pose={heading:-6,tilt:41,zoom:1,focus:0,site:islandOf(desktop.selected)};
  let world, drag, sliced=false, frame, glide, zoomTarget;
  const samples=[62,59,65];
  const visible=()=>desktop.page==='map'&&!document.hidden;
  const sites=[],tags=[];

  function render(){
    frame=0;
    if(!visible()||!world)return;
    const positions=world.draw(pose);
    const w=field.clientWidth,h=field.clientHeight;
    const labels=[];
    tags.forEach((tag,i)=>{
      const p=positions[i];
      tag.hidden=sliced || pose.focus>.5 || p.x<0||p.x>w||p.y<0||p.y>h;
      if(tag.hidden)return;
      const dx=clamp(p.x,60,w-60);
      const home=clamp(p.y+(p.y>h*.73?-1:1)*h*.114,62,h-56);
      // When two islands line up, move a label along its leader line.
      const dy=[0,-40,40,-80,80].map(d=>home+d).find(y=>y>=30&&y<=h-30&&
        !labels.some(a=>Math.abs(a.x-dx)<96&&Math.abs(a.y-y)<38))??home;
      labels.push({x:dx,y:dy});
      tag.style.left=dx+'px';
      tag.style.top=dy+'px';
      tag.style.setProperty('--reach',Math.abs(dy-p.y)+'px');
      tag.classList.toggle('above',dy<p.y);
    });
    $('holding').textContent='AZ '+String((Math.round(pose.heading)+36000)%360).padStart(3,'0')+'°   /   '+Math.round(pose.tilt)+'°';
    $('aerial').setAttribute('aria-pressed',String(pose.tilt>79));
    const title=(pose.focus>.5&&!sliced?'返回群岛':'近看'+halls[pose.site]);
    if($('zoomHall').lastChild.nodeType!==3)$('zoomHall').append(title);
    else if($('zoomHall').lastChild.textContent!==title)$('zoomHall').lastChild.textContent=title;
  }
  function redraw(){
    if(!frame&&visible())frame=requestAnimationFrame(render);
  }
  function move(to,duration=250){
    cancelAnimationFrame(glide);
    zoomTarget=undefined;
    if(motion.still()){Object.assign(pose,to);redraw();return;}
    const before={...pose}, t0=performance.now();
    function step(t){
      const f=motion.still()?1:clamp((t-t0)/duration,0,1);
      for(const k in to)pose[k]=before[k]+(to[k]-before[k])*(1-(1-f)**3);
      redraw();
      if(f<1&&visible())glide=requestAnimationFrame(step);
      else zoomTarget=undefined;
    }
    glide=requestAnimationFrame(step);
  }
  function profile(){
    if(!world)return;
    const v=samples[pose.site];
    const curve=world.section(pose.site,sliced?v:null);
    if(curve){
      const line=curve.map((y,i)=>[i*400/(curve.length-1),67-y*32].join(',')).join('L');
      $('sample').value=v;
      $('sampleValue').textContent=v+'%';
      $('sample').setAttribute('aria-valuetext', v+'%');
      $('sampleTrace').setAttribute('d','M'+line);
      $('sampleFill').setAttribute('d','M'+line+'L400,74H0Z');
    }
    redraw();
  }
  function showTeam(){
    if(!visible())return;
    const members=(desktop.snapshot?.characters||[]).filter(c=>islandOf(c.id)===pose.site);
    const group=$('teamLine');
    group.replaceChildren();
    $('teamSize').textContent=String(members.length).padStart(2,'0');
    $('visit').disabled=!members.length;
    if(!members.length){
      const empty=document.createElement('p');
      empty.className='team-empty';
      empty.textContent='本岛暂无驻岛角色';
      group.append(empty);
    }
    for(const char of members){
      const btn=document.createElement('button');
      const img=new Image(); img.alt='';
      const tile=[...$('roster').children].find(x=>x.dataset.id===char.id);
      const path=tile?.querySelector('img').src;
      if(path)img.src=path;
      else settingsAPI.getPortrait(char.id).then(src=>{if(src)img.src=src;});
      const caption=document.createElement('span');
      caption.textContent=char.name.split(' (')[0];
      btn.title=char.name; btn.append(img,caption);
      btn.onclick=()=>{ desktop.preview(char.id);desktop.openPage('model'); };
      btn.setAttribute('aria-pressed',String(desktop.selected===char.id));
      group.append(btn);
    }
  }
  function choose(i,closeUp=false){
    if(!islands[i])return;
    const same=i===pose.site;
    pose.site=i;
    map.dataset.island=String(i);
    for(const [n,b] of sites.entries()){
      b.setAttribute('aria-pressed',String(n===i));
      tags[n].setAttribute('aria-pressed',String(n===i));
    }
    if(!sliced&&same&&closeUp){
      if(pose.focus>.5)reset();
      else move({focus:1,zoom:1,tilt:26,heading:22});
    }
    showTeam();
    if(visible())profile();
  }
  for(const [i,s] of islands.entries()){
    const btn=document.createElement('button');
    const index=document.createElement('small');
    index.textContent=seq(i);
    const label=document.createElement('span');
    label.textContent=s.latin;
    btn.append(index,s.name,label);
    const pin=document.createElement('button');
    pin.append(instruments.icon(['audio','send','star'][i]),s.name);
    btn.setAttribute('aria-label',s.name);
    pin.onclick=btn.onclick=()=>choose(i,true);
    pin.title=btn.title='选取'+s.name+'，再次点击切换远近';
    sites.push(btn);tags.push(pin);
    $('islandList').append(btn);
    $('pins').append(pin);
  }
  function reset(){
    const base=sliced?{heading:27,tilt:32,zoom:.94,focus:1}:{heading:-6,tilt:41,zoom:1,focus:0};
    move(base);
  }
  function slice(on){
    if(!world)return;
    sliced=on;
    map.classList.toggle('sliced',on);
    $('waterline').hidden=!on;
    $('saveScan').hidden=!on||!settingsAPI.saveSection;
    $('zoomHall').hidden=on;
    $('profile').lastChild.textContent=on?'返回海图':'地形剖面';
    $('profile').setAttribute('aria-pressed',String(on));
    $('mapTip').textContent=on?'拖动黄色切面取样　/　拖动山体旋转':tip();
    pose.focus=on?1:0;
    profile();reset();resize();
  }
  $('saveScan').onclick=async()=>{
    try {if(await settingsAPI.saveSection())desktop.showToast('剖面已保存');}
    catch{desktop.showToast('保存失败，请更换位置再试',true);}
  };
  $('sample').oninput=e=>{samples[pose.site]=Number(e.target.value);profile();};
  $('profile').onclick=()=>slice(!sliced);
  $('zoomHall').onclick=()=>choose(pose.site,true);
  $('visit').onclick=()=>{
    const member=$('teamLine').querySelector('[aria-pressed=true]')||$('teamLine').firstElementChild;
    member?.click();
  };
  $('north').onclick=field.ondblclick=reset;
  $('aerial').onclick=()=>move({tilt:pose.tilt>79?sliced?32:41:88});
  const fingers=new Map();
  const distance=()=>{
    const [a,b]=[...fingers.values()];
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
  };
  let pinch;
  const tip=()=>matchMedia('(pointer:coarse)').matches
    ? '拖动旋转 · 双指缩放 · 再点岛标靠近'
    : '拖动旋转 · 滚轮缩放 · 再点岛标靠近';
  $('mapTip').textContent=tip();
  $('sample').setAttribute('aria-label','剖面采样位置');
  field.onpointerdown=e=>{
    if(!world||e.button)return;
    cancelAnimationFrame(glide);
    zoomTarget=undefined;
    field.setPointerCapture(e.pointerId);
    if(e.pointerType==='touch'){
      fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(fingers.size===2){
        pinch={distance:distance(),zoom:pose.zoom};
        drag=null;
      }
    }
    if(!e.isPrimary||fingers.size>1)return;
    const hit=world.pick(e.clientX,e.clientY);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,hit,old:{...pose},row:samples[pose.site]};
  };
  field.onpointermove=e=>{
    if(fingers.has(e.pointerId)){
      fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pinch&&fingers.size===2){
        pose.zoom=clamp(pinch.zoom*distance()/pinch.distance,.66,1.85);
        redraw();
        return;
      }
    }
    if(e.pointerId!==drag?.id)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)>4)drag.moved=true;
    if(!drag.moved)return;
    if(sliced&&drag.hit?.wall){
      const d=pose.heading*Math.PI/180;
      samples[pose.site]=clamp(Math.round(drag.row+(-dx*Math.sin(d)+dy*Math.cos(d))*165/field.clientHeight),5,95);
      profile();
    }else{
      const angle=drag.old.heading-dx*.28;
      pose.heading=sliced?clamp(angle,-78,78):angle;
      pose.tilt=clamp(drag.old.tilt+dy*.19,18,88);
      redraw();
    }
  };
  field.onpointerup=field.onlostpointercapture=field.onpointercancel=e=>{
    fingers.delete(e.pointerId);
    if(fingers.size<2)pinch=null;
    if(e.pointerId!==drag?.id)return;
    if(!drag.moved&&drag.hit&&e.type==='pointerup'&&!sliced) choose(drag.hit.site);
    drag=null;
  };
  field.onwheel=e=>{
    if(e.ctrlKey||e.metaKey||!e.deltaY)return;
    e.preventDefault();
    const dy=e.deltaMode?Math.sign(e.deltaY)*100:e.deltaY;
    const coarse=Math.abs(dy)>=64&&Number.isInteger(dy)&&!motion.still();
    const base=coarse&&(zoomTarget-pose.zoom)*dy<0?zoomTarget:pose.zoom;
    const zoom=clamp(base*Math.exp(-dy*.0012),.66,1.85);
    if(coarse){
      move({zoom},160);
      zoomTarget=zoom;
    }else{
      cancelAnimationFrame(glide);
      zoomTarget=undefined;
      pose.zoom=zoom;redraw();
    }
  };
  window.addEventListener('keydown',e=>{
    if(!visible()||map.closest('[inert]')||e.ctrlKey||e.altKey||e.isComposing||(e.composedPath()[0].matches?.('input')&&e.key!=='Escape'))return;
    const k=e.key.toLowerCase();
    if(k==='escape'&&sliced)slice(false);
    else if(k==='escape'&&pose.focus>.5)reset();
    else if(k==='home')reset();
    else if(k==='v'&&!e.repeat)slice(!sliced);
    else if(k==='o'&&!e.repeat)$('aerial').click();
    else if(['1','2','3'].includes(k))choose(Number(k)-1);
    else if(k==='arrowleft'||k==='arrowright'){
      const v=pose.heading+(k==='arrowright'?10:-10);
      pose.heading=sliced?clamp(v,-78,78):v;redraw();
    }else if(k==='arrowup'||k==='arrowdown'){
      pose.tilt=clamp(pose.tilt+(k==='arrowup'?6:-6),18,88);redraw();
    }else return;
    e.preventDefault();
  },true);
  let failed=false;
  function resize(){
    if(!sliced)$('mapTip').textContent=tip();
    if(!visible()||failed)return;
    if(!world){
      try{world=buildSea(field);}
      catch{
        failed=true;
        field.innerHTML='<p>三维海图暂不可用<br>仍可从驻岛列表选择角色</p>';
        $('chartTools').hidden=$('mapNote').hidden=$('pins').hidden=$('zoomHall').hidden=true;
        return;
      }
      profile();
    }
    world.resize();
    if(root.getElementById('lightTable').hidden)redraw();
    else render();
  }
  new ResizeObserver(resize).observe(field);
  window.addEventListener('pet-page',()=>{
    if(visible()){showTeam();profile();}
    resize();
  });
  window.addEventListener('pet-preview',e=>choose(islandOf(e.detail)));
  window.addEventListener('garden-site',e=>choose(e.detail));
  window.addEventListener('pet-locate',()=>{if(sliced)slice(false);choose(islandOf(desktop.selected));reset();});
  window.addEventListener('pet-snapshot',showTeam);
  document.addEventListener('visibilitychange',resize);
  choose(pose.site);
  resize();
}
