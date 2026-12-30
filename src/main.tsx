import { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { LayoutDashboard, Library, Sparkles, Film, Tv, Bookmark, Heart, BarChart3, CalendarDays, Settings, Plus, Pencil, Trash2, LogOut } from 'lucide-react';
import { Item, STATUSES, blank, normalise, same, day } from './store';
import { Editor, shrink } from './Editor';
import { useSync, serverLogin, signOut } from './sync';
import './index.css';

const NAV = [['Dashboard',LayoutDashboard],['My Collection',Library],['Anime',Sparkles],['Movies',Film],['TV Shows & Series',Tv],['Watchlist',Bookmark],['Favourites',Heart],['Statistics',BarChart3],['Calendar',CalendarDays],['Settings',Settings]] as const;
const read = <T,>(k:string, d:T):T => { try { return JSON.parse(localStorage.getItem(k)!) ?? d; } catch { return d; } };
const hash = async (s:string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))).join('.');

function Login({ done }:{ done:(u:string)=>void }) {
  const [u,setU]=useState(''), [p,setP]=useState(''), [err,setErr]=useState('');
  async function go(e:FormEvent) { e.preventDefault(); const users = read<Record<string,string>>('cv:users',{}), name=u.trim().toLowerCase(), h=crypto.subtle ? await hash(name+p) : '';
    if (h && users[name] && users[name]!==h) return setErr('Wrong password for this profile.');
    try { await serverLogin(name,p); } catch(x) { if ((x as Error).message==='denied') return setErr('Wrong password for this profile.'); if (!h) return setErr('Cannot reach the sync server.'); }
    localStorage.setItem('cv:users', JSON.stringify({...users,[name]:h})); sessionStorage.setItem('cv:me',name); done(name); }
  return <form onSubmit={go} className="card tape max-w-sm mx-auto mt-16 p-8 grid gap-3 text-center"><div className="text-5xl" aria-hidden>🎀🎬</div><h1 className="text-4xl">CINEVERSE</h1><p>Your little film and anime journal. Sign in, or pick a new name to start one.</p>
    <input className="field" placeholder="Name" required value={u} onChange={e=>setU(e.target.value)}/><input className="field" type="password" placeholder="Password (8+ characters for sync)" minLength={4} required value={p} onChange={e=>setP(e.target.value)}/>
    {err && <p role="alert" className="text-rose-400">{err}</p>}<button className="btn primary justify-center">Continue</button></form>;
}

