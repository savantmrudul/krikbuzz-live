import { useEffect, useRef, useCallback } from "react";

type Handlers = {
  onBall?: (ball: Record<string, unknown>) => void;
  onChat?: (chat: Record<string, unknown>) => void;
  onConnected?: (data: Record<string, unknown>) => void;
  onInningsSummary?: (data: Record<string, unknown>) => void;
  onLeaderboardUpdate?: () => void;
  onMatchComplete?: () => void;
};

/** Build the WebSocket URL using the current window.location so it works both
 *  locally (localhost:4000 via Vite proxy) and on the deployed domain. */
function buildWsUrl(matchId: string, since: number): string {
  if (typeof window === "undefined") return "";
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const host = window.location.host; // e.g. "localhost:5173" or "krikbuzz.up.railway.app"
  return `${proto}//${host}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
}

export function useSocket(
  matchId: string | null,
  lastSeq: number,
  handlers: Handlers
) {
  const wsRef = useRef<WebSocket | null>(null);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const lastSeqRef = useRef(lastSeq);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectDelayRef = useRef(1000);
  const unmountedRef = useRef(false);

  const connect = useCallback(() => {
    if (!matchId || unmountedRef.current) return;

    const url = buildWsUrl(matchId, lastSeqRef.current);
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try { msg = JSON.parse(ev.data as string); } catch { return; }

      switch (msg.type) {
        case "ball":
          handlersRef.current.onBall?.(msg);
          break;
        case "chat":
          handlersRef.current.onChat?.(msg);
          break;
        case "connected":
          handlersRef.current.onConnected?.(msg);
          reconnectDelayRef.current = 1000; // reset backoff on success
          break;
        case "innings_summary":
          handlersRef.current.onInningsSummary?.(msg);
          break;
        case "leaderboard_update":
          handlersRef.current.onLeaderboardUpdate?.();
          break;
        case "match_complete":
          handlersRef.current.onMatchComplete?.();
          break;
        case "commentary_update":
          // Commentary update — route to onBall with partial flag
          handlersRef.current.onBall?.({ ...msg, _commentaryUpdate: true });
          break;
      }
    };

    ws.onclose = () => {
      if (unmountedRef.current) return;
      // Exponential backoff: 1s → 2s → 4s → 8s → max 15s
      const delay = reconnectDelayRef.current;
      reconnectDelayRef.current = Math.min(delay * 2, 15000);
      reconnectTimerRef.current = setTimeout(connect, delay);
    };

    ws.onerror = () => {
      ws.close(); // triggers onclose → reconnect
    };
  }, [matchId]);

  useEffect(() => {
    if (!matchId) return;
    unmountedRef.current = false;
    connect();

    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, [matchId, connect]);

  // Expose a manual reconnect that sends a new since= value
  const reconnect = useCallback((newSeq: number) => {
    lastSeqRef.current = newSeq;
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    wsRef.current?.close(); // triggers onclose → connect with updated since
  }, []);

  return { reconnect };
}
