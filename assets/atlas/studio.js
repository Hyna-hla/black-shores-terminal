import {islands, islandOf, seq, clamp} from './islands.js';
import {halls} from './pavilions.js';


export function installStudio({root, desktop, settingsAPI, instruments}) {
  const $ = id=>root.getElementById(id);
  const names = c=>c.name.split(' (')[0];
  const touch = $('modelTouch');
  const traits={
    shorekeeper:'安静温柔，感情内敛', aemeath:'灵动敏锐，带点俏皮',
    qingxiao:'沉稳寡言，细心体贴', lily:'轻声细语，有时会害羞',
    denia:'开朗直率，行动力强', 'rover-female':'冷静果敢，善于倾听',
    'rover-male':'温和干练，值得信赖',
  };
  let preview, assetKey, pack, lastModel, tilesKey, grab;
  let yaw=0, pitch=0;
  $('outerMarks').setAttribute('d',instruments.ticks(250,232,160,10,4,8));

  function angle(horizontal,vertical){
    const range=$('headAngle');
    yaw=clamp(Math.round(horizontal),Number(range.min),Number(range.max));
    pitch=clamp(vertical,-9,9);
    range.value=yaw;
    $('angleValue').textContent=yaw+'°';
    range.setAttribute('aria-valuetext', yaw+'°');
    range.style.setProperty('--fill',100*(yaw-range.min)/(range.max-range.min)+'%');
    preview?.setGaze(yaw,pitch);
  }
  function resetAngle(){angle(0,0);}
  function describe(c){
    $('modelGreeting').textContent=c.greet;
    $('modelHall').textContent=halls[islandOf(c.id)];
    $('modelTraits').previousElementSibling.textContent=traits[c.id]||c.persona?'角色性格':'来源作品';
    $('modelTraits').textContent=c.persona?'已使用自定义人设':traits[c.id]||c.gameName||'自定义角色';
    const isCurrent=c.id===desktop.snapshot.current.character;
    $('modelApply').replaceChildren(instruments.icon(isCurrent?'smile':'swap'),isCurrent?'打个招呼':'设为主宠');
    $('fileIndex').textContent=isCurrent?'●  桌面主宠':'○  档案预览';
  }
  function display(c,data){
    const chars=desktop.snapshot.characters;
    const site=islandOf(c.id);
    const latin=c.builtin?c.name.match(/\((.*)\)$/)?.[1]:'Custom';
    $('modelLatin').textContent=latin||'Resonator';
    $('modelLatin').classList.toggle('wide',latin?.length>8);
    instruments.name($('modelName'), names(c));
    $('modelName').title=c.name;
    $('modelToMap').replaceChildren(islands[site].name,instruments.icon('map'));
    $('modelCode').textContent='FIG. '+seq(chars.indexOf(c))+'  /  '+(c.builtin?'RESONATOR':'CUSTOM');
    const [min,max]=data.rig?.headYaw||[-15,15];
    $('headAngle').min=Number.isFinite(min)&&min<0?min:-15;
    $('headAngle').max=Number.isFinite(max)&&max>0?max:15;
    // define() auto-refreshes document avatars, but cannot see into a shadow root.
    BotAvatar.define('model-preview',data);
    if(!preview){
      preview=document.createElement('bot-avatar');
      preview.setAttribute('blink','off');
      preview.setAttribute('rig','model-preview');
      $('assembly').append(preview);
      preview.unbindTracking();
      preview.addEventListener('load',()=>angle(yaw,pitch));
      preview.addEventListener('avatar-fallback',()=>touch.classList.add('static'));
    } else {
      preview.reset(true);
    }
    touch.classList.remove('static');
    describe(c);
    resetAngle();
  }
  function tiles(){
    const list=$('modelThumbnails');
    const chars=desktop.snapshot.characters;
    const key=JSON.stringify(chars.map(c=>[c.id,c.name,c.packVersion]));
    if(tilesKey!==key){
      list.replaceChildren();
      tilesKey=key;
      for(const [i,c] of chars.entries()){
        const btn=document.createElement('button');
        btn.dataset.id=c.id;
        btn.title=c.name;
        btn.setAttribute('aria-label',names(c));
        const photo=new Image();
        photo.alt='';
        const thumb=$('roster').children[i].querySelector('img');
        if(thumb.src)photo.src=thumb.src;
        else settingsAPI.getPortrait(c.id).then(src=>{if(src)photo.src=src;});
        btn.append(photo);
        btn.onclick=()=>desktop.preview(c.id);
        list.append(btn);
      }
    }
    let current;
    for(const el of list.children){
      const active=el.dataset.id===desktop.selected;
      if(active&&el.getAttribute('aria-pressed')!=='true')current=el;
      el.setAttribute('aria-pressed',String(active));
    }
    current?.scrollIntoView({block:'nearest',inline:'nearest',
      behavior:instruments.motion.still()?'instant':'smooth'});
    if(current && list.contains(root.activeElement))current.focus({preventScroll:true});
  }
  async function sync(){
    const page=desktop.page;
    const hidden=document.hidden;
    preview?.setSuspended(page!=='model'||hidden);
    if(hidden||page!=='model'||!desktop.snapshot)return;
    const c=desktop.snapshot.characters.find(c=>c.id===desktop.selected);
    if(!c)return;
    const key=JSON.stringify([c.id,c.packVersion]);
    if(assetKey!==key){
      assetKey=key;
      pack=settingsAPI.getModel(c.id).catch(()=>null);
    }
    const current=pack;
    const data=await current;
    if(current!==pack||page!==desktop.page||c.id!==desktop.selected)return;
    if(!data?.layers?.face){
      desktop.showToast('无法载入动态预览，已切换到角色图版',true);
      desktop.openPage('archive');
      return;
    }
    tiles();
    if(lastModel!==key){display(c,data);lastModel=key;}
    else {describe(c);preview?.resize();}
  }
  $('modelApply').onclick=async()=>{
    const id=desktop.selected;
    if(!id)return;
    if(id===desktop.snapshot.current.character)await desktop.runAction('greet');
    else await desktop.update({character:id},{toast:'已切换桌面主宠'});
  };
  $('modelToMap').onclick=()=>{
    desktop.openPage('map');
    window.dispatchEvent(new Event('pet-locate'));
  };
  $('openArt').onclick=()=>desktop.openPage('archive');
  $('modelReset').onclick=touch.ondblclick=resetAngle;
  $('headAngle').oninput=e=>angle(+e.target.value,pitch);
  touch.onpointerdown=e=>{
    if(e.button||!e.isPrimary||e.target.closest('button'))return;
    touch.setPointerCapture(e.pointerId);
    grab={x:e.clientX,y:e.clientY,yaw,pitch,id:e.pointerId};
  };
  touch.onpointermove=e=>{
    if(grab?.id===e.pointerId)angle(grab.yaw+(e.clientX-grab.x)*.15,grab.pitch+(e.clientY-grab.y)*.1);
  };
  touch.onlostpointercapture=()=>{grab=null;};
  touch.onkeydown=e=>{
    if(!e.key.startsWith('Arrow'))return;
    e.preventDefault();
    angle(yaw+(e.key==='ArrowRight'?3:e.key==='ArrowLeft'?-3:0),pitch+(e.key==='ArrowDown'?3:e.key==='ArrowUp'?-3:0));
  };
  function cycle(step){
    const chars=desktop.snapshot?.characters;
    if(!chars?.length)return;
    const i=chars.findIndex(c=>c.id===desktop.selected);
    desktop.preview(chars[(i+step+chars.length)%chars.length].id);
  }
  window.addEventListener('keydown',e=>{
    if(desktop.page!=='model'||e.defaultPrevented||e.ctrlKey||e.altKey||e.composedPath()[0].matches?.('input'))return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();cycle(e.key==='ArrowRight'?1:-1);
    }
  });
  for(const name of ['pet-snapshot','pet-page','pet-preview'])window.addEventListener(name,sync);
  document.addEventListener('visibilitychange',sync);

  sync();
}
