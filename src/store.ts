export const TYPES = ['Anime','Movie','TV Show','Web Series'] as const;
export const STATUSES = ['Plan to Watch','Currently Watching','Completed','On Hold','Dropped'] as const;
export type Item = { id:string; title:string; alt:string; type:typeof TYPES[number]; status:typeof STATUSES[number];
  genre:string; year:string; rating:number; current:number; total:number; runtime:number; started:string; completed:string;
  notes:string; overview:string; poster:string; fav:boolean; added:number; log:string[]; updated?:number };
export const day = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
export const blank = (): Item => ({ id:Date.now().toString(36)+Math.random().toString(36).slice(2), title:'', alt:'', type:'Movie', status:'Plan to Watch', genre:'', year:'',
  rating:0, current:0, total:0, runtime:0, started:'', completed:'', notes:'', overview:'', poster:'', fav:false, added:Date.now(), log:[] });
/** Applies status rules and records watch activity. Swap the storage calls for an API to add a database. */
export function normalise(n: Item, old?: Item): Item {
  const i = { ...n, log:[...n.log], updated:Date.now() };
  if (i.total) i.current = Math.min(i.current, i.total);
  const done = i.status === 'Completed' && old?.status !== 'Completed';
  if (done) { i.completed ||= day(); if (i.total) i.current = i.total; }
  if (i.status === 'Currently Watching') i.started ||= day();
  if ((done || i.current > (old?.current ?? i.current)) && !i.log.includes(day())) i.log.push(day());
  return i;
}
export const same = (a:Item,b:Item) => a.id!==b.id && a.type===b.type && a.year===b.year && a.title.trim().toLowerCase()===b.title.trim().toLowerCase();
