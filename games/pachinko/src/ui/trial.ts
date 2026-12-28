import { storage } from '../../../pier';
import { TRIALS, TRIAL_AMMO, starCount, type Trial } from '../sim/trial';
import { MARBLE_SPECS } from '../sim/constants';
import { floorName } from './elevator';
import { icon } from './icons';
import type { GameEngine } from '../sim/engine';

const el=(id:string)=>document.getElementById(id)!;
const pick=el('trial-pick') as HTMLDialogElement;
const info=el('trial-info') as HTMLDialogElement;
const result=el('trial-results') as HTMLDialogElement;
const shortNames={standard:'标准',heavy:'重钢',emp:'脉冲',seeker:'磁导'};
const key=(floor:number)=>'cyber_pachinko_trial_'+floor;
function best(floor:number) {
  try{return Number(storage().getItem(key(floor)))||0;}catch{return 0;}
}
function levelCards(active=0) {
  return TRIALS.map(level=>{
    const i=(level.floor-1)%4;
    const score=best(level.floor),stars=starCount(level.floor,score);
    return `<button data-trial="${level.floor}" class="${active===level.floor?'chosen':''}" style="--art:${i%2*100}% ${i>1?100:33}%">
    <span>${floorName(level.floor)}</span><b>${level.name}</b><small>${score?'最佳 '+score:'未挑战'} <em>${'★'.repeat(stars)}</em></small>
  </button>`;
  }).join('');
}
function renderProgress() {
  const stars=TRIALS.reduce((n,l)=>n+starCount(l.floor,best(l.floor)),0);
  for(const el of document.querySelectorAll('.trial-stars-earned')) {
    el.textContent='★ '+stars+' / '+(3*TRIALS.length);
  }
}
function renderAmmo(trial:Trial) {
  return TRIAL_AMMO.map(t=>`<button data-ammo="${t}" title="${MARBLE_SPECS[t].pro}" aria-pressed="${trial.round===t}" ${trial.ammo[t]?'':'disabled'}>
    <i class="ball" style="--orb:${MARBLE_SPECS[t].color}"></i>${shortNames[t]} <small>${t==='standard'?'∞':trial.ammo[t]}</small>
  </button>`).join('');
}

