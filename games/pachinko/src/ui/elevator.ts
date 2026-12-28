import { isTrap, TRAP_HINTS, TRAP_NAMES } from '../sim/traps';
import { isFloorPwned, isWarpBlockEligible } from '../sim/economy';
import type { GameEngine } from '../sim/engine';
import type { FloorDef, GateType } from '../sim/types';
import { icon } from './icons';

const hints:Record<GateType,string> = {
  slide_gate:'看准移动缺口，让弹珠从绿色箭头穿过。橙色护唇会把球弹开。',
  vortex_holes:'瞄准绿色真洞。光圈变黄时，出口即将换位。红色假洞会把球喷回去。',
  charge_lock:'撞击两侧的绿色节点给闸门充能。脉冲球每次能充双倍。',
  updraft_funnel:'等逆风停止，让球落进中央漏斗。重钢球更能扛住气流。',
  rotating_rings:'等内外两圈缺口对齐，击中绿色核心。幽灵球可以穿过一层环壁。',
  cyber_seesaw:'让弹珠压低左端，翘起右侧挡板，趁机从右边的出口下潜。',
  rogue_flippers:'先用一颗球引出挡板，再让下一颗球穿过。脉冲球能暂时麻痹挡板。',
  rhythm_stargate:'看准三道门的节拍，连续穿过绿色虚线。时空缓滞能放慢节奏。',
};
const tutorial = ['摆门窄口','真假涡流','充能蓄水闸','逆流漏斗','赛博沼泽'];
export const floorName = (floor:number) => 'F'+String(floor).padStart(2,'0');

function objective(def:FloorDef):string {
  if (def.kind==='boss') return '穿过旋转护盾击中核心。重钢球能造成双倍伤害，连续穿层还能触发破城锤。';
  if (def.kind==='vault') return '在金库开闸前击碎金砖，赚取额外数据币。穿过本层后自动接管。';
  if (def.kind==='zero_g') return '利用星环引力连续撞击，再引导弹珠从下方出口穿过。穿过本层后自动接管。';
  return (isTrap(def.upperTemplate)?TRAP_HINTS[def.upperTemplate]+' ':'')+hints[def.gateType];
}

export class ElevatorUI {
  private structure = '';
  private items:HTMLButtonElement[] = [];
  private selected = 0;
  private engine?:GameEngine;
  private title = document.getElementById('objective-heading')!;
  private text = document.getElementById('objective-text')!;
  private mobile = document.getElementById('mobile-floor-name')!;
  private depth = document.getElementById('hud-depth')!;

  constructor(
    private container:HTMLElement,
    onSelectFloor:(floor:number)=>void,
    onToggleWarp:(blockIndex:number)=>void,
  ) {
    container.addEventListener('click',e=>{
      const btn=(e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!btn || btn.disabled) return;
      if (btn.dataset.block !== undefined) onToggleWarp(Number(btn.dataset.block));
      else onSelectFloor(Number(btn.dataset.floor));
    });
  }

  public update(engine:GameEngine, selected:number) {
    const max = engine.run.maxUnlockedFloor;
    const warp = new Set<number>();
    for (let i=0; i<Math.floor((max-1)/5); i++) {
      if(isWarpBlockEligible(engine.run,engine.meta,i)) warp.add(i);
    }
    const signature = [max,engine.meta.worldSeed,engine.run.activeDirective,...warp].join('/');
    if(this.structure!==signature || this.engine!==engine) {
      this.structure=signature;
      this.engine=engine;
      this.selected=0;
      this.depth.textContent='最深 '+floorName(max);
      const html:string[]=[];
      for(let i=1; i<=Math.max(5,max); i++) {
        const block=(i-1)/5;
        if(warp.has(block)) html.push(`<button class="warp-pill" data-block="${block}" title="切换五层跃迁光纤">跃迁 · ${floorName(i)} – ${floorName(i+4)}</button>`);
        const def=engine.floors.get(i);
        const label=def?(def.kind==='boss'?'防火墙':isTrap(def.upperTemplate)?TRAP_NAMES[def.upperTemplate]:def.title):tutorial[i-1];
        html.push(`<button class="floor-chip" data-floor="${i}" data-action="select-floor" ${i>max?'disabled':''}>
          <strong>${floorName(i)}</strong><span>${label}</span>
          ${i>max?icon('lock'):'<small></small>'}</button>`);
      }
      this.container.innerHTML=html.join('');
      this.items=Array.from(this.container.querySelectorAll<HTMLButtonElement>('.floor-chip:enabled'));
    }
    this.container.querySelectorAll<HTMLButtonElement>('[data-block]').forEach(btn=>{
      btn.classList.toggle('active',engine.run.enabledWarpBlocks.includes(Number(btn.dataset.block)));
    });
    const counts=new Map<number,number>();
    for (const m of engine.marbles) counts.set(m.floor,(counts.get(m.floor)??0)+1);
    for(let i=1; i<=max; i++) {
      const btn=this.items[i-1];
      const rt=engine.floorRuntimes.get(i);
      const count=counts.get(i)??0;
      const tag=isFloorPwned(engine.run,i)?'✓':count ? '·'+count : '';
      if(btn.lastElementChild?.textContent!==tag) btn.lastElementChild!.textContent=tag;
      btn.classList.toggle('flash-miss',!engine.settings.reduceFlash && (rt?.nearMissFlashTimer??0)>0);
    }
    const def=engine.floors.get(selected)!;
    if(selected!==this.selected) {
      const prev=this.items[this.selected-1];
      prev?.classList.remove('selected');
      prev?.removeAttribute('aria-current');
      const active=this.items[selected-1];
      active.classList.add('selected');
      active.setAttribute('aria-current','true');
      active.scrollIntoView({block:'nearest'});
      this.selected=selected;
      this.text.textContent=objective(def);
      this.mobile.textContent=floorName(selected)+' · '+def.title;
      document.getElementById('btn-hack')!.firstChild!.textContent=def.kind==='normal'?'改造本层 ':'查看机关 ';
    }
    const rt=engine.floorRuntimes.get(selected)!;
    const title=isTrap(def.upperTemplate)? TRAP_NAMES[def.upperTemplate]+(rt.switchTimer>0?' · '+rt.switchTimer.toFixed(1)+'s':'') :
      def.kind==='boss' ? '核心耐久 '+Math.ceil(rt.bossHp) :
      def.kind==='vault' ? rt.vaultOpen?'金库已开启':'金库 '+Math.ceil(rt.vaultTimer)+' 秒' :
      def.gateType==='charge_lock'? rt.lockOpenTimer>0?'闸门开启':'充能 '+rt.lockCharge+' / '+rt.lockNeeded :
      floorName(selected)+' · '+def.title;
    if(this.title.textContent!==title) this.title.textContent=title;
  }
}
