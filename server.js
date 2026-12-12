const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const MAX_PEOPLE = 4, ROUNDS = 4;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = path.join(PUB, path.normalize(p));
  if (!f.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
    res.end(d);
  });
});

const rooms = new Map(); // kode -> { clients:Set, shots:[], sid, busyUntil }
const wss = new WebSocketServer({ server, maxPayload: 300 * 1024 });
const send = (ws, o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
const bcast = (r, o, except) => { for (const c of r.clients) if (c !== except) send(c, o); };
const roster = r => [...r.clients].map(c => ({ id: c.id, name: c.name }));
const uid = () => Math.random().toString(36).slice(2, 8);

wss.on('connection', ws => {
  ws.id = uid(); ws.room = null; ws.alive = true;
  ws.on('pong', () => (ws.alive = true));
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'join') {
      if (ws.room) return;
      const code = String(m.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      if (!code) return;
      let r = rooms.get(code);
      if (!r) { r = { clients: new Set(), shots: [], sid: null, busyUntil: 0 }; rooms.set(code, r); }
      if (r.clients.size >= MAX_PEOPLE) return send(ws, { t: 'full' });
      ws.name = String(m.name || 'Tamu').slice(0, 16); ws.room = r; ws.code = code;
      r.clients.add(ws);
      send(ws, { t: 'joined', id: ws.id, shots: r.shots });
      bcast(r, { t: 'roster', peers: roster(r) }); send(ws, { t: 'roster', peers: roster(r) });
      return;
    }
    const r = ws.room; if (!r) return;
    if (m.t === 'go') {
      if (Date.now() < r.busyUntil) return;
      r.busyUntil = Date.now() + ROUNDS * 4200 + 3000;
      r.sid = uid(); r.shots = [];
      const o = { t: 'go', sid: r.sid }; bcast(r, o); send(ws, o);
    } else if (m.t === 'shot') {
      if (m.sid !== r.sid || !Number.isInteger(m.k) || m.k < 0 || m.k >= ROUNDS) return;
      if (typeof m.img !== 'string' || !m.img.startsWith('data:image/jpeg;base64,') || m.img.length > 250000) return;
      r.shots = r.shots.filter(s => !(s.who === ws.id && s.k === m.k));
      const s = { k: m.k, who: ws.id, name: ws.name, img: m.img };
      r.shots.push(s); bcast(r, { t: 'shot', ...s }, ws);
    }
  });
  ws.on('close', () => {
    const r = ws.room; if (!r) return;
    r.clients.delete(ws);
    if (r.clients.size) bcast(r, { t: 'roster', peers: roster(r) });
    else setTimeout(() => { if (!r.clients.size) rooms.delete(ws.code); }, 10 * 60 * 1000);
  });
});
// jaga koneksi tetap hidup di balik proxy hosting
setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 30000);
server.listen(PORT, () => console.log('Photobooth jalan di http://localhost:' + PORT));