export class TrialPanel {
  private current:Trial|null=null;
  private previous='';
  private resultAt=0;
  private high=0;
  private savedRecord=true;
  private stars=-1;
  constructor(private start:(f:number)=>void,private exit:()=>void) {
    el('btn-trial').onclick=()=>{if(this.current)this.exit();else this.open();};
    for(const id of ['trial-list','trial-switch']){
      el(id).onclick=(e)=>{
        const b=(e.target as Element).closest<HTMLElement>('[data-trial]');
        if(b)this.start(Number(b.dataset.trial));
      };
    }
    for(const id of ['trial-ammo','trial-mobile']){
      el(id).onclick=e=>{
        const b=(e.target as Element).closest<HTMLElement>('[data-ammo]');
        if(b && this.current){
          this.current.round=b.dataset.ammo as typeof TRIAL_AMMO[number];
          this.refreshAmmo(this.current);
        }
      };
    }
    el('trial-brief').onclick=()=>info.showModal();
    el('info-resume').onclick=()=>info.close();
    el('info-pick').onclick=()=>{info.close();this.open();};
    for(const id of ['trial-repeat','try-again','info-repeat'])el(id).onclick=()=>this.start(this.current!.floor);
    for(const id of ['trial-return','leave-trial'])el(id).onclick=this.exit;
    el('try-next').onclick=()=>{result.close();this.open();};
    result.oncancel=e=>{e.preventDefault();this.exit();};
    pick.onclose=()=>{if(this.current?.done && !result.open)result.showModal();};
  }
  get blocksPlay(){return pick.open||result.open||info.open;}
  private open(){
    renderProgress();
    el('trial-list').innerHTML=levelCards();
    pick.showModal();
  }
  public setEngine(engine:GameEngine) {
    info.close();pick.close();result.close();
    const trial=engine.trial;
    this.current=trial;
    this.previous='';
    this.resultAt=0;
    this.stars=-1;
    this.savedRecord=true;
    el('app').classList.toggle('in-trial',!!trial);
    el('btn-trial').innerHTML=icon(trial?'close':'crown')+(trial?'<span>返回深井</span>':'<span>限珠试炼</span>');
    el('btn-trial').title=trial?'返回深井':'限珠试炼';
    if(!trial)return;
    const level=engine.floors.get(trial.floor)!;
    el('trial-name').textContent=trial.level.name;
    el('trial-tip').textContent=trial.level.hint;
    renderProgress();
    el('trial-switch').innerHTML=levelCards(trial.floor);
    el('trial-targets').innerHTML=`<small>${trial.floor===10?'核心伤害':level.title+' · 穿层数'}</small>`+
      trial.targets.map((target,i)=>`<div><span>${'★'.repeat(i+1)}</span>${target}</div>`).join('');
    el('trial-record').textContent='个人最佳  '+best(trial.floor);
    el('trial-hud').title=trial.level.hint;
    el('trial-brief').querySelector('b')!.textContent=floorName(trial.floor)+' · '+trial.level.name;
    el('info-title').textContent=trial.level.name;
    el('info-hint').textContent=trial.level.hint;
    el('info-targets').innerHTML=el('trial-targets').innerHTML;
    el('info-record').textContent=el('trial-record').textContent;
    this.update(trial);
  }
  private refreshAmmo(trial:Trial){
    const signature=trial.round+'/'+Object.values(trial.ammo).join('/');
    if(signature===this.previous)return;
    this.previous=signature;
    const html=renderAmmo(trial);
    for(const id of ['trial-ammo','trial-mobile'])el(id).innerHTML=html;
  }
  public update(trial:Trial){
    const boss=trial.floor===10;
    el('trial-time').textContent=trial.time.toFixed(1)+'s';
    el('trial-remaining').textContent='余珠 '+trial.remaining;
    el('trial-total').textContent=(boss?'伤害 ':'穿层 ')+trial.score+' / '+trial.targets[2];
    const target=trial.targets[trial.stars];
    const next=target ? '★'.repeat(trial.stars+1)+' 目标 '+target : '★★★ 已达成';
    const compact=el('trial-brief').querySelector('span')!;
    if(compact.textContent!==next)compact.textContent=next;
    if (trial.stars!==this.stars){
      this.stars=trial.stars;
      const rows=document.querySelectorAll('#trial-targets div,#info-targets div');
      rows.forEach((row,i)=>row.classList.toggle('earned',i%3<this.stars));
      el('trial-total').classList.toggle('earned',this.stars===3);
    }
    el('trial-time').classList.toggle('urgent',trial.time<7);
    this.refreshAmmo(trial);
    if(trial.done&&!this.resultAt){
      this.high=best(trial.floor);
      try{storage().setItem(key(trial.floor),String(Math.max(this.high,trial.score)));}
      catch{this.savedRecord=false;}
      this.resultAt=performance.now()+(matchMedia('(prefers-reduced-motion: reduce)').matches?0:670);
    }
    if(trial.done && performance.now()>=this.resultAt && !this.blocksPlay) {
      const highScore=Math.max(this.high,trial.score);
      el('result-title').textContent=trial.level.name+(trial.stars?' · 挑战成功':' · 试炼结束');
      el('trial-stars').textContent='★'.repeat(trial.stars)+'☆'.repeat(3-trial.stars);
      el('trial-summary').textContent=(boss?'核心伤害 ':'穿层 ')+trial.score+' · '+(!this.savedRecord?'未能保存纪录':trial.score>this.high?'刷新纪录':'个人最佳 '+highScore)+
        (trial.stars<3?' · 下一星需要 '+trial.targets[trial.stars]:' · 已获三星');
      result.showModal();
    }
  }
}
