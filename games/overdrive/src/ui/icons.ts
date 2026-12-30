import type {Mode} from '../operations'
import type {Arena} from '../maps/schema'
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
