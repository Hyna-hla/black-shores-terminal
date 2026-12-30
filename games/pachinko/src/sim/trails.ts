import type {TelemetryState} from './types';

export const TRAILS=[
  {name:'原色',goal:'跟随球种',key:'comboRecord',need:0,colors:['#829bbc','#b6cae2','#deefff']},
  {name:'极光',goal:'最高连击',key:'comboRecord',need:50,colors:['#6b6bff','#25ddea','#adffe2']},
  {name:'焰心',goal:'累计穿洞',key:'breaches',need:12,colors:['#fa4058','#ff9145','#fff2a8']},
  {name:'紫电',goal:'释放技能',key:'casts',need:3,colors:['#6d54f3','#d681ff','#f9dbff']},
  {name:'回响',goal:'拍台后 2 秒内穿洞',key:'nudgeShots',need:3,colors:['#119ba1','#87ffbb','#e0ff97']},
  {name:'虹弧',goal:'最高连击',key:'comboRecord',need:5000,colors:['#fd578f','#c079ff','#55effe']},
] as const;
export const canWear=(t:TelemetryState,id:number)=>{
  const item=TRAILS[id];
  return Number.isInteger(id)&&!!item&&t[item.key]>=item.need;
};
