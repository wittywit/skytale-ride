// Local relay for testing cross-device coop: node tools/relay.mjs [port]
// Forwards every message to the other sockets in the same room. Max 2 per room.
import { WebSocketServer } from 'ws';
const port = Number(process.argv[2] || 8787);
const rooms = new Map();
const wss = new WebSocketServer({ port });
wss.on('connection', (ws, req) => {
  const m = /^\/room\/([A-Za-z0-9_-]{1,16})$/.exec(req.url || '');
  if (!m) return ws.close(1008, 'bad path');
  const set = rooms.get(m[1]) ?? new Set();
  if (set.size >= 2) return ws.close(1013, 'room full');
  set.add(ws); rooms.set(m[1], set);
  ws.on('message', (d, bin) => { if (bin || d.length > 2048) return; for (const o of set) if (o !== ws && o.readyState === 1) o.send(String(d)); });
  ws.on('close', () => { set.delete(ws); if (!set.size) rooms.delete(m[1]); });
});
console.log('relay on ' + port);
