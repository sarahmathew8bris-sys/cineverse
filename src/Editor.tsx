import { useState, type ChangeEvent } from 'react';
import { Search, X } from 'lucide-react';
import { Item, TYPES, STATUSES } from './store';
import { search, Hit } from './search';
export function shrink(file:File, done:(url:string)=>void, fail:(m:string)=>void) {
  const im = new Image(), src = URL.createObjectURL(file);
  im.onload = () => { const c = document.createElement('canvas'); c.width = Math.min(400, im.width); c.height = im.height*c.width/im.width;
    c.getContext('2d')!.drawImage(im,0,0,c.width,c.height); URL.revokeObjectURL(src); done(c.toDataURL('image/jpeg',.8)); };
  im.onerror = () => fail('That file is not a readable image.'); im.src = src;
}
export function Editor({ item, onSave, onClose }:{ item:Item; onSave:(i:Item)=>string; onClose:()=>void }) {
  const [f,setF] = useState(item), [q,setQ] = useState(''), [hits,setHits] = useState<Hit[]>([]);
  const [busy,setBusy] = useState(false), [msg,setMsg] = useState('');
  const set = (p:Partial<Item>) => setF(o => ({ ...o, ...p }));
  async function run(fn:()=>Promise<void>) { setBusy(true); setMsg(''); try { await fn(); } catch(e) { setMsg((e as Error).message); } setBusy(false); }
  const find = () => q.trim() && run(async () => { const r = await search(q, f.type); setHits(r); if (!r.length) setMsg('No matches. Fill in the details by hand.'); });
  const input = (label:string, k:keyof Item, type='text') => <label className="text-sm">{label}
    <input className="field" type={type} min={0} max={k==='rating'?10:undefined} value={String(f[k])}
      onChange={e => set({ [k]: type==='number' ? Number(e.target.value) : e.target.value })}/></label>;
  const select = (k:'type'|'status', opts:readonly string[]) => <label className="text-sm capitalize">{k}
    <select className="field" value={f[k]} onChange={e => { set({ [k]:e.target.value }); setHits([]); }}>{opts.map(o=><option key={o}>{o}</option>)}</select></label>;
  return <div className="fixed inset-0 z-20 bg-[#4a355788] backdrop-blur-sm overflow-y-auto p-3">
    <form className="card modal max-w-2xl mx-auto my-4 p-6 grid sm:grid-cols-2 gap-3" onSubmit={e => { e.preventDefault(); const err = onSave(f); setMsg(err); }}>
      <div className="sm:col-span-2 flex justify-between"><h2 className="text-2xl">{item.title ? 'Edit title ✎' : 'Add to your journal ♡'}</h2><button type="button" aria-label="Close" onClick={onClose}><X/></button></div>
      {select('type',TYPES)}{select('status',STATUSES)}
      <div className="sm:col-span-2 flex gap-2"><input className="field" placeholder="Search for a poster and details" value={q} onChange={e=>setQ(e.target.value)}
        onKeyDown={e => { if (e.key==='Enter') { e.preventDefault(); find(); } }}/><button type="button" className="btn" disabled={busy} onClick={find}><Search size={16}/>{busy?'Loading':'Search'}</button></div>
      {msg && <p role="alert" className="sm:col-span-2 accent">{msg}</p>}
      <div className="sm:col-span-2 flex gap-2 overflow-x-auto">{hits.map(h => <button type="button" key={h.key} className="w-24 shrink-0 text-xs text-left"
        onClick={() => run(async () => { set(await h.load()); setHits([]); })}>{h.poster && <img src={h.poster} alt="" className="rounded-lg"/>}{h.title} {h.year}</button>)}</div>
      {input('Title','title')}{input('Alternative title','alt')}{input('Genres (comma separated)','genre')}{input('Release year','year','number')}
      {input('My rating (1-10)','rating','number')}{input('Current episode or season','current','number')}{input('Total episodes or seasons','total','number')}{input('Minutes per episode or movie','runtime','number')}
      {input('Date started','started','date')}{input('Date completed','completed','date')}
      {input('Poster image URL','poster')}<label className="text-sm">Or upload a poster<input className="field" type="file" accept="image/*"
        onChange={(e:ChangeEvent<HTMLInputElement>) => { const x=e.target.files?.[0]; if (x) shrink(x, poster=>set({poster}), setMsg); }}/></label>
      {(['overview','notes'] as const).map(k => <label key={k} className="text-sm sm:col-span-2 capitalize">{k}<textarea className="field" value={f[k]} onChange={e=>set({[k]:e.target.value})}/></label>)}
      <label><input type="checkbox" checked={f.fav} onChange={e=>set({fav:e.target.checked})}/> Favourite</label>
      <button className="btn primary justify-center" disabled={busy || !f.title.trim()}>Save title</button>
    </form></div>;
}
