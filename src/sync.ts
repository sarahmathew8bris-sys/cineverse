import { useEffect, useRef, useState } from 'react';
import { Item, same } from './store';
const TOKEN = 'cv:token';
export const signOut = () => sessionStorage.removeItem(TOKEN);
export async function serverLogin(name:string, password:string) {
  signOut();
  const r = await fetch('/api/sync/login',{ method:'POST', body:JSON.stringify({name,password}) });
  if (r.status === 401) throw new Error('denied');
  if (r.ok) sessionStorage.setItem(TOKEN,(await r.json()).token);
}
export function useSync<P>(user:string, items:Item[], prefs:P, setItems:(i:Item[])=>void, setPrefs:(p:P)=>void) {
  const key = `cv:sync:${user}`;
  const [status,setStatus] = useState('Off. Sign out and back in with an 8+ character password while the server is running.');
  const [tick,setTick] = useState(0);
  const now = JSON.stringify({items,prefs});
  const meta = useRef<{rev:number;dirty:boolean}>(JSON.parse(localStorage.getItem(key) || '{"rev":-1,"dirty":true}'));
  const synced = useRef(meta.current.dirty ? '' : now), latest = useRef(now), busy = useRef(false);
  latest.current = now;
  const remember = () => { try { localStorage.setItem(key,JSON.stringify(meta.current)); } catch { /* full storage: resync next visit */ } };
  async function run() {
    const token = sessionStorage.getItem(TOKEN);
    if (!token || busy.current) return;
    busy.current = true;
    try {
      const headers = { Authorization:`Bearer ${token}` };
      const res = await fetch('/api/sync/data',{headers});
      if (!res.ok) throw 0;
      const remote = await res.json();
      let out = latest.current;
      meta.current.dirty = out !== synced.current;
      if (remote.data && remote.rev !== meta.current.rev) {
        let next = remote.data as {items:Item[];prefs:P};
        const mine = JSON.parse(out) as typeof next;
        // Both sides changed, or first sync of an existing library: keep titles from both.
        if (meta.current.dirty && mine.items.length) next = { prefs: next.prefs, items: [...mine.items, ...next.items.filter(r => !mine.items.some(m => m.id===r.id || same(m,r)))] };
        setItems(next.items); setPrefs(next.prefs);
        out = JSON.stringify(next);
        meta.current = { rev:remote.rev, dirty: out !== JSON.stringify(remote.data) };
        synced.current = meta.current.dirty ? '' : out;
        latest.current = out;
      }
      if (meta.current.dirty || !remote.data) {
        const put = await fetch('/api/sync/data',{ method:'PUT', headers, body:`{"rev":${remote.rev},"data":${out}}` });
        if (!put.ok) throw 0;
        meta.current = { rev:(await put.json()).rev, dirty:false }; synced.current = out;
      }
      remember(); setStatus('On. Last synced '+new Date().toLocaleTimeString());
    } catch { setStatus('Could not sync. Changes stay on this device and will be retried.'); }
    busy.current = false;
  }
  useEffect(() => { if (now !== synced.current) { meta.current.dirty = true; remember(); } const t = setTimeout(run,800); return () => clearTimeout(t); },[now,tick]);
  useEffect(() => { const again = () => setTick(t => t+1); const t = setInterval(again,15000); addEventListener('focus',again); return () => { clearInterval(t); removeEventListener('focus',again); }; },[]);
  return status;
}
