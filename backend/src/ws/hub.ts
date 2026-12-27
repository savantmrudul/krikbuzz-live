import { Server as HttpServer, IncomingMessage } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { prisma } from "../lib/prisma";

type Peer = { replaying: boolean; pending: Record<string, unknown>[]; lastSeq: number };
const rooms = new Map<string, Map<WebSocket, Peer>>();
let wss: WebSocketServer;

function send(ws: WebSocket, peer: Peer, payload: Record<string, unknown>) {
  if (ws.readyState !== WebSocket.OPEN) return;
  if (payload.type === "ball") {
    if (typeof payload.seq !== "number" || payload.seq <= peer.lastSeq) return;
    peer.lastSeq = payload.seq;
  }
  try { ws.send(JSON.stringify(payload)); } catch { ws.terminate(); }
}

export function initWebSocket(server: HttpServer): WebSocketServer {
  wss = new WebSocketServer({ server, path: "/ws", perMessageDeflate: false, maxPayload: 65536 });
  wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
    const url = new URL(req.url || "", "http://localhost");
    const matchId = url.searchParams.get("matchId");
    const raw = url.searchParams.get("since") || "0";
    const since = Number(raw);
    if (!matchId || !/^\d+$/.test(raw) || !Number.isSafeInteger(since)) {
      ws.close(1008, "Invalid matchId or since"); return;
    }
    const room = rooms.get(matchId) || new Map<WebSocket, Peer>();
    rooms.set(matchId, room);
    const peer: Peer = { replaying: true, pending: [], lastSeq: since };
    room.set(ws, peer);
    const remove = () => { room.delete(ws); if (!room.size) rooms.delete(matchId); };
    ws.on("close", remove);
    ws.on("error", remove);
    void replay(ws, peer, matchId).catch(() => { ws.close(1011, "Replay failed"); });
  });
  return wss;
}

async function replay(ws: WebSocket, peer: Peer, matchId: string) {
  let count = 0;
  while (ws.readyState === WebSocket.OPEN) {
    const balls = await prisma.ball.findMany({
      where: { matchId, seq: { gt: peer.lastSeq } }, orderBy: { seq: "asc" }, take: 500
    });
    for (const ball of balls) { send(ws, peer, { type: "ball", ...ball }); count++; }
    if (balls.length < 500) break;
  }
  if (ws.readyState !== WebSocket.OPEN) return;
  send(ws, peer, { type: "connected", matchId, currentSeq: peer.lastSeq, replayed: count });
  // No awaits here: live events cannot interleave with the queue flush.
  for (const payload of peer.pending) send(ws, peer, payload);
  peer.pending = [];
  peer.replaying = false;
}

export function getWss() { return wss; }
export function getConnectedCount(matchId: string) { return rooms.get(matchId)?.size || 0; }
export function warmSeqCache(_matchId: string): Promise<void> { return Promise.resolve(); }
export function emitBall(matchId: string, payload: Record<string, unknown>) {
  for (const [ws, peer] of rooms.get(matchId) || []) {
    if (peer.replaying) {
      if (peer.pending.length >= 2000) { ws.close(1013, "Replay queue full"); continue; }
      peer.pending.push(payload);
    } else send(ws, peer, payload);
  }
}
export function emitChat(matchId: string, payload: Record<string, unknown>) {
  emitBall(matchId, { type: "chat", ...payload });
}
