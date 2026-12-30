import type {Mode} from '../operations'
import type {Arena} from '../maps/schema'
import type {WeaponId} from '../catalog'
const profiles:Record<WeaponId,string>={
 pistol:'M34 6h4V4h3v2h25V4h4v2h3v9H56v6H45l-2 8H33l5-14h-4Zm14 9-1 4h6v-4Z',
 smg:'M5 12h20V9h8V5h10v4h35v3h11v5H66l-3 4H51l1 9H42l-1-10h-7l-4 8h-8l4-11H13l-5 4H5Z',
 rifle:'M3 9h23l3 2h5V6h12v4h13l4-2h15v4h11v-2h7v6H79v2H56l3 10-9 2-4-11H34l-3 9h-7l3-11H14l-9 6H3Z',
 shotgun:'M3 9h17l6 3h13V9h51V7h3v2h4v5H81v4H70v2H46v-3H33l-4 4h-5l-3-4L5 24H3Z',
 burst:'M4 9h34l4-5h13l4 5h19v3h16v5H67l-5 3H44l-2 8h-8l2-9H25l-3 10h-8l2-11H8v4H4Zm41 0h10l-2-3h-6Z',
 rail:'M1 10h19l5 2h6v-2h4V7h-6V3h21V1h5v7H43v2h19v2h25V9h11v8H80v-2H58v3H46v7H36v-7h-9l-3 8h-6l3-10h-9l-9 5H1Z',
 lmg:'M2 10h19l7 2V7h7V4h11v4h25v3h19v-2h8v7H78l6 10h-3l-8-10H60v3h-4v11H35V19h-6l-3 8h-7l2-10H12L3 22H2Z',
 cannon:'M2 10h23V8h10V5h-5V2h22V1h4v6H42v2h26v3h20v-2h9v6H67v2H48l2 8h-9l-3-8H28l-3 9h-7l3-11H11l-7 5H2Z'
}
export const silhouette=(id:WeaponId)=>`<svg viewBox="0 0 100 32" fill="currentColor" fill-rule="evenodd"><path d="${profiles[id]}"/></svg>`
const paths:Record<Mode,string>={
 campaign:'M5 29V4m1 1c8-6 13 5 21 0v14c-8 5-13-6-21 0M13 11l3 3 5-5',
 relay:'M5 23V11l5-5 5 5v12H5Zm0-4h10m2 6h11V13l-5-5-4 4m0 9h9M10 6V3m13 5V5',
 siege:'M4 10 16 3l12 7-12 7L4 10Zm0 6 12 7 12-7M4 22l12 7 12-7M16 10v1',
 duel:'M4 28 27 5m0 0-1 7m1-7-7 1M5 24l3 3m8-6 7 7 4-4-7-7M10 15 4 9l-1-6 6 1 6 6m4 12 3-3',
 clash:'M16 3 28 10v12L16 29 4 22V10ZM16 3v8m0 10v8M4 10l7 4m10 4 7 4M4 22l7-4m10-4 7-4M16 10l5 3v6l-5 3-5-3v-6Z',
 guard:'M16 3 27 7v9q-1 9-11 13Q6 25 5 16V7ZM16 10v12m-6-6h12',
 endless:'M16 16C21 8 23 8 25 9c7 3 4 15-2 14S12 9 8 9c-8 0-8 14 0 14 3 0 5-3 8-7Z',
 range:'M16 2v8m0 12v8M2 16h8m12 0h8M27 16a11 11 0 1 1-22 0 11 11 0 1 1 22 0ZM18 16a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z'
}
export const icon=(id:Mode)=>`<svg class="mode-glyph" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`
export function chart(m:Arena,mode:Mode){
 const [w,d]=m.size
 const glyph=(x:number,z:number,c:string,r:number)=>`<circle cx="${x}" cy="${z}" r="${r}" fill="${c}"/>`
 return `<svg class="map-chart" aria-hidden="true" viewBox="${-w/2-1} ${-d/2-1} ${w+2} ${d+2}" fill="none"><rect x="${-w/2}" y="${-d/2}" width="${w}" height="${d}" stroke="currentColor" opacity=".42" stroke-width=".45"/>
 ${m.blocks.map(b=>`<rect x="${b.x-b.w/2}" y="${b.z-b.d/2}" width="${b.w}" height="${b.d}" fill="currentColor" opacity="${b.dir?.25:b.h>2?.83:.46}"/>`).join('')}
 ${mode==='guard'||mode==='campaign'?m.sites.map(([x,z])=>glyph(x,z,'#6df5ff',1.85)).join(''):glyph(...m.b[0],'#ff925e',1.35)}
 ${(m.pads??[]).map(([x,z])=>glyph(x,z,'#ffcb62',.85)).join('')}
 ${['clash','siege','relay'].includes(mode)?m.pickups.map(([x,z],i)=>glyph(x,z,i%2?'#ffb83d':'#5cffe2',1.06)).join(''):''}
 ${(m.gates??[]).flat().map(([x,z])=>glyph(x,z,'#4dfff5',.98)).join('')}
 ${glyph(...m.a[0],'#d4ff36',1.48)}</svg>`
}
