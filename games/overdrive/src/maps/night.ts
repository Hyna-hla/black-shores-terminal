import type { Arena } from './schema'
import { nightMarket } from './nightMarket'
import { nightOrbit } from './nightOrbit'
import { nightAbyss } from './nightAbyss'
import { nightForge } from './nightForge'

/** Hand-authored night, orbital, deep-sea and industrial arenas. */
export function nightMaps():Arena[] {
  return [nightMarket(),nightOrbit(),nightAbyss(),nightForge()]
}
