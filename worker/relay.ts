// Cloudflare Worker + Durable Object relay. NOT DEPLOYED. Same protocol as tools/relay.mjs.
// Deploy only with the owner's approval: free tier about 0 rupees a month, paid plan about 420 rupees a month.
export class Room {
  constructor(private state: DurableObjectState) {}
  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    if (this.state.getWebSockets().length >= 2) return new Response('room full', { status: 409 });
    const pair = new WebSocketPair();
    this.state.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer) {
    if (typeof msg !== 'string' || msg.length > 2048) return;
    for (const o of this.state.getWebSockets()) if (o !== ws) o.send(msg);
  }
}
export default {
  fetch(req: Request, env: { ROOM: DurableObjectNamespace }) {
    const m = /^\/room\/([A-Za-z0-9_-]{1,16})$/.exec(new URL(req.url).pathname);
    if (!m) return new Response('not found', { status: 404 });
    return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
  },
};
