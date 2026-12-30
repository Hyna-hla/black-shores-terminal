import {dayMaps} from './day'
import {nightMaps} from './night'
import {expansionMaps} from './expansion'
import {fieldScreens} from './cover'
import {sectors} from '../catalog'
const all=[...dayMaps(),...nightMaps(),...expansionMaps()].map(fieldScreens)
export const maps=sectors.flatMap(s=>all.filter(m=>m.id===s.id))
export const arena=(id:string)=>maps.find(m=>m.id===id)??maps[0]

