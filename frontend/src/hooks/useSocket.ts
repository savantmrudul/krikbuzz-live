import { useEffect, useRef } from "react";

type Handlers = {
  onBall?: (ball: Record<string, unknown>) => void;
  onChat?: (chat: Record<string, unknown>) => void;
  onConnected?: (data: Record<string, unknown>) => void;
  onInningsSummary?: (data: Record<string, unknown>) => void;
  onLeaderboardUpdate?: () => void;
  onMatchComplete?: () => void;
  onReset?: (data: Record<string, unknown>) => void;
  onDisconnected?: () => void;
};

export function useSocket(matchId: string | null, initialSeq: number, handlers: Handlers) {
  const callbacks = useRef(handlers);
  callbacks.current = handlers;
  useEffect(() => {
    if (!matchId) return;
    let lastSeq = initialSeq;
    let socket: WebSocket | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let delay = 1000;
    const connect = () => {
      if (stopped) return;
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(proto + "//" + location.host + "/ws?matchId=" + encodeURIComponent(matchId) + "&since=" + lastSeq);
      socket.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try { msg = JSON.parse(event.data as string); } catch { return; }
        switch (msg.type) {
          case "ball":
            if (typeof msg.seq === "number" && msg.seq > lastSeq) {
              lastSeq = msg.seq;
              callbacks.current.onBall?.(msg);
            }
            break;
          case "commentary_update": callbacks.current.onBall?.({ ...msg, _commentaryUpdate: true }); break;
          case "chat": callbacks.current.onChat?.(msg); break;
          case "connected": delay = 1000; callbacks.current.onConnected?.(msg); break;
          case "innings_summary": callbacks.current.onInningsSummary?.(msg); break;
          case "leaderboard_update": callbacks.current.onLeaderboardUpdate?.(); break;
          case "match_complete": callbacks.current.onMatchComplete?.(); break;
          case "match_reset": callbacks.current.onReset?.(msg); break;
        }
      };
      socket.onclose = () => {
        if (stopped) return;
        callbacks.current.onDisconnected?.();
        timer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 15000);
      };
      socket.onerror = () => socket?.close();
    };
    connect();
    return () => { stopped = true; if (timer) clearTimeout(timer); socket?.close(); };
    // The initial cursor is captured once per match connection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);
}
