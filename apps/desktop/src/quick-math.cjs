'use strict';
// Parse the small calculator grammar directly. User input is never evaluated as code.
function calculate(raw) {
  const text=String(raw).normalize('NFKC').replace(/[×xX]/g,'*').replace(/÷/g,'/').replace(/−/g,'-').replace(/=$/,'').trim();
  if(!text || text.length>140 || /[^\d+\-*/().%\s]/.test(text)) return null;
  const tokens=text.match(/\d+(?:\.\d*)?|\.\d+|[()+*/%\-]/g);
  if(!tokens || tokens.join('')!==text.replace(/\s/g,''))return null;
  let i=0;
  function atom(){
    const t=tokens[i++];
    if(t==='+'||t==='-')return (t==='-'?-1:1)*atom();
    let n;
    if(t==='('){n=sum();if(tokens[i++]!==')')throw Error()}
    else if(/^(?:\d|\.)/.test(t))n=Number(t);else throw Error();
    if(tokens[i]==='%'){i++;n/=100}
    return n;
  }
  function product(){let n=atom();while(['*','/'].includes(tokens[i])){const t=tokens[i++],b=atom();n=t==='*'?n*b:n/b}return n}
  function sum(){let n=product();while(['+','-'].includes(tokens[i])){const t=tokens[i++],b=product();n=t==='+'?n+b:n-b}return n}
  try{const n=sum();return i===tokens.length&&Number.isFinite(n)?Number(n.toPrecision(13)):null}catch{return null}
}
const units=new Map();
function group(type,rows){for(const [names,k,offset=0] of rows){const [label,...aliases]=names.split(' ');for(const key of [label,...aliases]) units.set(key.toLowerCase(),{label,k,offset,type})}}
group('length',[['mm 毫米',.001],['cm 厘米',.01],['m 米',1],['km 公里 千米',1000],['in 英寸 寸',.0254],['ft 英尺',.3048],['mi 英里',1609.344]]);
group('mass',[['mg 毫克',.001],['g 克',1],['kg 千克 公斤',1000],['斤',500],['lb 磅',453.59237],['t 吨',1000000]]);
group('time',[['ms 毫秒',.001],['s 秒',1],['min 分钟 分',60],['h 小时 时',3600],['d 天 日',86400]]);
group('bytes',[['B 字节',1],['KB KiB',1024],['MB MiB',1024**2],['GB GiB',1024**3],['TB TiB',1024**4]]);
group('temperature',[['°C c 摄氏度',1],['°F f 华氏度',5/9,-32*5/9],['K 开尔文',1,-273.15]]);
group('volume',[['ml 毫升',.001],['L 升',1],['m³ 立方米 m3',1000]]);
function convert(value) {
  const m=String(value).normalize('NFKC').trim().toLowerCase().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*([^\s=→]+?)\s*(?:转成|换成|转|到|to|in|=|→|\s)\s*(\S+)$/);
  if(!m)return null;
  const a=units.get(m[2]), b=units.get(m[3]);
  if(!a||!b||a.type!==b.type)return null;
  const n=(Number(m[1])*a.k+a.offset-b.offset)/b.k;
  if(!Number.isFinite(n))return null;
  return Number(n.toPrecision(12))+' '+b.label;
}
module.exports={calculate,convert};
