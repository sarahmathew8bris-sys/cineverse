import type { Item } from './store';
export type Hit = { key:string; title:string; year:string; poster:string; load:()=>Promise<Partial<Item>> };
const img = (p?:string) => p ? `https://image.tmdb.org/t/p/w500${p}` : '';
async function get(url:string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status === 401 ? 'TMDB rejected the token. Check .env and restart.' : `Search failed (${r.status}). Try again shortly.`);
  return r.json();
}
export async function search(q:string, type:Item['type']): Promise<Hit[]> {
  if (type === 'Anime') {
    const { data } = await get(`https://api.jikan.moe/v4/anime?limit=8&q=${encodeURIComponent(q)}`);
    return data.map((a:any) => {
      const h = { title:a.title_english || a.title, year:String(a.year ?? a.aired?.prop?.from?.year ?? ''), poster:a.images?.jpg?.large_image_url ?? '' };
      return { ...h, key:String(a.mal_id), load: async () => ({ ...h, alt:a.title_japanese ?? '', overview:a.synopsis ?? '',
        genre:a.genres.map((g:any)=>g.name).join(', '), total:a.episodes ?? 0, runtime:Number(/(\d+) hr/.exec(a.duration ?? '')?.[1] ?? 0)*60 + Number(/(\d+) min/.exec(a.duration ?? '')?.[1] ?? 0) }) };
    });
  }
  const kind = type === 'Movie' ? 'movie' : 'tv';
  const { results } = await get(`/api/tmdb/search/${kind}?query=${encodeURIComponent(q)}`);
  return results.slice(0,8).map((m:any) => {
    const h = { title:m.title ?? m.name, year:(m.release_date ?? m.first_air_date ?? '').slice(0,4), poster:img(m.poster_path) };
    return { ...h, key:String(m.id), load: async () => {
      const d = await get(`/api/tmdb/${kind}/${m.id}`);
      return { ...h, alt:d.original_title ?? d.original_name ?? '', overview:d.overview, genre:d.genres.map((g:any)=>g.name).join(', '),
        total:kind==='movie' ? 1 : d.number_of_episodes ?? 0, runtime:d.runtime ?? d.episode_run_time?.[0] ?? 0 };
    } };
  });
}
