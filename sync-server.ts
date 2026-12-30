import fs from 'node:fs';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Plugin, Connect } from 'vite';
type User = { salt:string; hash:string; tokens:string[]; rev:number; data:unknown };
const FILE = '.data/sync.json';
const load = (): Record<string,User> => fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE,'utf8')) : {};
const store = (db:object) => { fs.mkdirSync('.data',{recursive:true}); fs.writeFileSync(FILE+'.tmp',JSON.stringify(db)); fs.renameSync(FILE+'.tmp',FILE); };
const handler: Connect.NextHandleFunction = (req,res,next) => {
  if (!req.url?.startsWith('/api/sync/')) return next();
  const send = (code:number, body:unknown) => { res.statusCode=code; res.setHeader('Content-Type','application/json'); res.end(JSON.stringify(body)); };
  const chunks:Buffer[] = []; let size = 0;
  req.on('data', c => { size += c.length; if (size > 15e6) req.destroy(); else chunks.push(c); });
  req.on('end', () => { try {
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}, db = load();
    if (req.url === '/api/sync/login' && req.method === 'POST') {
      const name = 'u:'+String(body.name), pw = String(body.password);
      let u = db[name];
      if (!u) { if (pw.length < 8) return send(400,{}); const salt = randomBytes(16).toString('hex'); u = db[name] = { salt, hash:scryptSync(pw,salt,32).toString('hex'), tokens:[], rev:0, data:null }; }
      else if (!timingSafeEqual(scryptSync(pw,u.salt,32), Buffer.from(u.hash,'hex'))) return send(401,{});
      const token = randomBytes(24).toString('hex'); u.tokens = [...u.tokens.slice(-9), token]; store(db); return send(200,{token});
    }
    const token = req.headers.authorization?.slice(7) ?? '', u = Object.values(db).find(x => x.tokens.includes(token));
    if (!u) return send(401,{});
    if (req.method === 'PUT') { if (body.rev !== u.rev) return send(409,{}); u.data = body.data; u.rev++; store(db); }
    send(200,{ rev:u.rev, data: req.method === 'GET' ? u.data : undefined });
  } catch { send(400,{}); } });
};
export default (): Plugin => ({ name:'cv-sync', configureServer: s => { s.middlewares.use(handler); }, configurePreviewServer: s => { s.middlewares.use(handler); } });
