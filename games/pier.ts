// Shared type for the sandbox adapter. Development servers still use their own storage.
export type Hooks = { save:()=>void; stop:(v:boolean)=>void; options:()=>void };
type Port = { paused:boolean; soundOn:boolean; juiceOn:boolean;
  progress:(action:'hand'|'drop'|'skill'|'assist'|'kill'|'head')=>void;
  entered:()=>void; pause:()=>void; back:()=>void; expand:(value:boolean)=>void;
  connect:(hooks:Hooks)=>void; store:Pick<Storage,'setItem'|'getItem'|'removeItem'> };
export const pier=(globalThis as typeof globalThis & {blackShoresPier?:Port}).blackShoresPier;
export function storage(){return pier?.store ?? globalThis.localStorage}
