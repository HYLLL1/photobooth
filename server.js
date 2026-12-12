const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000;
const MAX_PEOPLE = 5;
// index.html boleh ada di folder utama atau di folder public
const page = () => [path.join(__dirname, 'index.html'), path.join(__dirname, 'public', 'index.html')].find(f => fs.existsSync(f));

const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  if (p !== '/' && p !== '/index.html') { res.writeHead(404); return res.end('Not found'); }
  const f = page();
  if (!f) { res.writeHead(500); return res.end('index.html tidak ditemukan'); }
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(500); return res.end('Gagal membaca halaman'); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(d);
  });
});

const rooms = new Map();
const wss = new WebSocketServer({ server, maxPayload: 350 * 1024 });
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
      if (!r) { r = { clients: new Set(), shots: [], sid: null, n: 4, t: 3, busyUntil: 0 }; rooms.set(code, r); }
      if (r.clients.size >= MAX_PEOPLE) return send(ws, { t: 'full' });
      ws.name = String(m.name || 'Tamu').slice(0, 16); ws.room = r; ws.code = code;
      r.clients.add(ws);
      send(ws, { t: 'joined', id: ws.id, shots: r.shots, sid: r.sid, n: r.n, tm: r.t });
      bcast(r, { t: 'roster', peers: roster(r) }); send(ws, { t: 'roster', peers: roster(r) });
      return;
    }
    const r = ws.room; if (!r) return;
    if (m.t === 'go') {
      if (Date.now() < r.busyUntil) return;
      const n = m.n === 3 ? 3 : 4, t = [3, 5, 10].includes(m.t_) ? m.t_ : 3;
      r.busyUntil = Date.now() + n * (t * 1000 + 1800) + 2500;
      r.sid = uid(); r.shots = []; r.n = n; r.t = t;
      const o = { t: 'go', sid: r.sid, n, tm: t }; bcast(r, o); send(ws, o);
    } else if (m.t === 'shot') {
      if (m.sid !== r.sid || !Number.isInteger(m.k) || m.k < 0 || m.k >= r.n) return;
      if (typeof m.img !== 'string' || !m.img.startsWith('data:image/jpeg;base64,') || m.img.length > 280000) return;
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
setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 30000);
server.listen(PORT, () => console.log('Photobooth jalan di http://localhost:' + PORT));
