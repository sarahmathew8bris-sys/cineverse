export default async function handler(req, res) {
  const token = process.env.TMDB_TOKEN;
  if (!token) return res.status(500).json({ error: 'TMDB_TOKEN is not set' });
  const path = [].concat(req.query.path ?? []).join('/');
  if (!/^(search\/(movie|tv)|(movie|tv)\/\d+)$/.test(path)) return res.status(404).json({ error: 'Not found' });
  const q = req.query.query ? `?query=${encodeURIComponent(req.query.query)}` : '';
  const r = await fetch(`https://api.themoviedb.org/3/${path}${q}`, { headers: { Authorization: `Bearer ${token}` } });
  res.status(r.status).json(await r.json());
}
