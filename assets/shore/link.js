import {engine,day,voice} from '../atlas/voyage.cjs';
import {installRelay} from './relay.js';
import weather from './weather.css';

const ledger='omni_islands_v1',undoKey=ledger+'_previous';
const native=window.AndroidJournal;
const ipc=window.petAPI||window.settingsAPI;
const delegate=ipc?.journal;
const transact=engine({
  read(){
    if (!native)return localStorage.getItem(ledger)||'';
    const current=native.read();
    if(current||window.AndroidOverlay)return current;
    // On the very first v3 launch migrate the WebView's v2 island. Leave v2 intact.
    const old=localStorage.getItem(ledger)||'';
    if(old){JSON.parse(old);native.save('',old,'');return native.read();}
    return '';
  },
  previous:()=>native?native.previous():localStorage.getItem(undoKey),
  hasPrevious:()=>native?native.hasPrevious():!!localStorage.getItem(undoKey),
  write(expected,next,undo){
    if(native)return native.save(expected,next,undo||'');
    if(undo)localStorage.setItem(undoKey,undo);
    localStorage.setItem(ledger,next);
    return true;
  }
});
const emit=()=>window.dispatchEvent(new Event('shore-change'));
window.shoreChanged=emit;
window.addEventListener('storage',e=>{if(e.key===ledger)emit();});
export function localGarden(id,op,slot,crop) {
  const result=transact(id,'garden',{op,slot,crop});
  if(result.changed||result.fed||result.receipt||result.effect==='harvest')emit();
  return result;
}
let pending;
window.onJourneyFile=code=>{
  if(!pending)return;
  const {resolve,reject}=pending;pending=null;
  if(code==='error')return reject(Error('未能读写文件，请换个位置重试'));
  resolve(code==='read'?window.AndroidPet.takeJourney():code==='saved'?true:['download','picture'].includes(code)?code:null);
};
async function documentFile(id,op,a){
  const pick=op==='pick', card=op==='card';
  const data=card?a.data:pick?'':transact(id,'export');
  if(window.AndroidPet?.journeyFile) return new Promise((resolve,reject)=>{
    if(pending)return reject(Error('上一份文件还未处理'));
    pending={resolve,reject};
    window.AndroidPet.journeyFile(op,data);
  });
  if(pick)return new Promise((resolve,reject)=>{
    const input=document.createElement('input');
    input.type='file';input.accept='.json,application/json';
    input.oncancel=()=>resolve(null);
    input.onchange=()=>{
      const file=input.files[0];
      if(!file)return resolve(null);
      if(file.size>8388608)return reject(Error('存档超过 8 MB'));
      file.text().then(resolve,reject);
    };
    input.click();
  });
  const aTag=document.createElement('a');
  const url=card?'data:image/png;base64,'+data:URL.createObjectURL(new Blob([data],{type:'application/json'}));
  aTag.href=url;aTag.download='黑海岸-'+(card?'明信片':'同行存档')+'-'+day(Date.now())+(card?'.png':'.json');
  aTag.click();
  if(!card)setTimeout(()=>URL.revokeObjectURL(url),30000);
  return true;
}
export function clock(t) {
  const seconds=Math.ceil(Math.max(t?.left||0,(t?.end||0)-Date.now(),0)/1000);
  return [Math.floor(seconds/60),seconds%60].map(v=>String(v).padStart(2,'0')).join(':');
}
export const quiet=v=>v?.prefs.quiet&&(new Date().getHours()>=23||new Date().getHours()<7);
export function connect({stage,pet,change,tick,say,showError,visible,done,frameRate,ambient=true,decorations=true}) {
  if(decorations){
    const style=document.createElement('style');style.textContent=weather;document.head.append(style);
    const layer=document.createElement('div');
    layer.className='shore-weather';layer.setAttribute('aria-hidden','true');
    for(let i=0;i<9;i++){
      const sprite=document.createElement('i');
      sprite.style.cssText='left:'+(i*31%99)+'%;top:'+(i*37%85)+'%;animation-delay:-'+(i*.83)+'s;animation-duration:'+(5+i%4)+'s';
      layer.append(sprite);
    }
    stage.append(layer);
  }
  let current='',value,timer,reminder,refresh,viewRev=0,lastSky='',lastName='',lowPower=false,fps;
  let nextAt=Date.now(),lastInteraction=0;
  const small=!!window.petAPI||!!window.AndroidOverlay;
  installRelay(pet,small);
  function wake(){
    clearTimeout(timer);
    if(!value||document.hidden)return;
    tick?.(value.timer,clock(value.timer));
    if(value.timer?.end){
      const delta=value.timer.end-Date.now();
      if(delta<=0){timer=setTimeout(sync,120);return;}
      timer=setTimeout(wake,Math.min(1000,delta+5));
    }
  }
  function remind(){
    clearTimeout(reminder);
    if(!value||!value.prefs.frequency||document.hidden||!ambient)return;
    const now=Date.now(),wait=value.prefs.frequency*60000;
    if(now>=nextAt && now-lastInteraction>=wait && visible()&&!quiet(value)&&!value.timer){
      // Crops can ripen while the window has been idle.
      nextAt=now+wait;
      act('read').then(fresh=>{
        if(!fresh||value!==fresh||fresh.timer||fresh.completed||document.hidden||!visible()||quiet(fresh)||!fresh.prefs.frequency)return;
        const line=value.ready?value.ready+' 块田地成熟了。':[
          '休息一下，看看远处吧。','手边有水吗？记得喝一口。',voice(current)[3],
          value.p.days>1?'今天是同行的第 '+value.p.days+' 天。':'陪你一起，慢慢来。'
        ][Math.floor(now/wait)%4];
        if(small)pet.play?.(value.ready?'cheer':'curious');
        say(line);
      });
    }
    reminder=setTimeout(remind,Math.max(30000,nextAt-now));
  }
  function apply(next,op){
    const prior=value;
    value=next;
    if(prior?.prefs.frequency!==next.prefs.frequency||prior?.id!==next.id)nextAt=Date.now()+next.prefs.frequency*60000;
    const {sky,economy}=next.prefs;
    const key=[sky,economy,next.id].join('/');
    if(key!==lastSky){
      lastSky=key;
      stage.dataset.weather=decorations?sky:'plain';
      stage.classList.toggle('low-power',economy);
      pet.breathDelay=economy?150:40;
      if(economy!==lowPower){
        if(economy){fps=pet.maxFps;pet.maxFps=24;}
        else pet.maxFps=frameRate?frameRate():fps;
        lowPower=economy;
      }
    }
    pet.relay?.dress(next.id,next.keepsake);
    if(op==='touch')pet.relay?.flourish();
    change?.(value,op,prior);
    wake();remind();
    if(value.completed)done?.(value.completed);
  }
  async function act(op='read',a={}) {
    if(!current)return;
    const id=current;
    const file=['card','export','pick'].includes(op);
    const rev=file?0:++viewRev;
    if(op==='touch'||op==='mood')lastInteraction=Date.now();
    try{
      const v=delegate?await delegate(op,a,id):file?await documentFile(id,op,a):transact(id,op,a);
      if(v?.error)throw Error(v.error);
      if(file)return v;
      if(id!==current||v.id!==current)return;
      if(rev===viewRev)apply(v,op);
      return v;
    }catch(err){
      if(id===current)showError?.(/^[\u4e00-\u9fff]/.test(err.message)?err.message:'进度读写失败，请检查可用空间');
      return undefined;
    }
  }
  function sync(){
    if(current&&!document.hidden)act('read');
  }
  function schedule(){
    clearTimeout(refresh);
    refresh=setTimeout(sync,65);
  }
  ipc?.onJournal?.(schedule);
  window.addEventListener('shore-change',schedule);
  window.addEventListener('pet-page',schedule);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){clearTimeout(timer);clearTimeout(reminder);}
    else sync();
  });
  return {
    get value(){return value;},get name(){return lastName;},get id(){return current;},
    identify(id,name) {
      if(!id)return;
      lastName=name||id;
      if(current===id)return;
      pet.relay?.dress(id);
      current=id;value=null;clearTimeout(timer);clearTimeout(reminder);
      return act('visit');
    },
    act,sync,
    async touch(kind) {
      const next=await act('touch',{kind});
      if(next?.reply&&next.id===current)say(next.reply);
      return next;
    }
  };
}
