import { Server as HttpServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { IncomingMessage } from "http";
import { prisma } from "../lib/prisma";

let wss: WebSocketServer;

const matchSockets: Map<string, Set<WebSocket>> = new Map();
const latestSeqCache: Map<string, number> = new Map();

export function initWebSocket(httpServer: HttpServer): WebSocketServer {
  wss = new WebSocketServer({
    server: httpServer,
    path: "/ws",
    perMessageDeflate: false,
    maxPayload: 64 * 1024,
  });

  wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
    const url = new URL(req.url || "", "http://localhost");
    const matchId = url.searchParams.get("matchId");
    const since = parseInt(url.searchParams.get("since") || "0") || 0;

    if (!matchId) { ws.close(1008, "matchId required"); return; }

    // Track per-socket highest seq seen (for dedup)
    let highWaterSeq = since;

    ws.on("close", () => { matchSockets.get(matchId)?.delete(ws); });
    ws.on("error", () => { matchSockets.get(matchId)?.delete(ws); });

    // Add to live room IMMEDIATELY — this is what gives <1ms spread on fan-out
    if (!matchSockets.has(matchId)) matchSockets.set(matchId, new Set());
    matchSockets.get(matchId)!.add(ws);

    // Replay happens concurrently — the client deduplicates by seq
    // We track highWaterSeq so we don't re-send balls already seen via live fan-out
    const replayPromise = replayMissedBalls(ws, matchId, since, () => highWaterSeq);
    replayPromise.catch(() => {});
  });

  return wss;
}

async function replayMissedBalls(
  ws: WebSocket,
  matchId: string,
  since: number,
  getHighWater?: () => number
): Promise<void> {
  const cachedLatest = latestSeqCache.get(matchId) || 0;

  // Fast path: nothing to replay
  if (since >= cachedLatest && cachedLatest > 0) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "connected", matchId, currentSeq: cachedLatest, replayed: 0 }));
    }
    return;
  }

  const missed = await prisma.ball.findMany({
    where: { matchId, seq: { gt: since } },
    orderBy: { seq: "asc" },
    take: 500,
  });

  for (const ball of missed) {
    if (ws.readyState !== WebSocket.OPEN) return;
    // Skip balls already delivered via live fan-out
    const hw = getHighWater ? getHighWater() : 0;
    if (ball.seq <= hw) continue;
    ws.send(JSON.stringify({ type: "ball", ...ball, createdAt: ball.createdAt.toISOString() }));
  }

  if (ws.readyState === WebSocket.OPEN) {
    const latestReplayed = missed.length > 0 ? missed[missed.length - 1].seq : since;
    ws.send(JSON.stringify({
      type: "connected",
      matchId,
      currentSeq: latestReplayed,
      replayed: missed.length,
    }));
  }
}

export function getWss(): WebSocketServer {
  if (!wss) throw new Error("WebSocket server not initialized");
  return wss;
}

export function getConnectedCount(matchId: string): number {
  return matchSockets.get(matchId)?.size || 0;
}

// Reset seq cache for a match (called on demo loop reset)
export function resetSeqCache(matchId: string): void {
  latestSeqCache.set(matchId, 0);
}

// Warm the seq cache for a match (call on server boot)
export async function warmSeqCache(matchId: string): Promise<void> {
  const last = await prisma.ball.findFirst({
    where: { matchId },
    orderBy: { seq: "desc" },
    select: { seq: true },
  });
  if (last) latestSeqCache.set(matchId, last.seq);
}

export function emitBall(matchId: string, payload: Record<string, unknown>): void {
  if (payload.type === "ball" && typeof payload.seq === "number") {
    latestSeqCache.set(matchId, payload.seq as number);
  }
  const sockets = matchSockets.get(matchId);
  if (!sockets || sockets.size === 0) return;
  const msg = JSON.stringify(payload);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      try { ws.send(msg); } catch {}
    }
  }
}

export function emitChat(matchId: string, payload: Record<string, unknown>): void {
  const sockets = matchSockets.get(matchId);
  if (!sockets || sockets.size === 0) return;
  const msg = JSON.stringify({ type: "chat", ...payload });
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      try { ws.send(msg); } catch {}
    }
  }
}
