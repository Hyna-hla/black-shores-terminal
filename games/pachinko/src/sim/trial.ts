import type { MarbleType } from './types';

export const TRIALS = [
  {floor:6, name:'双钥回路', hint:'6 秒内击中左右两枚金色开关，让中门和下方机关停机 3 秒。'},
  {floor:7, name:'磁极互换', hint:'避开红色斥力，借蓝色磁极转向。重钢球受磁场影响更小。注意下方绿洞换位。'},
  {floor:8, name:'交替拦截', hint:'左右拦网轮流关闭，黄光提示即将换边。让球从虚线通过。'},
  {floor:9, name:'回环传送', hint:'蓝环直达下方，红环传回上方，每球仅一次。用脉冲球撞绿色节点，攒够能量开底闸。'},
  {floor:10, name:'防火墙核心', hint:'穿过双层旋转装甲，击中核心。重钢球双倍伤害，倒计时结束会释放冲击波。'},
  {floor:11, name:'天平闸', hint:'重钢球压低左侧，右侧挡板就会翘起。趁开闸从右边发射磁导球。'},
  {floor:16, name:'反击挡板', hint:'第一颗球骗出反击，再用下一颗球抢占空隙。脉冲球可以麻痹挡板。'},
  {floor:21, name:'三叠相位门', hint:'留意下方三道门的开合节奏。时空缓滞能让窗口变长。'},
] as const;
const TARGETS:Record<number,number[]> = {
  6:[3,6,9],7:[3,6,8],8:[2,5,9],9:[18,24,28],10:[1,6,12],11:[1,2,3],16:[1,3,5],21:[2,5,8],
};
export function starCount(floor:number,score:number) {
  return TARGETS[floor].filter(target=>score>=target).length;
}
export const TRIAL_AMMO = ['standard','heavy','emp','seeker'] as const;
export const TRIAL_TIME = 40;
export const TRIAL_SHOTS = 30;
export class Trial {
  public readonly level;
  public readonly ammo:Partial<Record<MarbleType,number>> = {standard:Infinity,heavy:8,emp:8,seeker:6};
  public round:typeof TRIAL_AMMO[number]='standard';
  public remaining=TRIAL_SHOTS;
  public time=TRIAL_TIME;
  public score=0;
  public done=false;
  public cooldown=0;
  constructor(public readonly floor:number){
    const level=TRIALS.find(l=>l.floor===floor);
    if(!level)throw Error('Unknown trial');
    this.level=level;
  }
  get targets(){return TARGETS[this.floor];}
  get stars(){return starCount(this.floor,this.score);}
  takeShot(){
    if(this.done || !this.remaining || this.cooldown>0) return null;
    const which=this.ammo[this.round] ? this.round : 'standard';
    this.remaining--;
    this.cooldown=0.125;
    this.ammo[which]=this.ammo[which]!-1;
    if(!this.ammo[which]) this.round='standard';
    return which;
  }
  tick(dt:number,live:number) {
    if (this.done || this.remaining===TRIAL_SHOTS) return;
    this.cooldown=Math.max(0,this.cooldown-dt);
    this.time=Math.max(0,this.time-dt);
    this.done=this.time<=1e-8 || (this.remaining===0 && live===0);
  }
}