function App({ user, logout }:{ user:string; logout:()=>void }) {
  const key = `cv:data:${user}`;
  const [items,setItems] = useState<Item[]>(()=>read(key,[]));
  const [prefs,setPrefs] = useState(()=>read(key+':prefs',{ name:user, avatar:'', light:false }));
  const [page,setPage] = useState(()=>decodeURIComponent(location.hash.slice(1)) || 'Dashboard');
  const [edit,setEdit] = useState<Item|null>(null), [openId,setOpen] = useState(''), [note,setNote] = useState('');
  const [q,setQ]=useState(''), [type,setType]=useState('All'), [status,setStatus]=useState('All'), [sort,setSort]=useState('Recently Added');
  const [month,setMonth] = useState(day().slice(0,7));
  const [hero] = useState(Math.random);
  useEffect(()=>{ try { localStorage.setItem(key,JSON.stringify(items)); localStorage.setItem(key+':prefs',JSON.stringify(prefs)); } catch { setNote('Browser storage is full. Export a backup and use smaller posters.'); } },[items,prefs]);
  const sync = useSync(user, items, prefs, setItems, setPrefs);
  useEffect(()=>{ document.documentElement.classList.toggle('night',!!(prefs as {night?:boolean}).night); },[prefs]);
  

  const put = (n:Item) => setItems(all => all.some(x=>x.id===n.id) ? all.map(x=>x.id===n.id?normalise(n,x):x) : [...all,normalise(n)]);
  const save = (n:Item) => { if (items.some(x=>same(x,n))) return 'This title is already in your collection.'; if (n.rating<0||n.rating>10) return 'Rating must be from 1 to 10.'; put(n); setEdit(null); return ''; };
  const nav = (p:string) => { setPage(p); location.hash=p; setOpen(''); setQ(''); setType('All'); setStatus('All'); };

  const Card = (i:Item) => <article key={i.id} className="card tape poster p-2 hover:-translate-y-1 hover:rotate-1 transition">
    <button className="block w-full text-left" onClick={()=>setOpen(i.id)}>{i.poster ? <img src={i.poster} alt="" className="aspect-[2/3] w-full object-cover rounded-2xl"/> : <div className="aspect-[2/3] grid place-items-center p-3 text-center rounded-2xl bg-gradient-to-br from-pink-200/60 to-violet-200/60">{i.title}</div>}
      <div className="p-3"><b className="block truncate">{i.title}</b><small>{i.type} · {i.rating ? `★ ${i.rating}/10` : 'Unrated'}<br/>{i.status}</small></div></button>
    {i.status==='Currently Watching' && i.type!=='Movie' && <div className="px-3 pb-3 text-xs">Episode {i.current} / {i.total||'?'} {i.total>0 && `(${Math.round(i.current/i.total*100)}%)`}
      <progress className="w-full accent-violet-500" value={i.current} max={i.total||1}/><button className="btn" onClick={()=>put({...i,current:i.current+1, status:i.total && i.current+1>=i.total?'Completed':i.status})}>+1 episode</button></div>}
    {page==='Watchlist' && <div className="p-3 pt-0 flex flex-wrap gap-2 text-xs"><button className="btn primary" onClick={()=>put({...i,status:'Currently Watching'})}>Start watching</button><button className="btn" onClick={()=>setEdit(i)}>Edit</button>
      <button className="btn" onClick={()=>confirm(`Remove ${i.title}?`) && setItems(items.filter(x=>x.id!==i.id))}>Remove</button></div>}
  </article>;
  const Grid = ({list}:{list:Item[]}) => list.length ? <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">{list.map(Card)}</div> : <p className="card p-10 text-center"><span className="block text-4xl" aria-hidden>🍿</span>Nothing here yet. Use “Add title” or change your filters.</p>;
  const Section = (t:string, list:Item[]) => <section className="grid gap-3"><h2 className="text-xl">{t}</h2><Grid list={list}/></section>;
  const Stats = (pairs:[string,string|number][]) => <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{pairs.map(([l,v])=><div key={l} className="card p-4"><b className="text-3xl accent">{v}</b><div>{l}</div></div>)}</div>;
  const Bars = (t:string, data:[string,number][]) => <div className="card p-4"><h2 className="text-xl mb-2">{t}</h2>{data.length ? data.map(([l,v])=><div key={l} className="flex gap-2 items-center text-sm"><span className="w-28">{l}</span><div className="h-3 rounded bg-gradient-to-r from-pink-300 to-violet-300" style={{width:`${v/Math.max(1,...data.map(d=>d[1]))*60}%`}}/>{v}</div>) : 'No data yet.'}</div>;

  const done = items.filter(i=>i.status==='Completed'), series = (i:Item)=>i.type==='TV Show'||i.type==='Web Series';
  const count = (s:string)=>items.filter(i=>i.status===s).length;
  const recent = [...items].sort((a,b)=>b.added-a.added), watching = items.filter(i=>i.status==='Currently Watching');
  const active = new Set(items.flatMap(i=>i.log));
  let streak=0; const d=new Date(); if (!active.has(day(d))) d.setDate(d.getDate()-1); while (active.has(day(d))) { streak++; d.setDate(d.getDate()-1); }
  const tally = (keys:string[]) => Object.entries(keys.reduce<Record<string,number>>((m,k)=>(m[k]=(m[k]||0)+1,m),{}));

  let body;
  const open = items.find(i=>i.id===openId);
  if (open) body = <div className="card tape p-6 flex flex-col md:flex-row gap-6">{open.poster && <img src={open.poster} alt="" className="w-64 max-w-full rounded-2xl self-center md:self-start border-8 border-white shadow-xl"/>}
    <div className="grid gap-2 content-start"><h1 className="text-4xl">{open.title}</h1><p>{open.alt}</p><p>{open.overview || 'No overview.'}</p>
      {([['Type',open.type],['Year',open.year],['Genre',open.genre],['My rating',open.rating||'Unrated'],['Status',open.status],['Progress',`${open.current} / ${open.total||'?'}`],['Started',open.started],['Completed',open.completed],['Notes',open.notes]]).map(([l,v])=><p key={l}><b>{l}:</b> {v||'Not set'}</p>)}
      <div className="flex flex-wrap gap-2"><button className="btn" onClick={()=>setOpen('')}>Back</button><button className="btn" onClick={()=>setEdit(open)}><Pencil size={16}/>Edit</button>
        <button className="btn" onClick={()=>put({...open,fav:!open.fav})}><Heart size={16} fill={open.fav?'currentColor':'none'}/>{open.fav?'Unfavourite':'Favourite'}</button>
        <button className="btn text-rose-400" onClick={()=>{ if (confirm(`Delete ${open.title}?`)) { setItems(items.filter(x=>x.id!==open.id)); setOpen(''); } }}><Trash2 size={16}/>Delete</button></div></div></div>;
  else if (page==='Dashboard') { const h = items[Math.floor(hero*items.length)];
    body = <><div className="hero flex flex-col-reverse sm:flex-row items-center justify-between gap-6 p-6 sm:p-10">
      <div className="grid gap-3 justify-items-start"><p>Hi {prefs.name} ♡ {h?'tonight’s pick from your shelf':'welcome to your journal'}</p><h1 className="text-4xl sm:text-5xl">{h?.title ?? 'Add your first favourite story'}</h1>{h && <button className="btn primary" onClick={()=>setOpen(h.id)}>View details</button>}</div>
      {h?.poster ? <img src={h.poster} alt="" className="w-40 rounded-2xl rotate-3 border-8 border-white shadow-xl"/> : <div className="text-7xl" aria-hidden>🎞️</div>}</div>
      {Stats([['Total titles',items.length],['Movies watched',done.filter(i=>i.type==='Movie').length],['Anime completed',done.filter(i=>i.type==='Anime').length],['Series completed',done.filter(series).length],['Watching',watching.length],['Plan to watch',count('Plan to Watch')]])}
      {Section('Continue watching',watching)}{Section('Recently added',recent.slice(0,5))}{Section('Recently completed',[...done].sort((a,b)=>b.completed.localeCompare(a.completed)).slice(0,5))}{Section('Favourites',items.filter(i=>i.fav).slice(0,5))}</>; }
  else if (page==='Statistics') { const rated=items.filter(i=>i.rating);
    body = <>{Stats([['Titles watched',done.length],['Anime completed',done.filter(i=>i.type==='Anime').length],['Movies watched',done.filter(i=>i.type==='Movie').length],['Series completed',done.filter(series).length],['Episodes watched',items.filter(i=>i.type!=='Movie').reduce((s,i)=>s+i.current,0)],['Hours watched',Math.round(items.reduce((s,i)=>s+i.current*i.runtime,0)/60)],['Average rating',rated.length?(rated.reduce((s,i)=>s+i.rating,0)/rated.length).toFixed(1):'–']])}
      {Bars('Favourite genres',tally(items.flatMap(i=>i.genre.split(',').map(g=>g.trim()).filter(Boolean))).sort((a,b)=>b[1]-a[1]).slice(0,6))}
      {Bars('Active days by month',tally([...active].map(x=>x.slice(0,7))).sort().slice(-12))}{Section('Highest rated',[...rated].sort((a,b)=>b.rating-a.rating).slice(0,5))}</>; }
  else if (page==='Calendar') { const [y,m]=month.split('-').map(Number), week=day(new Date(Date.now()-6*864e5));
    body = <>{Stats([['Watched today',items.filter(i=>i.log.includes(day())).length],['Completed in last 7 days',done.filter(i=>i.completed>=week).length],['Movies this month',done.filter(i=>i.type==='Movie'&&i.completed.startsWith(day().slice(0,7))).length],['Day streak',streak],['Most active month',tally([...active].map(x=>x.slice(0,7))).sort((a,b)=>b[1]-a[1])[0]?.[0]??'–']])}
      <input type="month" className="field" value={month} onChange={e=>e.target.value&&setMonth(e.target.value)}/>
      <div className="grid grid-cols-7 gap-1">{Array.from({length:new Date(y,m,0).getDate()},(_,n)=>{ const k=`${month}-${String(n+1).padStart(2,'0')}`; return <div key={k} className={`card min-h-16 p-1 text-xs ${active.has(k)?'!bg-pink-200/50':''}`}>{n+1}{active.has(k)&&<span aria-hidden> 🌸</span>}{items.filter(i=>i.log.includes(k)).map(i=><button key={i.id} className="block truncate w-full accent" onClick={()=>setOpen(i.id)}>{i.title}</button>)}</div>; })}</div></>; }
  else if (page==='Settings') body = <div className="card tape p-6 grid gap-4 max-w-lg">
    <div className="text-center">{prefs.avatar?<img src={prefs.avatar} alt="" className="size-24 rounded-full object-cover mx-auto ring-4 ring-pink-200"/>:<div className="text-6xl" aria-hidden>🌷</div>}<h2 className="text-2xl">{prefs.name}</h2></div>
    <label>Profile name<input className="field" value={prefs.name} onChange={e=>setPrefs({...prefs,name:e.target.value})}/></label>
    <label>Avatar<input type="file" accept="image/*" className="field" onChange={e=>{ const f=e.target.files?.[0]; if(f) shrink(f,avatar=>setPrefs({...prefs,avatar}),setNote); }}/></label>
    <button className="btn" onClick={()=>setPrefs({...prefs,night:!(prefs as {night?:boolean}).night} as typeof prefs)}>Use {(prefs as {night?:boolean}).night?'daydream':'night'} theme</button>
    <button className="btn" onClick={()=>{ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(items)],{type:'application/json'})); a.download='cineverse-backup.json'; a.click(); }}>Export data</button>
    <label>Import backup<input type="file" accept=".json" className="field" onChange={async e=>{ const f=e.target.files?.[0]; e.target.value=''; if(!f) return;
      try { const data=JSON.parse(await f.text()); if(!Array.isArray(data)||!data.every(x=>typeof x?.title==='string')) throw 0;
        const out=[...items]; for (const x of data) { const n={...blank(),...x}; if(!out.some(o=>o.id===n.id||same(o,n))) out.push(n); }
        setNote(`Imported ${out.length-items.length} new titles.`); setItems(out); } catch { setNote('That is not a CINEVERSE backup.'); } }}/></label>
    <p className="text-sm">Sync: {sync}</p>
    <button className="btn text-rose-400" onClick={()=>confirm('Delete every title in this profile?')&&setItems([])}>Clear all data</button></div>;
  else {
    let list = items.filter(i => page==='Anime'?i.type==='Anime':page==='Movies'?i.type==='Movie':page==='TV Shows & Series'?series(i):page==='Watchlist'?i.status==='Plan to Watch':page==='Favourites'?i.fav:true)
      .filter(i=>(type==='All'||i.type===type)&&(status==='All'||i.status===status)&&`${i.title} ${i.alt}`.toLowerCase().includes(q.toLowerCase()));
    list = list.sort((a,b)=>sort==='Alphabetical'?a.title.localeCompare(b.title):sort==='Highest Rated'?b.rating-a.rating:sort==='Lowest Rated'?(a.rating||11)-(b.rating||11):sort==='Release Year'?Number(b.year)-Number(a.year):b.added-a.added);
    const pick=(v:string,set:(s:string)=>void,o:readonly string[])=><select aria-label={o[0]} className="field !w-auto" value={v} onChange={e=>set(e.target.value)}>{o.map(x=><option key={x}>{x}</option>)}</select>;
    body = <><div className="flex flex-wrap gap-2"><input className="field !w-56" placeholder="Search my titles" value={q} onChange={e=>setQ(e.target.value)}/>
      {page==='My Collection'&&pick(type,setType,['All','Anime','Movie','TV Show','Web Series'])}{page!=='Watchlist'&&pick(status,setStatus,['All',...STATUSES])}{pick(sort,setSort,['Recently Added','Alphabetical','Highest Rated','Lowest Rated','Release Year'])}</div><Grid list={list}/></>;
  }
  return <div className="md:flex min-h-screen">
    <nav className="side md:w-60 md:h-screen sticky top-0 z-10 flex md:flex-col gap-1 p-3 overflow-auto shrink-0"><h1 className="text-2xl p-2 whitespace-nowrap">🎀 CINEVERSE</h1>
      {NAV.map(([n,I])=><button key={n} onClick={()=>nav(n)} className={`btn !border-0 !shadow-none shrink-0 whitespace-nowrap ${page===n?'primary':''}`}><I size={17}/>{n}</button>)}<button className="btn" onClick={logout}><LogOut size={17}/>Sign out</button></nav>
    <main className="flex-1 p-4 md:p-8 grid gap-6 content-start min-w-0"><header className="flex justify-between items-center gap-3">
      <div className="flex items-center gap-3">{prefs.avatar&&<img src={prefs.avatar} alt="" className="size-10 rounded-full object-cover"/>}<h2 className="text-2xl">{page}</h2></div><button className="btn primary" onClick={()=>setEdit(blank())}><Plus size={18}/>Add title</button></header>
      {note&&<button className="card p-3 text-left" onClick={()=>setNote('')}>{note} (dismiss)</button>}{body}</main>
    {edit&&<Editor item={edit} onSave={save} onClose={()=>setEdit(null)}/>}</div>;
}
function Root() { const [u,setU]=useState(sessionStorage.getItem('cv:me')); return u ? <App user={u} logout={()=>{signOut();sessionStorage.removeItem('cv:me');setU(null);}}/> : <Login done={setU}/>; }
createRoot(document.getElementById('root')!).render(<Root/>);
